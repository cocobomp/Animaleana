// Arbres nus de l'hiver (feuillus) : une vraie ramure, faite par le code. Un tronc droit qui se partage en charpentières
// montant en coupe, puis en branches et en rameaux de plus en plus fins, tous tournés vers le ciel : de près, une
// silhouette branchue gris-brun ; vue d'en haut, une couronne ronde et fine (pas un bâton couché). Trois formes, que
// broadTrees.js habille de brindilles ou de feuilles et que grove.js pose en instances. La neige tient sur le dessus des
// branches (snowCap.js).

import * as THREE from 'three';
import { mulberry32 } from '../../sim/rng.js';
import { BARK_TEX, sharedTexture } from '../textureAssets.js';
import { barkRun } from './barkRun.js';
import { snowCap } from './snowCap.js';

// Hauteur (m) d'un arbre à l'échelle 1 du spot, comme les chênes du kit (natureKit.js HEIGHT).
const TREE_HEIGHT = 8;
// Niveaux de ramification : tronc (0), charpentières (1), branches (2), rameaux (3, le plus fin en volume).
export const FINEST_LEVEL = 3;
// Côtés des tubes par niveau (les rameaux : un prisme à trois faces) et tronçons le long de chaque branche.
const SIDES = [9, 5, 4, 3];
const SEGMENTS = [4, 4, 3, 2];
// Au loin sur téléphone (quelques points d'écran de large) : moitié moins de triangles, même ramure.
const LIGHT = { sides: [6, 4, 3, 3], segments: [3, 3, 2, 1] };
// Branches filles par niveau, et rayon le plus fin (m) : en dessous, un rameau scintille de loin.
const CHILDREN = [4, 3, 4];
const MIN_RADIUS = 0.02;
// Longueur d'une fille par rapport à sa mère, par niveau de la mère.
const TWIG_LENGTH = [0, 0.55, 0.5];
// Bout de chaque branche, en part de son rayon de départ : effilé, pas coupé net. Le tronc finit dans sa maîtresse
// branche, qui le prolonge avec la même épaisseur.
const TIP_RADIUS = 0.15;
const LEADER_RADIUS = 0.38;
// Écorce en sRGB : gris-brun au pied, plus gris et plus clair vers les rameaux (bois exposé à l'air, lichen).
const BARK_BASE = new THREE.Color(0x988d82);
const BARK_TIP = new THREE.Color(0xb3a698);
const redOf = ({ r, g, b }) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace).r;
/** Leur rouge, une fois dans la géométrie : l'ombre y lit l'âge du bois, donc sa finesse (treeShade.js). */
export const BARK_TONE = { foot: redOf(BARK_BASE), tip: redOf(BARK_TIP) };
// Photo de l'écorce : répétitions par mètre, autour et le long du bois (GLSL).
const BARK_ACROSS = '1.5';
const BARK_ALONG = '0.75';
// La même, peinte dans l'atlas des arbres plus lointains (images par mètre).
const ATLAS_ALONG = 0.8;
// Empattement : le pied du tronc s'évase (part du rayon en plus) sur cette hauteur (m).
const FLARE = { wider: 0.75, height: 0.55 };
// Une branche fine n'a pas une face au soleil et une face noire : sa normale penche vers le ciel, jusqu'à SOFT_TWIG au
// bout ; l'âge du bois où cela commence, puis où c'est plein.
const SOFT_TWIG = 0.6;
const SOFT_AGE = [0.3, 0.8];
// Graines des trois formes.
const SEEDS = [11, 29, 47];

// Les feuilles poussent à partir de ce niveau de branches.
const LEAF_LEVEL = 2;

const cache = new Map();
const UP = new THREE.Vector3(0, 1, 0);

