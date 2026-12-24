// La mer de Bretagne : une seule nappe, du sable à l'horizon. Les vagues naissent au large, se creusent, déferlent en
// écume et viennent mourir sur la plage, qu'elles mouillent avant de se retirer ; l'eau, claire au bord, laisse voir le
// fond, puis vire au vert et au bleu sombre. Tout est calculé sur la carte graphique, à partir du trait de côte (shore.js).

import * as THREE from 'three';

import { SEA_LEVEL, shoreX, SHORE_GLSL } from '../../sim/shore.js';
import { gfx } from '../gfx.js';
import { waterNormalTexture } from '../textures.js';
import { foamTexture } from './foamTexture.js';

// Nappe : première rangée (m au trait de côte), pas près du bord, dernière rangée fine, large ; colonnes, demi-largeur (m).
const ROWS = { from: -8, step: { high: 0.4, low: 0.6 }, to: 26, far: 2800, grow: 1.26 };
const COLUMNS = { high: 110, low: 60 };
const HALF_WIDTH = 230;
const SPREAD = 1.25; // (la nappe s'évase vers le large)
const COAST_FADE = 120; // (m : plus loin, la nappe ne suit plus les plis de la côte)
// Vagues : période (s), écart entre deux crêtes (m), creux (m), remontée sur le sable (m).
const WAVE = { period: 7.5, apart: 21, height: 0.62, runUp: 4.6 };
const SKY_SHINE = 0.5; // (reflet du ciel : à 1, la mer entière devient laiteuse)
const CALM_PACE = 0.35; // (moins d'animations demandé : la mer respire à peine)

const f = (v) => v.toFixed(3);
const WAVES = `
uniform float uSea;
uniform float uSwell;
${SHORE_GLSL}
// (les crêtes ne sont ni droites ni toutes de la même force)
float waveLag(float z) { return 0.3 * sin(z * 0.023 + 1.0) + 0.13 * sin(z * 0.071 + 4.0); }
float wavePhase(float s, float z) { return uSea / ${f(WAVE.period)} + max(s, 0.0) / ${f(WAVE.apart)} + waveLag(z); }
float waveForce(float n, float z) { return 0.8 + 0.3 * sin(n * 2.4 + z * 0.045); }`;

const rowsOf = (quality) => {
  const rows = [];
  let step = ROWS.step[quality];
  for (let s = ROWS.from; s < ROWS.far; s += step) {
    rows.push(s);
    if (s > ROWS.to) step *= ROWS.grow;
  }
  rows.push(ROWS.far);
  return rows;
};

