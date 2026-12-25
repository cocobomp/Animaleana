// Le four des robes de loin (farBody.js) : il suit les bêtes d'une scène. Avant chaque image, chacune prend la robe qui
// convient à sa distance ; après, une bête au plus passe au four. Sa robe calculée se peint à plat dans trois feuilles,
// aussitôt rangées dans ses petites images (farBodyPack.js). Le programme qui peint est celui de la robe à l'écran :
// rien ne se compile. Les feuilles servent à toutes les bêtes, et sont rendues au repos.

import * as THREE from 'three';

import { farBodies } from './farBody.js';
import { FAR_KINDS } from './farBodyKinds.js';
import { farImages, heightOf, packMaterials, paintSheet } from './farBodyPack.js';
import { farPaint, LAYER } from './farBodyShader.js';

/** Ce qui se garde en très petit (kept) se peint deux fois plus fin. */
const FINER = 2;
/** Images sans rien à cuire avant de rendre les feuilles. */
const REST_FRAMES = 600;

const ovens = new WeakMap();
const nothing = new THREE.Object3D();

function isInside(object, scene) {
  let o = object;
  while (o.parent) o = o.parent;
  return o === scene;
}

export class FarBodyOven {
  /** Le four de scene, s'il y en a un. */
  static of(scene) {
    return ovens.get(scene) ?? null;
  }

  constructor(renderer, scene) {
    Object.assign(this, { renderer, scene, sheets: new Map(), verdicts: new Map(), idle: 0, eye: new THREE.OrthographicCamera(), packs: packMaterials() });
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
    this.quad.frustumCulled = false;
    const { onBeforeRender, onAfterRender } = scene;
    scene.onBeforeRender = (...args) => {
      onBeforeRender.apply(scene, args);
      this.look(args[2]);
    };
    scene.onAfterRender = (...args) => {
      onAfterRender.apply(scene, args);
      this.work(args[2]);
    };
    // (contexte rendu : les images sont revenues vides)
    renderer.domElement.addEventListener?.('webglcontextrestored', () => {
      for (const body of farBodies) body.spoil();
    });
    ovens.set(scene, this);
  }

  bodies() {
    return [...farBodies].filter((body) => isInside(body.mesh, this.scene));
  }