/** Tube effilé le long de points (rayons r), ajouté aux tableaux de out (couleur : t de 0 au pied à 1 au bout). */
function tube(out, points, radii, sides, shade) {
  const base = out.pos.length / 3;
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const ref = new THREE.Vector3();
  const c = new THREE.Color();
  const run = barkRun(points, ATLAS_ALONG);
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    dir.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
    ref.copy(Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP);
    n.crossVectors(dir, ref).normalize();
    b.crossVectors(dir, n).normalize();
    c.copy(BARK_BASE).lerp(BARK_TIP, Math.min(1, shade[i]));
    const soft = SOFT_TWIG * THREE.MathUtils.smoothstep(shade[i], ...SOFT_AGE);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const nx = Math.cos(a) * n.x + Math.sin(a) * b.x;
      const ny = Math.cos(a) * n.y + Math.sin(a) * b.y;
      const nz = Math.cos(a) * n.z + Math.sin(a) * b.z;
      out.pos.push(p.x + nx * radii[i], p.y + ny * radii[i], p.z + nz * radii[i]);
      out.nor.push(nx * (1 - soft), ny * (1 - soft) + soft, nz * (1 - soft));
      out.col.push(c.r, c.g, c.b);
      out.run.push(run[i]);
    }
  }
  for (let i = 0; i < points.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a = base + i * sides + s;
      const bb = base + i * sides + ((s + 1) % sides);
      out.idx.push(a, bb, a + sides, bb, bb + sides, a + sides);
    }
  }
}

