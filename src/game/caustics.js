// Les lignes de lumière qui dansent au fond d'une eau claire, au soleil : le filet clair que plient les vaguelettes. Une
// petite image faite par nous (tools/decor/caustiques.mjs), lue une seule fois : deux lectures croisées, la méthode
// habituelle, cassent le filet en morceaux. Elle éclaire la couleur du fond, avant les lumières : à l'ombre, rien ne brille.

import * as THREE from 'three';

import { gfx } from './gfx.js';
import { lateTexture } from './textureAssets.js';

const IMAGE = 'caustiques-douces.webp';
const DRIFT = [0.012, 0.008]; // (le filet glisse, en images par seconde…)
const SWAY = { reach: 0.022, along: [13, 11], pace: [1.3, 1.05] }; // (… et ondule avec l'eau)
const BETWEEN = 0.3; // (entre les lignes, le fond est un peu plus sombre : la lumière y manque)
const EDGE = 0.012; // (m : le filet naît juste sous la surface)
const FAR = [24, 30]; // (m : au loin, des lignes si fines grésilleraient)
const SUNNY = { from: 0.45, to: 0.05 }; // (ciel couvert : aucune ligne, puis toutes)

/** Le soleil sur l'eau (0 à 1) : ni la nuit, ni sous la pluie. Réglé par le monde (sunOnWater). */
export const causticSun = { value: 1 };

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Suit la lumière du monde (World.envDress). */
export function sunOnWater(world, { day, overcast }) {
  causticSun.value = clamp01(day) * clamp01((SUNNY.from - overcast) / (SUNNY.from - SUNNY.to));
}

/** L'image du filet, partagée ; elle se répète. */
export function causticMap() {
  const map = lateTexture(IMAGE);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

const vec2 = (a) => `vec2(${a.map((v) => v.toFixed(3)).join(', ')})`;

/** GLSL : causticLight(place, temps) — la lumière du filet (0 à 1), place en images. Le shader déclare tCa avant. */
export const CAUSTIC_LIGHT = `
float causticLight(vec2 at, float time) {
  vec2 sway = sin(at.yx * ${vec2(SWAY.along)} + time * ${vec2(SWAY.pace)}) * ${SWAY.reach.toFixed(3)};
  return texture2D(tCa, at + sway + time * ${vec2(DRIFT)}).r;
}`;

const DECLARED = `#include <common>
varying vec3 vCa;
uniform sampler2D tCa;
uniform vec2 uCaLook;
uniform float uCaTime, uCaLevel, uCaSun, uFine;
${CAUSTIC_LIGHT}`;

const LIT_FLOOR = `#include <color_fragment>
if (uFine * uCaSun > 0.0) {
  float caWet = smoothstep(0.0, ${EDGE.toFixed(3)}, uCaLevel - vCa.y) * (1.0 - smoothstep(${FAR[0].toFixed(1)}, ${FAR[1].toFixed(1)}, length(vViewPosition)));
  #ifdef DOUBLE_SIDED
    caWet *= gl_FrontFacing ? 0.0 : 1.0; // (une cuve tournée : l'eau est du côté du dos des faces, pas dehors)
  #endif
  diffuseColor.rgb *= 1.0 + uFine * uCaSun * caWet * (causticLight(vCa.xz * uCaLook.x, uCaTime) * uCaLook.y - ${BETWEEN.toFixed(1)});
}`;

/**
 * Pose les lignes de lumière sur material (une matière standard), sous le niveau de l'eau. level : { value }, sa hauteur
 * dans le repère de l'objet ; scale : images par mètre ; force : leur éclat ; clock : { value }, les secondes (l'horloge du
 * jeu, sinon). « Moins d'animations » : le filet ne bouge plus.
 */
export function addCaustics(material, { level, scale, force, clock = gfx.time }) {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const look = { value: new THREE.Vector2(scale, force) };
  const map = { value: causticMap() };
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { tCa: map, uCaLook: look, uCaTime: gfx.calm ? { value: 0 } : clock, uCaLevel: level, uCaSun: causticSun, uFine: gfx.fine });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCa;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCa = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', DECLARED).replace('#include <color_fragment>', LIT_FLOOR);
  };
  material.customProgramCacheKey = () => `${key}-caustics`;
}
