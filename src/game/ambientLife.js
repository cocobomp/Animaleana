// Les petits détails vivants de la ferme : poussières et pollens dans la lumière rasante, feuilles qui tombent, oiseaux
// qui tournent au loin, lucioles les nuits d'été, halos des lampes, et la brume couchée au pied des lointains le matin et
// le soir. Tout bouge dans les shaders, un appel de dessin par sorte, rien n'est dessiné quand ça ne se voit pas. Avec
// « moins d'animations » (gfx.calm) : ni feuilles, ni oiseaux, ni lucioles, et des poussières presque immobiles.

import * as THREE from 'three';

import { mulberry32 } from '../sim/rng.js';
import { gfx } from './gfx.js';
import { birdFlock, fallingLeaves, wrapBox } from './driftingLife.js';

const COUNT = { high: { dust: 420, leaves: 150, flies: 70 }, low: { dust: 120, leaves: 45, flies: 30 } };
// Boîtes (m) qui suivent la caméra : largeur et hauteur.
const DUST_BOX = [16, 5];
const FLY_BOX = [36, 2.2];
// Feuilles qui tombent, par saison (part du nombre).
const LEAF_FALL = { spring: 0.05, summer: 0.06, autumn: 1, winter: 0 };
// Brume couchée : rayons et hauteurs (m) des deux rideaux, et leur force.
const MIST = [{ radius: 84, height: 13, strength: 0.5 }, { radius: 165, height: 30, strength: 0.85 }];
const CALM_SPEED = 0.15;

/** Graines au hasard dans une boîte : position et phase (w). */
function seedGeometry(count, [w, h], seed) {
  const rng = mulberry32(seed);
  const pos = [];
  const phase = [];
  for (let i = 0; i < count; i++) {
    pos.push(rng() * w, rng() * h, rng() * w);
    phase.push(rng());
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  return geo;
}

/** Points lumineux : poussières dans le soleil (glow 0) ou lucioles qui clignotent (glow 1). */
function floatingPoints({ count, box, seed, glow }) {
  const speed = gfx.calm ? CALM_SPEED : 1;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: gfx.time, uGround: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(1, 1, 1) },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uScale: { value: 500 },
    },
    vertexShader: `
attribute float aPhase;
uniform float uTime;
uniform float uGround;
uniform float uScale;
uniform vec3 uSun;
varying float vA;
${wrapBox(box)}
void main() {
  float t = uTime * ${speed.toFixed(2)};
  vec3 drift = vec3(sin(t * 0.31 + aPhase * 40.0), sin(t * 0.43 + aPhase * 70.0) * 0.5, cos(t * 0.27 + aPhase * 55.0)) * ${glow ? '1.1' : '0.5'};
  vec3 p = wrapBox(position + drift + vec3(t * ${glow ? '0.0' : '0.12'}, 0.0, 0.0));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  gl_PointSize = clamp(uScale * ${glow ? '0.075' : '0.011'} * (0.6 + aPhase * 0.8) / max(d, 0.3), 1.0, ${glow ? '22.0' : '7.0'});
  float near = smoothstep(0.4, 1.6, d) * (1.0 - smoothstep(${(box[0] * 0.32).toFixed(1)}, ${(box[0] * 0.5).toFixed(1)}, d));
  ${glow
    ? 'vA = near * pow(max(0.0, sin(t * (0.9 + aPhase) + aPhase * 60.0)), 3.0);'
    : '// (une poussière se voit surtout à contre-jour)\n  vA = near * (0.12 + 0.88 * pow(max(0.0, dot(normalize(p - cameraPosition), uSun)), 4.0)) * (0.6 + 0.4 * sin(t * 1.7 + aPhase * 90.0));'}
}`,
    fragmentShader: `
uniform vec3 uColor;
uniform float uOpacity;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = ${glow ? '(1.0 - smoothstep(0.0, 0.35, r)) + (1.0 - smoothstep(0.0, 1.0, r)) * 0.35' : '1.0 - smoothstep(0.1, 1.0, r)'};
  gl_FragColor = vec4(uColor, a * vA * uOpacity);
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(seedGeometry(count, box, seed), mat);
  points.frustumCulled = false;
  points.visible = false;
  points.onBeforeRender = (renderer, _scene, camera) => {
    mat.uniforms.uScale.value = renderer.domElement.height * camera.projectionMatrix.elements[5] * 0.5;
  };
  return points;
}

/** Un rideau de brume : un grand cylindre qui s'efface vers le haut, de la couleur de l'horizon. */
function mistCurtain({ radius, height }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uOpacity: { value: 0 }, uTime: gfx.time },
    vertexShader: `