/** Direction fille : la mère penchée de angle (rad) vers l'azimut az, puis redressée vers le ciel (rise). */
function childDir(parent, angle, az, rise) {
  const side = new THREE.Vector3().crossVectors(parent, Math.abs(parent.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
  side.applyAxisAngle(parent, az);
  const d = parent.clone().applyAxisAngle(side, angle);
  return d.lerp(UP, rise).normalize();
}

/** Ce qu'il reste d'une branche allégée : parts + 1 points pris le long de la vraie (la même ramure, en plus simple). */
function lighter(list, parts) {
  return Array.from({ length: parts + 1 }, (_, i) => list[Math.round((i / parts) * (list.length - 1))]);
}

/** Le chemin d'une branche : ses points, ses rayons et l'âge du bois (0 au pied du tronc, 1 aux rameaux). */
function pathOf(rng, { start, dir, length, radius, level, age }) {
  const segs = SEGMENTS[level];
  const points = [start.clone()];
  const radii = [radius];
  const shade = [age];
  const d = dir.clone();
  const p = start.clone();
  const tip = level === 0 ? 0.55 : 0.35;
  for (let i = 1; i <= segs; i++) {
    // (un peu de tortuosité, et les branches basses qui s'arquent avant de remonter)
    d.x += (rng() - 0.5) * 0.28;
    d.z += (rng() - 0.5) * 0.28;
    d.y += level ? 0.08 : 0.05;
    d.normalize();
    p.addScaledVector(d, length / segs);
    points.push(p.clone());
    // (le dernier anneau, plus fin que tout : la branche finit en pointe)
    radii.push(i === segs ? radius * (level ? TIP_RADIUS : LEADER_RADIUS) : Math.max(MIN_RADIUS, radius * (1 - (1 - tip) * (i / segs))));
    shade.push(age + (i / segs) * 0.22);
  }
  return [points, radii, shade];
}

/** Le bois d'une branche, le long de son chemin ; au tronc, deux anneaux de plus : les racines l'évasent. */
function wood(out, path, { radius, level, age }) {
  const sides = (out.isLight ? LIGHT.sides : SIDES)[level];
  const [points, radii, shade] = out.isLight ? path.map((l) => lighter(l, LIGHT.segments[level])) : path;
  if (level > 0) {
    tube(out, points, radii, sides, shade);
    return;
  }
  const [p0, p1] = points;
  const foot = p0.clone().lerp(p1, FLARE.height / p0.distanceTo(p1));
  const mid = p0.clone().lerp(foot, 0.4);
  tube(out, [p0, mid, foot, ...points.slice(1)], [radius * (1 + FLARE.wider), radius * (1 + FLARE.wider * 0.32), radius, ...radii.slice(1)], sides, [age, age, ...shade]);
}

/**
 * Une branche (et ses filles) : start, dir, length, radius, level. Chacune a son propre hasard (seed) : retirer les
 * rameaux fins ou alléger les tubes ne déplace pas les autres branches (l'arbre ne change pas en s'éloignant).
 */
function branch(out, seed, maxLevel, o) {
  const { length, level, age } = o;
  const rng = mulberry32(seed);
  const segs = SEGMENTS[level];
  const path = pathOf(rng, o);
  const [points, radii] = path;
  wood(out, path, o);
  // (où poussent les feuilles : le bout et le milieu des branches fines ; voir broadTrees.js)
  if (level >= LEAF_LEVEL) out.tips.push(points[segs].clone(), points[Math.ceil(segs / 2)].clone());
  if (level >= maxLevel) return;
  const count = CHILDREN[level] + (rng() < 0.4 ? 1 : 0);
  const az0 = rng() * Math.PI * 2;
  for (let k = 0; k < count; k++) {
    // (tronc : la fourche en haut du fût ; ailleurs, les filles réparties sur la moitié haute de la mère)
    const isLeader = level === 0 && k === count - 1;
    const t = level === 0 ? 0.62 + 0.38 * (k / (count - 1)) : 0.35 + 0.65 * ((k + rng() * 0.6) / count);
    const at = Math.min(segs, t * segs);
    const i0 = Math.floor(at);
    const i1 = Math.min(segs, i0 + 1);
    const from = points[i0].clone().lerp(points[i1], at - i0);
    const r = radii[i0] + (radii[i1] - radii[i0]) * (at - i0);
    const parentDir = points[i1].clone().sub(points[Math.max(0, i1 - 1)]).normalize();
    const angle = (level === 0 ? 0.5 + rng() * 0.35 : 0.45 + rng() * 0.5) * (isLeader ? 0.4 : 1);
    const az = az0 + k * 2.4 + (rng() - 0.5) * 0.6;
    branch(out, (seed * 16807 + k * 7919 + 1) % 2147483647, maxLevel, {
      start: from,
      dir: childDir(parentDir, angle, az, level === 0 ? 0.12 : 0.22),
      length: length * (level === 0 ? 0.62 + rng() * 0.18 : TWIG_LENGTH[level] + rng() * 0.2) * (1.15 - t * 0.35),
      radius: isLeader ? r : Math.max(MIN_RADIUS, r * (level === 0 ? 0.62 : 0.6)),
      level: level + 1,
      age: Math.min(1, age + 0.25),
    });
  }
}

/** Géométrie d'une forme (variant 0 à 2) avec maxLevel niveaux (isLight : LIGHT), posée sur y = 0, TREE_HEIGHT m de haut. */
export function bareTreeGeometry(variant, maxLevel, isLight = false) {
  const key = `${variant}-${maxLevel}-${isLight}`;
  if (cache.has(key)) return cache.get(key);
  const seed = SEEDS[variant % SEEDS.length];
  const out = { pos: [], nor: [], col: [], run: [], idx: [], tips: [], isLight };
  branch(out, seed, maxLevel, {
    start: new THREE.Vector3(0, -0.15, 0), dir: UP.clone(), length: 3.4 + mulberry32(seed + 1)() * 0.6, radius: 0.2, level: 0, age: 0,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  // (couleurs données en sRGB : passées en linéaire, comme une couleur de matière)
  const col = new Float32Array(out.col.length);
  const c = new THREE.Color();
  for (let i = 0; i < col.length; i += 3) {
    c.setRGB(out.col[i], out.col[i + 1], out.col[i + 2], THREE.SRGBColorSpace);
    col.set([c.r, c.g, c.b], i);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(out.idx);
  geo.computeBoundingBox();
  // (tous les détails d'un arbre à la même échelle : une version allégée n'est pas plus grande)
  const isModel = maxLevel === FINEST_LEVEL && !isLight;
  const s = isModel ? TREE_HEIGHT / (geo.boundingBox.max.y - geo.boundingBox.min.y) : bareTreeGeometry(variant, FINEST_LEVEL).userData.scale;
  geo.scale(s, s, s);
  geo.userData.scale = s;
  geo.computeBoundingSphere();
  geo.userData.tips = out.tips.map((p) => p.multiplyScalar(s));
  geo.userData.run = out.run;
  cache.set(key, geo);
  return geo;
}

/**
 * Écorce crevassée, dans le repère de l'arbre (la géométrie n'a pas d'UV : la photo est projetée de deux côtés et suit
 * la hauteur), et plaques de mousse au pied. Sans la photo : des sillons calculés.
 */
function grooves(sh) {
  const photo = sharedTexture(BARK_TEX);
  if (photo) sh.uniforms.tBark = { value: photo };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vBark;\nvarying vec3 vBarkN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = position;\nvBarkN = normal;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vBark;
varying vec3 vBarkN;
${photo ? 'uniform sampler2D tBark;' : ''}
vec2 barkSlope;
float barkHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float barkNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(barkHash(i), barkHash(i + vec3(1, 0, 0)), barkHash(i + vec3(0, 1, 0)), barkHash(i + vec3(1, 1, 0)));
  vec4 b = vec4(barkHash(i + vec3(0, 0, 1)), barkHash(i + vec3(1, 0, 1)), barkHash(i + vec3(0, 1, 1)), barkHash(i + vec3(1, 1, 1)));
  vec4 m = mix(a, b, f.z);
  return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  // (au loin, les sillons se fondent en leur moyenne : pas de scintillement)
  float close = 1.0 - smoothstep(10.0, 34.0, length(vViewPosition));
  ${photo ? `vec3 side = abs(vBarkN);
  float face = smoothstep(0.35, 0.65, side.x / max(side.x + side.z, 1e-3));
  vec3 bark = mix(texture2D(tBark, vec2(vBark.x, vBark.y) * vec2(${BARK_ACROSS}, ${BARK_ALONG})).rgb, texture2D(tBark, vec2(vBark.z, vBark.y) * vec2(${BARK_ACROSS}, ${BARK_ALONG}) + 0.37).rgb, face);
  barkSlope = (bark.gb * 2.0 - 1.0) * close;
  diffuseColor.rgb *= mix(1.0, 0.35 + 1.3 * bark.r, max(close, 0.35)) * 1.12;`
    : `barkSlope = vec2(0.0);
  float ridge = abs(barkNoise(vBark * vec3(17.0, 2.6, 17.0)) - 0.5) * 2.0;
  diffuseColor.rgb *= mix(0.95, 0.62 + 0.6 * smoothstep(0.02, 0.5, ridge), close);`}
  float moss = smoothstep(0.5, 0.72, barkNoise(vBark * 2.1 + 4.0) * 0.75 + barkNoise(vBark * 14.0) * 0.25) * (1.0 - smoothstep(0.3, 2.6, vBark.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.13, 0.045), moss * 0.6);
}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // (le relief suit le tour du tronc et sa hauteur)
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 around = normalize(cross(upV, normal) + vec3(1e-4));
  normal = normalize(normal + (around * barkSlope.x + upV * barkSlope.y) * 0.9);
}`);
}

/** Matière de l'écorce nue (couleurs des sommets), avec la neige sur le dessus des branches si capped. */
export function barkMaterial(capped) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = grooves;
  m.customProgramCacheKey = () => `bark-${!!sharedTexture(BARK_TEX)}`;
  if (capped) snowCap(m, { threshold: 0.3 });
  return m;
}
