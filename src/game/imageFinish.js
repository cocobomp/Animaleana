// Finition de l'image de la ferme, en qualité haute : occlusion ambiante (les coins, les pieds des murs, sous les
// clôtures et les animaux s'assombrissent), brume couchée au ras du sol, rayons de soleil, et halo de ce qui éclaire (les
// fenêtres et les lampes la nuit) ; le jour, halo léger des zones très claires (neige au soleil).
//
// La ferme est dessinée dans une image intermédiaire à la définition de l'écran, avec un vrai anticrénelage (MSAA),
// déjà en couleurs finales : isXRRenderTarget fait garder à three.js les tons et le sRGB de l'écran (mêmes programmes
// de shaders que le dessin direct, et des bords aussi lisses). L'occlusion se calcule à demi-définition depuis la
// profondeur, se lisse sans déborder des contours, puis tout est assemblé sur l'écran.
// Ordinateur qui peine (sceneryDetail.js) : moins de lectures, puis fadeTo efface la finition en fondu et la coupe ; les
// tons étant ceux du dessin direct, le passage de l'une à l'autre ne se voit pas.
// Sans WebGL 2, en qualité basse ou après une erreur : draw() dessine directement, comme avant.

import * as THREE from 'three';

import { MIST, mistBeams } from './groundMist.js';
import { AO_FRAGMENT, BLOOM_FRAGMENT, BLUR_FRAGMENT, COMPOSE_FRAGMENT, LIGHT_MARK, QUAD_VERTEX } from './imageFinishShaders.js';

// Anticrénelage : quatre échantillons ; deux sur un écran très fin (au-delà de SHARP_PIXELS), où ils suffisent à l'œil.
const MSAA_SAMPLES = 4;
const SHARP_PIXELS = 3.2e6;
const SHARP_SAMPLES = 2;
const BLOOM_DIVIDER = 6;
// Occlusion : rayon (m), force, et distance (m) où elle s'efface.
const AO = { radius: 0.75, strength: 0.85, fadeFrom: 28, fadeTo: 60 };
// Halo : force le jour et la nuit, et clarté à partir de laquelle il naît ; ce qui éclaire (lamp), et la nuit, ce qui est
// clair sans éclairer (pale : un cheval blanc, la neige, une bulle).
const BLOOM = { day: 0.1, night: 0.42, from: 0.8, pale: 0.05, lamp: { day: 0.75, night: 2.5 } };
/** Force des rayons de soleil dans la brume. */
const BEAMS = 1.2;

const material = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
  vertexShader: QUAD_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
});
const value = (v = null) => ({ value: v });
// Lectures de l'occlusion par pixel : complète, légère. Fondu : durée (s).
const AO_SAMPLES = { full: 10, light: 6 };
const FADE_S = 1.6;

/** 1 pendant le dessin de la ferme par la finition : ce qui éclaire se marque dans l'image (LIGHT_MARK). */
const lightMark = new Float32Array(1);

/** Ajoute la marque aux matières éclairées : une fois, avant la première compilée. */
function markLights() {
  const lit = [THREE.ShaderLib.standard, THREE.ShaderLib.physical];
  if (lit[0].uniforms.uLightMark) return;
  THREE.ShaderChunk.opaque_fragment += LIGHT_MARK;
  THREE.ShaderChunk.lights_physical_pars_fragment = `uniform float uLightMark[ 1 ];\n${THREE.ShaderChunk.lights_physical_pars_fragment}`;
  for (const { uniforms } of lit) uniforms.uLightMark = { value: lightMark };
}

export class ImageFinish {
  constructor(renderer) {
    this.renderer = renderer;
    this.size = new THREE.Vector2();
    this.targets = null;
    this.amount = 1;
    this.isLight = false;
    this.at = null;
    markLights();
  }

