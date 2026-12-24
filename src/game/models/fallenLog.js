// 🌲 Un tronc couché en travers du chemin (les sauts en balade et le cross, src/game/FreeJumps.js) : un vrai tronc, un
// peu tordu et noueux. L'écorce en photo (celle des arbres), de la mousse sur le dessus, de la terre en bas, deux
// moignons de branches et deux bouts sciés (sawnWood.js) ; la neige tient dessus. Deux appels de dessin.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { BARK_TEX, sharedTexture } from '../textureAssets.js';
import { sawnMaterial } from './sawnWood.js';
import { snowCap } from './snowCap.js';

const ALONG = 26; // (tranches le long du tronc)
const AROUND = 22; // (points autour)
const TURN = Math.PI * 2;
const TAPER = 0.12; // (le bout fin)
const SUNK = 0.03; // (m : il s'enfonce un peu dans la terre)
const BARK_PER_M = { across: 1.5, along: 0.75 }; // (photos par mètre : comme les arbres, bareTree.js)
/** Les nœuds : place le long (part de la longueur) et autour (angle, 0 : dessus), taille (m, rad) et bosse (part du rayon). */
const KNOTS = [
  { at: -0.31, a: 0.7, long: 0.13, turn: 0.42, out: 0.2 },
  { at: 0.06, a: -0.95, long: 0.1, turn: 0.36, out: 0.16 },
  { at: 0.36, a: 1.25, long: 0.15, turn: 0.5, out: 0.18 },
];
/** Les moignons de branches : au bord d'un nœud, cassés court. */
const STUBS = [
  { at: -0.31, a: 0.7, length: 0.13, base: 0.062, tip: 0.047 },
  { at: 0.36, a: 1.25, length: 0.2, base: 0.048, tip: 0.034 },
];

const square = (v) => v * v;
const angleGap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Rayon du tronc en at (−0,5 à 0,5 de sa longueur) et à l'angle a : un peu ovale, bosselé, avec ses nœuds. */
function girth(log, at, a) {
  const x = at * log.width;
  const lumps = 0.05 * Math.sin(2 * a + 1.1 + x * 1.3) + 0.036 * Math.sin(3 * a - x * 2.1) + 0.016 * Math.sin(7 * a + x * 4.7);
  const knots = KNOTS.reduce((sum, k) => sum + k.out * Math.exp(-(square(((at - k.at) * log.width) / k.long) + square(angleGap(a, k.a) / k.turn))), 0);
  return (log.height / 2) * (1 - TAPER * (at + 0.5)) * (0.97 + lumps + knots);
}

/** Un point de l'écorce (axe du tronc en x, le sol à y = 0), part : 1 sur l'écorce, 0 au cœur. */
function onLog(log, at, a, part = 1) {
  const r = girth(log, at, a) * part;
  const x = at * log.width;
  return new THREE.Vector3(x, log.height / 2 - SUNK + 0.018 * Math.sin(x * 2.3) + r * Math.cos(a), 0.055 * Math.sin(x * 1.5 + 0.4) + r * Math.sin(a));
}

function geometryOf(points, uvs, index) {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** L'écorce : une grille de points autour du tronc (la couture dessous, contre la terre). */
function barkGeometry(log) {
  const points = [];
  const uvs = [];
  const index = [];
  const row = AROUND + 1;
  const round = Math.PI * log.height * BARK_PER_M.across;
  for (let i = 0; i <= ALONG; i++) {
    const at = i / ALONG - 0.5;
    for (let j = 0; j <= AROUND; j++) {
      points.push(onLog(log, at, Math.PI + (j / AROUND) * TURN));
      uvs.push((j / AROUND) * round, at * log.width * BARK_PER_M.along);
      if (i === ALONG || j === AROUND) continue;
      const k = i * row + j;
      index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row);
    }
  }
  return geometryOf(points, uvs, index);
}

/** Un bout scié (side : −1 ou 1), découpé sur le contour de l'écorce ; les cernes suivent ce contour. */
function sawnEnd(log, side) {
  const at = side / 2;
  const points = [onLog(log, at, 0, 0)];
  const uvs = [0.5, 0.5];
  const index = [];
  for (let j = 0; j <= AROUND; j++) {
    const a = (j / AROUND) * TURN;
    points.push(onLog(log, at, a));
    uvs.push(0.5 + Math.sin(a) / 2, 0.5 + Math.cos(a) / 2);
    if (j < AROUND) index.push(0, side > 0 ? j + 1 : j + 2, side > 0 ? j + 2 : j + 1);
  }
  return geometryOf(points, uvs, index);
}