varying vec2 vUvM;
varying float vAngle;
void main() {
  vUvM = uv;
  vAngle = uv.x * 6.28318;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUvM;
varying float vAngle;
void main() {
  float top = 0.62 + 0.2 * sin(vAngle * 5.0 + uTime * 0.02) + 0.14 * sin(vAngle * 13.0 - uTime * 0.03);
  float a = 1.0 - smoothstep(0.0, top, vUvM.y);
  gl_FragColor = vec4(uColor, a * a * (3.0 - 2.0 * a) * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 72, 1, true).translate(0, height / 2 - 2, 0), mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -1; // (avant les autres choses transparentes : eau, pluie, taches de lumière)
  return mesh;
}

/** Halos des lampes et des fenêtres allumées. spots : { x, y, z, size (m) }. */
export function lampHalos(spots) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap((s) => [s.x, s.y, s.z]), 3));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(spots.map((s) => s.size), 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uScale: { value: 500 } },
    vertexShader: `
attribute float aSize;
uniform float uScale;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uScale * aSize / max(-mv.z, 1.0), 1.0, 220.0);
}`,
    fragmentShader: `
uniform float uOpacity;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - r), 2.4);
  gl_FragColor = vec4(1.0, 0.68, 0.34, a * uOpacity);
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.onBeforeRender = (renderer, _scene, camera) => {
    mat.uniforms.uScale.value = renderer.domElement.height * camera.projectionMatrix.elements[5] * 0.5;
  };
  return points;
}

/** Montre un objet à cette opacité (caché quand elle ne se voit pas). */
function fadeTo(object, opacity) {
  object.visible = opacity > 0.01;
  object.material.uniforms.uOpacity.value = opacity;
}

export class AmbientLife {
  constructor(scene, quality) {
    this.count = COUNT[quality] ?? COUNT.low;
    this.dust = floatingPoints({ count: this.count.dust, box: DUST_BOX, seed: 501, glow: false });
    this.flies = floatingPoints({ count: this.count.flies, box: FLY_BOX, seed: 502, glow: true });
    this.flies.material.uniforms.uColor.value.setRGB(0.75, 1, 0.3);
    this.leaves = fallingLeaves(this.count.leaves);
    this.birds = birdFlock();
    this.mist = MIST.map(mistCurtain);
    this.share = 1;
    scene.add(this.dust, this.flies, this.leaves, this.birds, ...this.mist);
  }

  /** Part des éléments dessinés (sceneryDetail.js). */
  setDetail(share) {
    this.share = share;
    this.dust.geometry.setDrawRange(0, Math.round(this.count.dust * share));
    this.flies.geometry.setDrawRange(0, Math.round(this.count.flies * share));
  }

  /**
   * Selon le moment : day et golden (0 à 1), rain (il pleut ou il neige), clear (0 à 1 : ciel dégagé), season, mist
   * (0 à 1 : brume du matin ou du soir), sunDir, sunColor, fogColor, focus (le joueur) et ground (m : le sol sous lui).
   */
  update({ day, golden, rain, clear, season, mist, sunDir, sunColor, fogColor, focus, ground }) {
    const dry = rain ? 0 : clear;
    this.dust.material.uniforms.uGround.value = ground;
    this.dust.material.uniforms.uSun.value.copy(sunDir);
    this.dust.material.uniforms.uColor.value.copy(sunColor);
    fadeTo(this.dust, this.share * day * dry * (0.3 + 0.7 * golden));

    this.flies.material.uniforms.uGround.value = ground;
    fadeTo(this.flies, gfx.calm || season !== 'summer' ? 0 : (1 - day) * dry);

    const falling = gfx.calm || !this.share ? 0 : LEAF_FALL[season] ?? 0;
    this.leaves.visible = falling > 0 && day > 0.1;
    this.leaves.geometry.instanceCount = Math.ceil(this.count.leaves * falling * this.share);
    this.leaves.material.uniforms.uGround.value = ground;
    this.leaves.material.uniforms.uLight.value.copy(sunColor).multiplyScalar(0.25 + 0.75 * day);

    this.birds.visible = !gfx.calm && !rain && day > 0.35;
    this.birds.material.uniforms.uColor.value.copy(fogColor).multiplyScalar(0.18);

    this.mist.forEach((m, i) => {
      m.position.set(focus.x, 0, focus.z);
      m.material.uniforms.uColor.value.copy(fogColor);
      fadeTo(m, mist * MIST[i].strength);
    });
  }
}