  /**
   * Rapproche la finition de ce qu'on lui demande (isWanted : présente ; isLight : légère), à chaque image. Renvoie faux
   * quand elle est tout à fait effacée : le dessin direct donne alors la même image.
   */
  fadeTo(isWanted, isLight = false, now = performance.now()) {
    const dt = Math.min(0.1, (now - (this.at ?? now)) / 1000);
    this.at = now;
    this.isLight = isLight;
    this.amount = Math.min(1, Math.max(0, this.amount + (isWanted ? dt : -dt) / FADE_S));
    if (this.amount === 0 && this.targets) this.release();
    return this.amount > 0;
  }

  /** Les images intermédiaires, à la taille de l'écran (refaites quand elle change). */
  prepare() {
    const { x: w, y: h } = this.renderer.getDrawingBufferSize(this.size);
    if (this.targets?.w === w && this.targets.h === h) return;
    this.release();
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const scene = new THREE.WebGLRenderTarget(w, h, { samples: w * h > SHARP_PIXELS ? SHARP_SAMPLES : MSAA_SAMPLES, depthTexture, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
    scene.isXRRenderTarget = true;
    const [hw, hh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const ao = { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    const [bw, bh] = [Math.ceil(w / BLOOM_DIVIDER), Math.ceil(h / BLOOM_DIVIDER)];
    // (demi-flottants : un rayon pâle ne fait pas de marches)
    const bloom = { type: THREE.HalfFloatType, depthBuffer: false };
    const target = (tw, th, o) => new THREE.WebGLRenderTarget(tw, th, o);
    this.targets = {
      w, h, scene,
      ao: target(hw, hh, ao), aoSwap: target(hw, hh, ao),
      bloom: target(bw, bh, bloom), bloomSwap: target(bw, bh, bloom),
    };
  }

  /** Où la scène est dessinée avant la finition (null : pas encore d'image). */
  get sceneTarget() {
    return this.targets?.scene ?? null;
  }

  /** Les quatre passes (fabriquées à la première image). */
  passes() {
    if (this.quad) return;
    this.unproject = value(new THREE.Vector4());
    this.toWorld = value(new THREE.Matrix4());
    this.depth = value();
    const space = { tDepth: this.depth, uUnproject: this.unproject, uToWorld: this.toWorld, uMist: value(MIST) };
    this.ao = material(AO_FRAGMENT, { tDepth: this.depth, uUnproject: this.unproject, uTexel: value(new THREE.Vector2()), uRadius: value(AO.radius), uSamples: value(AO_SAMPLES.full), uFade: value(new THREE.Vector2(AO.fadeFrom, AO.fadeTo)) });
    this.blur = material(BLUR_FRAGMENT, { tAo: value(), uStep: value(new THREE.Vector2()) });
    this.bloom = material(BLOOM_FRAGMENT, {
      ...space, tImage: value(), uStep: value(new THREE.Vector2()), uFrom: value(0), uGain: value(new THREE.Vector2()), uSkyGain: value(0),
      tSun: value(), uToSun: value(new THREE.Matrix4()), uBeams: value(new THREE.Vector3()),
    });
    this.compose = material(COMPOSE_FRAGMENT, {
      ...space, tImage: value(), tAo: value(), tBloom: value(), uHalf: value(new THREE.Vector2()),
      uAo: value(AO.strength), uBloom: value(1), uMistShare: value(1),
    });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur);
    this.quad.frustumCulled = false;
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.camera);
  }

  /** Dessine scene vue par camera sur l'écran. day : 0 la nuit, 1 le jour ; sun : le soleil de la ferme (null ailleurs). */
  render(scene, camera, { day = 1, sun = null } = {}) {
    const { renderer } = this;
    const autoUpdate = renderer.shadowMap.autoUpdate;
    try {
      this.prepare();
      this.passes();
      const T = this.targets;
      renderer.setRenderTarget(T.scene);
      lightMark[0] = sun ? 1 : 0;
      renderer.render(scene, camera);
      lightMark[0] = 0;
      renderer.shadowMap.autoUpdate = false;
      this.toWorld.value.copy(camera.matrixWorld);
      this.depth.value = T.scene.depthTexture;
      this.occlusion(T, camera);
      this.aimBeams(sun, camera);
      this.glow(T, { day, hasMarks: !!sun });
      const u = this.compose.uniforms;
      u.tImage.value = T.scene.texture;
      u.tAo.value = T.ao.texture;
      u.tBloom.value = T.bloom.texture;
      u.uHalf.value.set(T.ao.width, T.ao.height);
      u.uBloom.value = this.amount;
      u.uMistShare.value = this.amount;
      u.uAo.value = AO.strength * this.amount;
      this.pass(this.compose, null);
    } finally {
      lightMark[0] = 0;
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.setRenderTarget(null);
    }
  }

  occlusion(T, camera) {
    const p = camera.projectionMatrix.elements;
    // (profondeur → position dans la vue : z = w / (depth × 2 - 1 + z), x et y par la focale)
    this.unproject.value.set(1 / p[0], 1 / p[5], p[10], p[14]);
    this.ao.uniforms.uTexel.value.set(1 / T.w, 1 / T.h);
    this.ao.uniforms.uSamples.value = this.isLight ? AO_SAMPLES.light : AO_SAMPLES.full;
    this.pass(this.ao, T.ao);
    const u = this.blur.uniforms;
    u.tAo.value = T.ao.texture;
    u.uStep.value.set(1 / T.ao.width, 0);
    this.pass(this.blur, T.aoSwap);
    u.tAo.value = T.aoSwap.texture;
    u.uStep.value.set(0, 1 / T.ao.height);
    this.pass(this.blur, T.ao);
  }

  /** Les rayons du moment : leur couleur (celle du soleil), et de l'œil à la carte d'ombre. À 0, la marche est sautée. */
  aimBeams(sun, camera) {
    const { uBeams, tSun, uToSun } = this.bloom.uniforms;
    const force = sun?.shadow.map ? BEAMS * mistBeams() : 0;
    uBeams.value.setScalar(force);
    if (!force) return;
    const { r, g, b } = sun.color;
    const most = Math.max(r, g, b, 1e-3);
    uBeams.value.set(...[r, g, b].map((v) => force * Math.sqrt(v / most)));
    tSun.value = sun.shadow.map.texture;
    uToSun.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld);
  }

  /** hasMarks : ce qui éclaire est marqué dans l'image ; sinon (la route), tout ce qui est clair rayonne. */
  glow(T, { day, hasMarks }) {
    const u = this.bloom.uniforms;
    const { lerp } = THREE.MathUtils;
    const all = lerp(BLOOM.night, BLOOM.day, day);
    u.uGain.value.set(hasMarks ? lerp(BLOOM.lamp.night, BLOOM.lamp.day, day) : 0, hasMarks ? lerp(BLOOM.pale, BLOOM.day, day) : all);
    u.uSkyGain.value = all;
    u.tImage.value = T.scene.texture;
    u.uFrom.value = BLOOM.from;
    u.uStep.value.set(1 / T.bloom.width, 0);
    this.pass(this.bloom, T.bloomSwap);
    u.tImage.value = T.bloomSwap.texture;
    u.uFrom.value = 0;
    u.uStep.value.set(0, 1 / T.bloom.height);
    this.pass(this.bloom, T.bloom);
  }

  release() {
    if (!this.targets) return;
    const { scene, ao, aoSwap, bloom, bloomSwap } = this.targets;
    scene.depthTexture.dispose();
    for (const t of [scene, ao, aoSwap, bloom, bloomSwap]) t.dispose();
    this.targets = null;
  }

  dispose() {
    this.release();
    for (const m of [this.ao, this.blur, this.bloom, this.compose]) m?.dispose();
    this.quad?.geometry.dispose();
    this.quad = null;
  }
}
