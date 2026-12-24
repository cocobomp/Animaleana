// Ce qui est posé au sol, vu d'en haut (téléphone) : une image où chaque mur, poteau, tronc, auge ou botte de foin est blanc
// là où il touche le sol. La cuisson de l'ombre du sol (groundShade.js) y lit de combien l'herbe s'assombrit à leur pied.
// Rien à tenir à jour : c'est le décor lui-même qui est dessiné, avec ce que la joueuse y a construit. Dessinée une fois par
// lieu, puis quand on s'éloigne : elle ne coûte rien aux autres images.
//
// Une paroi vue d'en haut n'a pas d'épaisseur. On compte donc, en chaque point, les faces du décor vues de dessus et de
// dessous, au-dessus d'une coupe à SLICE m du sol : plus de faces du dessus que du dessous, et l'on est dans la matière.

import * as THREE from 'three';

const HALF = 36; // (m : demi-côté)
const SIZE = 1024;
const MOVE = 12; // (m)
const SLICE = 0.24;
const TOP = 90; // (m : hauteur de la caméra au-dessus du joueur)
const STEP = 1 / 32; // (une face : au plus 31 l'une sur l'autre)
const LAYER = 29; // (le temps du dessin : ce qui est posé au sol)
const f = (v) => v.toFixed(4);

/** Largeur (m) d'un point de l'image. */
export const CONTACT_TEXEL = (HALF * 2) / SIZE;

const PLACED = `
void main() {
  vec4 at = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    at = instanceMatrix * at;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * at;
}`;

/** Une matière de dessin sans lumière. */
const plain = (name, vertexShader, fragmentShader, extra) => new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, side: THREE.DoubleSide, toneMapped: false, ...extra });

/** Ce qui se dresse dans le décor : ce qui porte une ombre, sans les feuillages (des images découpées, à jour en dessous). */
function standing(group) {
  const found = [];
  group.traverse((o) => {
    if (o.isMesh && o.castShadow && ![].concat(o.material).some((m) => m.alphaTest > 0 || m.transparent)) found.push(o);
  });
  return found;
}

export class ContactMap {
  /** renderer : celui de la ferme. */
  constructor(renderer) {
    this.renderer = renderer;
    this.center = new THREE.Vector3(Infinity, 0, 0);
    this.key = null;
    // Place de l'image dans le monde : (x, z) de son centre, et la part de l'image que vaut un mètre.
    this.place = new THREE.Vector3(Infinity, 0, 1 / (HALF * 2));
    const depthTexture = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedShortType);
    this.faces = new THREE.WebGLRenderTarget(SIZE, SIZE, { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture });
    this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { format: THREE.RedFormat, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
    this.target.texture.name = 'pied-des-choses';
    renderer.initRenderTarget?.(this.target);
    this.camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0, TOP * 2);
    this.camera.up.set(0, 0, -1);
    // Le terrain, relevé de SLICE : sa profondeur cache tout ce qui est sous la coupe.
    this.ground = new THREE.Mesh(new THREE.BufferGeometry(), plain('Coupe', PLACED, 'void main() { gl_FragColor = vec4(0.0); }', { colorWrite: false }));
    const count = plain('Faces', PLACED, `void main() { gl_FragColor = gl_FrontFacing ? vec4(${f(STEP)}, 0.0, 0.0, 0.0) : vec4(0.0, ${f(STEP)}, 0.0, 0.0); }`, {
      depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), plain('Pied', 'varying vec2 vAt;\nvoid main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', `
      uniform sampler2D tFaces;
      varying vec2 vAt;
      void main() { vec4 n = texture2D(tFaces, vAt); gl_FragColor = vec4(step(${f(STEP / 2)}, n.r - n.g)); }`, {
      uniforms: { tFaces: { value: this.faces.texture } }, depthTest: false, depthWrite: false,
    }));
    this.scenes = [this.ground, null, this.sheet].map((o) => Object.assign(new THREE.Scene(), { matrixWorldAutoUpdate: false, children: o ? [o] : [] }));
    this.scenes[1].overrideMaterial = count;
    for (const o of [this.ground, this.sheet]) o.frustumCulled = false;
  }

  /** Dessine ce qui est posé autour de focus dans le décor (group) d'un lieu, sur son terrain (ground) ; key : ce qui y a changé. */
  follow(group, ground, focus, key) {
    if (!group || !ground) return;
    const things = standing(group);
    const now = `${key}|${things.length}`;
    if (now === this.key && Math.hypot(this.center.x - focus.x, this.center.z - focus.z) < MOVE) return;
    this.key = now;
    this.center.copy(focus);
    this.place.set(focus.x, focus.z, 1 / (HALF * 2));
    this.camera.position.set(focus.x, focus.y + TOP, focus.z);
    this.camera.lookAt(focus);
    this.camera.updateMatrixWorld();
    this.draw(group, ground, things);
  }

  draw(group, ground, things) {
    const { renderer, camera, scenes: [slice, decor, sheet] } = this;
    this.ground.geometry = ground.geometry;
    this.ground.matrixWorld.copy(ground.matrixWorld).setPosition(ground.matrixWorld.elements[12], ground.matrixWorld.elements[13] + SLICE, ground.matrixWorld.elements[14]);
    decor.children = [group];
    const was = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    renderer.setClearColor(0x000000, 0);
    for (const o of things) o.layers.enable(LAYER);
    try {
      renderer.setRenderTarget(this.faces);
      renderer.autoClear = true;
      camera.layers.set(0);
      renderer.render(slice, camera);
      renderer.autoClear = false;
      camera.layers.set(LAYER);
      renderer.render(decor, camera);
      camera.layers.set(0);
      renderer.setRenderTarget(this.target);
      renderer.render(sheet, camera);
    } finally {
      for (const o of things) o.layers.disable(LAYER);
      renderer.autoClear = was.autoClear;
      renderer.setClearColor(was.color, was.alpha);
      renderer.setRenderTarget(was.target);
    }
    this.faces.dispose(); // (elle ne sert qu'ici : 4 Mo rendus tout de suite)
  }

  dispose() {
    this.faces.dispose();
    this.target.dispose();
    for (const s of this.scenes) s.overrideMaterial?.dispose();
    for (const o of [this.ground, this.sheet]) o.material.dispose();
    this.sheet.geometry.dispose();
  }
}