/** La nappe : des rangées qui suivent la côte, serrées au bord ; l'attribut aShore dit la distance au rivage. */
function seaGeometry(quality) {
  const rows = rowsOf(quality);
  const n = COLUMNS[quality];
  const pos = [];
  const shore = [];
  const idx = [];
  rows.forEach((s, j) => {
    const wide = HALF_WIDTH + Math.max(0, s) * SPREAD;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1;
      const z = wide * t * (0.5 + 0.5 * t * t);
      const coast = shoreX(0) + (shoreX(z) - shoreX(0)) * Math.exp(-Math.max(0, s - 30) / COAST_FADE);
      pos.push(coast + s, SEA_LEVEL, z);
      shore.push(s);
      if (j === rows.length - 1 || i === n) continue;
      const a = j * (n + 1) + i;
      idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  geo.setIndex(idx);
  return geo;
}

const VERTEX = `
attribute float aShore;
varying vec2 vWPos;
varying float vDeep;
${WAVES}
// Hauteur (m) d'une vague : le dos monte en pente douce, le front tombe raide vers la plage.
float waveRise(float s, float z) {
  float ph = wavePhase(s, z);
  float ff = fract(ph);
  float tall = ${f(WAVE.height)} * smoothstep(62.0, 15.0, s) * smoothstep(0.5, 10.0, s) + 0.05 * smoothstep(400.0, 60.0, s) * smoothstep(1.0, 8.0, s);
  return tall * uSwell * waveForce(floor(ph + 0.5), z) * (max(exp(-ff * 4.5), exp((ff - 1.0) * 24.0)) - 0.2);
}`;

const LIFT = `
vWPos = position.xz;
float bed = beachRise(aShore);
float rise = waveRise(aShore, position.z);
// (sur le sable, l'eau n'est plus qu'un film)
transformed.y += max(rise, bed + 0.035);
vDeep = transformed.y - position.y - bed;`;

// La plage est un maillage à facettes : sur le sable, le film d'eau et son écume sont rapprochés de l'œil (sans bouger à
// l'écran), sinon des triangles de sable les percent, à bord droit.
const OVER_SAND = `
{
  float nearer = 0.35 * (1.0 - smoothstep(0.5, 3.0, aShore)) / max(1.0, -mvPosition.z);
  gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - nearer), 1.0);
}`;

const COLOUR = `
float sh = vWPos.x - shoreX(vWPos.y);
float ph = wavePhase(sh, vWPos.y);
float ff = fract(ph);
float force = waveForce(floor(ph + 0.5), vWPos.y);
vec2 fUv = vWPos * 0.13;
vec4 lace1 = texture2D(tFoam, fUv + vec2(uSea * 0.012, 0.0));
vec4 lace2 = texture2D(tFoam, fUv.yx * 2.3 + vec2(0.3, -uSea * 0.02));
float lace = lace1.r * 0.62 + lace2.r * 0.38;
// Le jet de rive : l'eau monte sur le sable, puis se retire ; son bord est une ligne d'écume.
float turn = fract(uSea / ${f(WAVE.period)} + waveLag(vWPos.y));
float reach = ${f(WAVE.runUp)} * uSwell * (0.75 + 0.25 * sin(vWPos.y * 0.19 + 2.0) + 0.12 * sin(vWPos.y * 0.61)) * sin(3.1416 * pow(min(turn / 0.9, 1.0), 0.55));
float rim = sh + reach + (lace1.g - 0.4) * 0.9;
// Couleur selon la profondeur : le sable à travers l'eau claire, le vert, puis le large.
float deep = max(vDeep, 0.0) + smoothstep(40.0, 140.0, sh) * 6.0;
vec3 sea = mix(vec3(0.13, 0.36, 0.31), vec3(0.018, 0.175, 0.2), smoothstep(0.1, 1.3, deep));
sea = mix(sea, vec3(0.006, 0.062, 0.115), smoothstep(1.2, 5.0, deep));
// (champs d'algues et risées : la mer n'est pas d'une seule teinte)
float weed = texture2D(tFoam, vWPos * 0.009 + 0.2).g * 0.6 + texture2D(tFoam, vWPos * vec2(0.021, 0.006)).g * 0.4;
sea *= mix(1.0, 0.55 + 0.9 * weed, smoothstep(9.0, 30.0, sh));
// (le front d'une vague, traversé par le jour, est vert clair)
sea += vec3(0.03, 0.15, 0.11) * smoothstep(0.78, 0.97, ff) * smoothstep(34.0, 18.0, sh) * smoothstep(5.0, 11.0, sh) * force;
// (sous la pluie, le ciel gris l'éteint)
sea = mix(sea, vec3(dot(sea, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.86, 1.0, 1.02), gWet * 0.6);
float clear = clamp(1.0 - exp(-deep * 2.3), 0.16, 0.985);
// Écume : la crête qui se brise, sa traîne en dentelle, le bord du jet de rive ; au large, quelques moutons.
float crest = smoothstep(0.93, 0.985, ff) + smoothstep(0.13, 0.0, ff);
float breaks = smoothstep(19.0, 11.0, sh + (lace1.g - 0.4) * 9.0 - (force - 0.8) * 16.0) * smoothstep(-1.0, 1.5, sh);
float froth = crest * breaks * 1.25;
froth = max(froth, (1.0 - ff) * (1.0 - ff) * 0.85 * smoothstep(14.0, 5.0, sh) * smoothstep(-0.5, 1.0, sh));
froth = max(froth, (1.0 - smoothstep(0.0, 0.75, rim)) * 1.05);
froth = max(froth, 0.5 * (1.0 - turn) * smoothstep(3.0, 0.0, sh));
froth = max(froth, crest * 0.75 * smoothstep(0.5, 0.62, weed) * smoothstep(16.0, 26.0, sh) * smoothstep(120.0, 50.0, sh) * (uSwell - 0.4));
// (de près, l'écume est faite de bulles, à bord déchiqueté : pas un aplat blanc)
float bubbles = texture2D(tFoam, vWPos.yx * 0.9 + vec2(0.0, uSea * 0.01)).b * 0.6 + texture2D(tFoam, vWPos * 0.37).b * 0.4;
float gFoam = smoothstep(1.0 - froth, 1.22 - froth, lace + 0.05 + (bubbles - 0.44) * 0.35);
diffuseColor.rgb = mix(sea, vec3(0.84, 0.87, 0.88) * (0.72 + 0.5 * bubbles), gFoam);
diffuseColor.a = max(clear, gFoam * 0.96) * smoothstep(0.0, 0.12, rim);
if (diffuseColor.a < 0.01) discard;`;

const RIPPLES = `
{
  vec3 wn1 = texture2D(tRipple, vWPos * 0.05 + vec2(-uSea * 0.012, uSea * 0.005)).xyz * 2.0 - 1.0;
  vec3 wn2 = texture2D(tRipple, vWPos * 0.17 + vec2(-uSea * 0.028, -uSea * 0.017)).xyz * 2.0 - 1.0;
  float away = length(vViewPosition);
  vec2 tilt = (wn1.xy * 0.5 + wn2.xy * 0.5) * mix(0.55, 0.16, smoothstep(20.0, 260.0, away)) * smoothstep(-0.5, 4.0, sh) * (1.0 - gFoam);
  normal = normalize(normal + mat3(viewMatrix) * vec3(tilt.x, 0.0, tilt.y));
  // Vue de loin et en rasant, l'eau devient un miroir du ciel.
  float graze = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0) * (1.0 - gFoam);
  diffuseColor.rgb = mix(diffuseColor.rgb, wSky, graze * 0.2);
  diffuseColor.a = mix(diffuseColor.a, 1.0, graze * step(0.5, sh) * 0.8);
}`;

function seaShader(sh, { sky, sea, swell }) {
  Object.assign(sh.uniforms, { gWet: gfx.wet, uSea: sea, uSwell: swell, wSky: { value: sky }, tFoam: { value: foamTexture() }, tRipple: { value: waterNormalTexture() } });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>${VERTEX}`)
    .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(vec3((waveRise(aShore - 0.35, position.z) - waveRise(aShore + 0.35, position.z)) / 0.7, 1.0, 0.0));`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>${LIFT}`)
    .replace('#include <project_vertex>', `#include <project_vertex>${OVER_SAND}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform float gWet;
uniform sampler2D tFoam;
uniform sampler2D tRipple;
uniform vec3 wSky;
varying vec2 vWPos;
varying float vDeep;
${WAVES}`)
    .replace('#include <color_fragment>', `#include <color_fragment>${COLOUR}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.09, 0.95, gFoam);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${RIPPLES}`);
}

/** La mer d'un lieu. sky : la couleur de l'horizon (THREE.Color, suivie telle quelle). */
export function makeSea(sky) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.09, envMapIntensity: SKY_SHINE, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  const sea = { value: 0 };
  const swell = { value: 1 };
  mat.onBeforeCompile = (sh) => seaShader(sh, { sky, sea, swell });
  mat.customProgramCacheKey = () => 'sea';
  const mesh = new THREE.Mesh(seaGeometry(gfx.quality === 'high' ? 'high' : 'low'), mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.userData.noOccluder = true;
  mesh.onBeforeRender = () => {
    sea.value = gfx.time.value * (gfx.calm ? CALM_PACE : 1);
    // (du vent, des vagues plus fortes)
    swell.value = 0.75 + 0.25 * Math.min(2.4, gfx.wind.value);
  };
  return mesh;
}