/** Un moignon de branche, et son bout cassé, plus clair. */
function stubGeometry(log, { at, a, length, base, tip }) {
  const root = onLog(log, at, a, 0.86);
  const out = onLog(log, at, a).sub(onLog(log, at, a, 0)).add(new THREE.Vector3(0.07, 0, 0)).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
  const lay = (geo, up) => geo.translate(0, up, 0).applyQuaternion(turn).translate(root.x, root.y, root.z);
  return {
    bark: lay(new THREE.CylinderGeometry(tip, base, length, 9, 1, true), length / 2),
    end: lay(new THREE.CircleGeometry(tip, 9).rotateX(-Math.PI / 2), length),
  };
}

const NOISE = `
float logHash(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float logNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(logHash(i), logHash(i + vec3(1, 0, 0)), logHash(i + vec3(0, 1, 0)), logHash(i + vec3(1, 1, 0)));
  vec4 b = vec4(logHash(i + vec3(0, 0, 1)), logHash(i + vec3(1, 0, 1)), logHash(i + vec3(0, 1, 1)), logHash(i + vec3(1, 1, 1)));
  vec4 m = mix(a, b, f.z);
  return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
}`;

/** L'écorce : photo et relief, mousse sur le dessus, terre humide en bas. height : l'épaisseur du tronc (m). */
function logBark(height) {
  const photo = sharedTexture(BARK_TEX);
  const material = new THREE.MeshStandardMaterial({ color: 0x6d5a48, roughness: 0.95 });
  material.onBeforeCompile = (sh) => {
    if (photo) sh.uniforms.tBark = { value: photo };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLog;\nvarying vec2 vRound;\nvarying vec3 vAxis;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLog = position;\nvRound = uv;\nvAxis = normalMatrix * vec3(1.0, 0.0, 0.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vLog;
varying vec2 vRound;
varying vec3 vAxis;
${photo ? 'uniform sampler2D tBark;' : ''}
vec2 logSlope;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 bark = ${photo ? 'texture2D(tBark, vRound).rgb' : 'vec3(logNoise(vLog * vec3(3.0, 24.0, 24.0)), 0.5, 0.5)'};
  logSlope = bark.gb * 2.0 - 1.0;
  float patches = logNoise(vLog * 4.3 + 2.0) * 0.62 + logNoise(vLog * 19.0) * 0.38;
  diffuseColor.rgb *= (0.28 + 1.45 * bark.r) * (0.86 + 0.3 * patches);
  float high = vLog.y / ${height.toFixed(3)};
  // (sous la neige, elle a bruni : verte dans les trouées, on aurait dit une tache de peinture)
  float moss = smoothstep(0.44, 0.62, patches + 0.16 * bark.r) * smoothstep(0.45, 0.85, high) * (1.0 - 0.8 * smoothstep(0.0, 0.3, gSnowTop));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.115, 0.03) * (0.55 + 0.9 * logNoise(vLog * 70.0)), moss * 0.85);
  diffuseColor.rgb *= mix(0.34, 1.0, smoothstep(-0.02, 0.42, high));
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 axis = normalize(vAxis);
  vec3 around = normalize(cross(axis, normal) + vec3(1e-4));
  normal = normalize(normal + (around * logSlope.x + axis * logSlope.y) * 0.95);
}`);
  };
  material.customProgramCacheKey = () => `fallen-log-${!!photo}-${height}`;
  return snowCap(material, { threshold: 0.35 });
}

let shared = null; // (les matières, communes à tous les troncs : { hasPhoto, bark, sawn })
function materials(height) {
  const hasPhoto = !!sharedTexture(BARK_TEX);
  if (shared?.hasPhoto !== hasPhoto) shared = { hasPhoto, bark: logBark(height), sawn: sawnMaterial() };
  return shared;
}

/** Un tronc couché { height, width } (m) : l'axe en x, en travers du sens de saut ; posé sur le sol (y = 0). */
export function fallenLog(log) {
  const stubs = STUBS.map((s) => stubGeometry(log, s));
  const mats = materials(log.height);
  const g = new THREE.Group();
  const parts = [
    [[barkGeometry(log), ...stubs.map((s) => s.bark)], mats.bark],
    [[sawnEnd(log, -1), sawnEnd(log, 1), ...stubs.map((s) => s.end)], mats.sawn],
  ];
  for (const [geometries, material] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}