  /** Avant une image vue par camera : à chaque bête, sa robe de près ou de loin. */
  look(camera) {
    const { renderer } = this;
    // (préparation dans un seul pixel, farmWarmup.js : rien n'est vu)
    if (!camera.isPerspectiveCamera || renderer.getScissorTest()) return;
    const height = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    const view = { eye: new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), pixel: 2 / (camera.projectionMatrix.elements[5] * height) };
    for (const body of this.bodies()) {
      if (body.isBaked && !body.isBroken && !this.canRun(body.far)) body.fail(new Error('programme refusé par la carte graphique'));
      body.look(view);
    }
  }

  /** La carte graphique a-t-elle accepté le programme de material ? (demandé une seule fois par programme) */
  canRun(material) {
    const { renderer, verdicts } = this;
    const { currentProgram } = renderer.properties?.get(material) ?? {};
    const program = currentProgram?.program;
    if (!program) return true; // (pas encore fabriqué : il le sera à son premier dessin)
    if (currentProgram.isReady?.() === false) return true; // (en fabrication : l'interroger trop tôt figerait l'image)
    if (!verdicts.has(program)) {
      const gl = renderer.getContext();
      verdicts.set(program, gl.getProgramParameter(program, gl.LINK_STATUS));
    }
    return verdicts.get(program);
  }

  /** La prochaine bête à cuire : celles qui n'ont encore rien passent devant. */
  next() {
    const asking = this.bodies().filter((body) => body.isAsking && body.isKnown());
    return asking.find((body) => !body.isBaked) ?? asking[0];
  }

  /** À la fin d'une image (ses lumières encore en place) : cuit une bête, s'il le faut. */
  work(camera) {
    const body = this.next();
    if (body) this.serve(body, camera);
    else if (++this.idle === REST_FRAMES) this.rest();
  }

  serve(body, camera) {
    const { renderer } = this;
    this.idle = 0;
    const before = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()) };
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    try {
      this.bake(body, { camera, isScreen: before.target === null || before.target.isXRRenderTarget === true });
      body.served();
    } catch (err) {
      body.fail(err);
    } finally {
      farPaint.value.x = LAYER.none;
      renderer.autoClear = before.autoClear;
      renderer.setClearColor(before.color, before.alpha);
      renderer.setRenderTarget(before.target);
    }
  }

  bake(body, view) {
    const kind = FAR_KINDS[body.species];
    const { shade, lean, kept } = kind.sizes;
    body.images ??= farImages(kind);
    const layer = (what, width) => this.paint(body, view, { layer: what, width, height: heightOf(width, kind) });
    const color = layer(LAYER.color, shade);
    const relief = layer(LAYER.relief, lean);
    const rest = layer(LAYER.kept, kept * FINER);
    this.pack('shade', body.images.shade, { tColor: color });
    this.pack('lean', body.images.lean, { tRelief: relief });
    this.pack('tint', body.images.tint, { tColor: color });
    this.pack('kept', body.images.kept, { tRelief: relief, tKept: rest });
  }

  sheet({ layer, width, height }, isScreen) {
    const key = `${layer}|${width}|${height}`;
    if (!this.sheets.has(key)) this.sheets.set(key, paintSheet(width, height));
    const sheet = this.sheets.get(key);
    // (même programme que la robe à l'écran : three.js en fabriquerait un autre pour une image ordinaire)
    sheet.isXRRenderTarget = isScreen;
    sheet.texture.colorSpace = isScreen ? this.renderer.outputColorSpace : THREE.NoColorSpace;
    return sheet;
  }

  /** Peint une couche de la robe de body, à plat ; rend sa feuille. */
  paint({ pieces, coat }, { camera, isScreen }, what) {
    const { renderer, scene } = this;
    const sheet = this.sheet(what, isScreen);
    renderer.setRenderTarget(sheet);
    renderer.clear(true, false, false);
    for (const way of [1, -1]) {
      farPaint.value.set(what.layer, way, 0, 0);
      renderer.setRenderTarget(sheet); // (three.js n'envoie de nouveau les réglages d'une matière qu'après cela)
      for (const { mesh, skin, count } of pieces) {
        mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
        mesh.normalMatrix.getNormalMatrix(mesh.modelViewMatrix);
        renderer.renderBufferDirect(camera, scene, skin, coat, mesh, { start: 0, count });
      }
    }
    renderer.render(nothing, this.eye); // (ses versions réduites, mipmaps)
    return sheet;
  }

  /** Les programmes qui rangent, prêts avant qu'on en ait besoin (dessinés une fois, dans une image d'un point). */
  warmPacks() {
    const { renderer } = this;
    const [before, spot] = [renderer.getRenderTarget(), paintSheet(1, 1)];
    for (const kind of Object.keys(this.packs)) this.pack(kind, spot, {});
    renderer.setRenderTarget(before);
    spot.dispose();
  }

  /** Range des feuilles (sources, par nom) dans l'image to. */
  pack(kind, to, sources) {
    const { renderer, quad, eye } = this;
    const { uniforms } = this.packs[kind];
    const lods = Object.entries(sources).map(([name, sheet]) => {
      uniforms[name].value = sheet.texture;
      return Math.max(0, Math.log2(sheet.width / to.width));
    });
    uniforms.uLod.value.set(lods[0] ?? 0, lods[1] ?? 0);
    quad.material = this.packs[kind];
    renderer.setRenderTarget(to);
    renderer.render(quad, eye);
  }

  /** Plus rien à cuire depuis un moment : la mémoire des feuilles est rendue. */
  rest() {
    for (const sheet of this.sheets.values()) sheet.dispose();
    this.sheets.clear();
  }
}

/** Fait vivre les robes de loin dans scene, dessinée par renderer (Game.js). */
export const watchFarBodies = (renderer, scene) => FarBodyOven.of(scene) ?? new FarBodyOven(renderer, scene);
