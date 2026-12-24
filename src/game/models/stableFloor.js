// Le sol de l'écurie : de vrais pavés (la photo de la cour) sans leur mousse. La terre et la paille remplissent les
// joints et s'amassent au pied des cloisons ; au milieu, les sabots ont poli la pierre. Repère du bâtiment : l'allée va
// d'un bout à l'autre en x, l'entrée part vers +Z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { add, indoorMaterial } from './interiorKit.js';
import { painted } from './insideTextures.js';
import { noise3 } from './shapes.js';

const PAVES = 0x9a8f80;
const THICKNESS = 0.02;
const FLOOR_Y = 0.07;
const STRAW_Y = 0.0825;
// La frange de paille au pied des cloisons : sa largeur (m) et la longueur de mur que couvre l'image (m).
const FRINGE = { depth: 0.62, span: 2.4 };
const TUFTS = 16;
const STRANDS = 70; // brins par litière
const BANK = { reach: 0.6, height: 0.13 }; // la litière remonte contre les murs (m)
const STRAW_COLORS = ['#d9bd7a', '#b8975a', '#ecd9a4', '#8f7444'];

/** Le grain des pavés : deux lectures de plus de la photo (téléphone : sans, à cette distance il ne se voit pas). */
const RELIEF = `
  vec3 pvLum = vec3(0.2126, 0.7152, 0.0722);
  float pvH = dot(pvTex, pvLum);
  float pvU = dot(textureGrad(map, fUv + vec2(0.004, 0.0), fGx, fGy).rgb, pvLum);
  float pvV = dot(textureGrad(map, fUv + vec2(0.0, 0.004), fGx, fGy).rgb, pvLum);
  pvSlope = vec2(pvH - pvU, pvH - pvV) * 2.6 * (1.0 - pvDirt);`;

/** Bruit doux (0 à 1), à ajouter en tête du programme. */
const NOISE = `#include <common>
float pvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pvNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pvHash(i), pvHash(i + vec2(1.0, 0.0)), f.x), mix(pvHash(i + vec2(0.0, 1.0)), pvHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/** Terre, paille et usure, posées sur la photo (coordonnées du bâtiment dans vMapUv, en mètres). */
const dirtShader = ({ aisle, passage, hasRelief }) => `
vec2 pvSlope = vec2(0.0);
float pvDirt = 0.0;
{
  vec2 p = vMapUv;
  float ax = abs(p.x);
  // (distance au mur le plus proche : l'allée, puis l'entrée)
  float open = length(vec2(ax - ${passage}, ${aisle} - p.y));
  float inAisle = p.y > 0.0 && ax < ${passage} ? min(open, ${aisle} + p.y) : ${aisle} - abs(p.y);
  float wall = p.y > ${aisle} ? ${passage} - ax : inAisle;
  vec3 pvTex = textureGrad(map, fUv, fGx, fGy).rgb;
  // (la mousse : du vert, ou un jaune sombre où le bleu manque)
  float moss = smoothstep(0.0, 0.03, pvTex.g - pvTex.r * 0.97) * smoothstep(0.012, 0.05, pvTex.g - pvTex.b);
  float joint = 1.0 - smoothstep(0.03, 0.13, dot(pvTex, vec3(0.2126, 0.7152, 0.0722)));
  float patches = pvNoise(p * 1.3) * 0.6 + pvNoise(p * 4.7 + 9.0) * 0.4;
  float heap = smoothstep(0.75, 0.0, wall + (patches - 0.5) * 0.7);
  pvDirt = clamp(max(max(moss, joint * 0.85), heap * 0.8 + smoothstep(0.62, 0.85, patches) * 0.35), 0.0, 1.0);
  vec3 earth = mix(vec3(0.13, 0.092, 0.055), vec3(0.3, 0.215, 0.105), pvNoise(p * 26.0) * (0.35 + 0.65 * heap));
  float worn = smoothstep(0.35, 1.2, wall) * (0.7 + 0.3 * patches);
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.82 + 0.26 * worn), earth, pvDirt);${hasRelief ? RELIEF : ''}
}
#include <color_fragment>`;

const POLISH = `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor * 0.8, 1.0, pvDirt);`;

const BUMP = `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(pvSlope.x, 0.0, pvSlope.y, 0.0)).xyz);`;

/** La matière des pavés, ou null sans les photos. */
function pavedMaterial({ aisle, passage }) {
  const m = indoorMaterial('cobble', PAVES, { roughness: 0.92 });
  if (!m) return null;
  const hasRelief = gfx.quality === 'high';
  const project = m.onBeforeCompile;
  const shader = dirtShader({ aisle: aisle.toFixed(2), passage: passage.toFixed(2), hasRelief });
  m.onBeforeCompile = (sh) => {
    project(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', NOISE)
      .replace('#include <color_fragment>', shader)
      .replace('#include <roughnessmap_fragment>', POLISH);
    if (hasRelief) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', BUMP);
  };
  m.customProgramCacheKey = () => `stable-paves-${hasRelief}`;
  return m;
}

/** Une dalle dont les UV donnent la place dans le bâtiment (m). */
function slab([w, d], [x, z]) {
  const geo = new THREE.BoxGeometry(w, THICKNESS, d);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) + x, position.getZ(i) + z);
  return geo;
}

/** Un brin de paille courbé, dessiné de (x, y) dans la direction a, long de l. */
function strand(ctx, [x, y], a, l) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 2, x + Math.cos(a) * l, y + Math.sin(a) * l);
  ctx.stroke();
}

/** Prépare le pinceau pour un brin : une couleur et une épaisseur au hasard. */
function dip(ctx, rnd) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = STRAW_COLORS[Math.floor(rnd() * STRAW_COLORS.length)];
  ctx.lineWidth = 1 + rnd() * 1.4;
}

/** Brins éparpillés, de plus en plus rares en s'éloignant du mur (haut de l'image). */
const fringeTexture = () => painted('stable-fringe', 1024, 256, (ctx, w, h, rnd) => {
  for (let i = 0; i < 1500; i++) {
    const at = [rnd() * w, h * 0.92 * rnd() ** 2.4];
    const a = (rnd() - 0.5) * 2.4 + (rnd() < 0.3 ? 1.5 : 0);
    const l = 8 + rnd() * 26;
    dip(ctx, rnd);
    for (const dx of [0, -w]) strand(ctx, [at[0] + dx, at[1]], a, l); // (le bord droit continue à gauche)
  }
}, { repeat: true });

/** Une poignée de brins tombés, serrés au milieu. */
const tuftTexture = () => painted('stable-tuft', 256, 256, (ctx, w, h, rnd) => {
  for (let i = 0; i < 210; i++) {
    const r = (w / 2 - 26) * rnd() ** 1.3;
    const a = rnd() * 6.3;
    dip(ctx, rnd);
    strand(ctx, [w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r], rnd() * 6.3, 6 + rnd() * 18);
  }
});

const strawDecal = (map) => new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1 });

/** Un tapis de brins le long d'un mur : at = [x, z] du milieu, rot : le mur est du côté du haut de l'image. */
function fringe(parent, material, { at: [x, z], rot, length }) {
  const geo = new THREE.PlaneGeometry(length, FRINGE.depth);
  const { uv } = geo.attributes;
  const shift = (x * 0.37 + z * 0.61) % 1;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (length / FRINGE.span) + shift);
  return add(parent, geo, material, [x, STRAW_Y, z], [-Math.PI / 2, 0, rot], false);
}

/** Des poignées de brins au milieu de l'allée, qu'on balaie (userData.threshold : visibles à partir de cette saleté). */
function litter(parent, length) {
  const material = strawDecal(tuftTexture());
  let seed = 3;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < TUFTS; i++) {
    const size = 0.6 + rnd() * 0.6;
    const at = [(rnd() - 0.5) * length, STRAW_Y + 0.001 + i * 0.0002, (rnd() - 0.5) * 2.2];
    const m = add(parent, new THREE.PlaneGeometry(size, size), material, at, [-Math.PI / 2, 0, rnd() * 6.3], false);
    m.userData.threshold = rnd() * 90;
  }
}

/** Des brins couchés sur la litière, pour que la lumière accroche. */
function strands(w, d, seed) {
  const list = [];
  for (let i = 0; i < STRANDS; i++) {
    const r = (k) => (Math.abs(Math.sin((i + 1) * k + seed * 7.7)) * 43758.5) % 1;
    const len = 0.14 + r(1.7) * 0.2;
    const blade = new THREE.CylinderGeometry(0.0016, 0.0024, len, 3, 1, true).rotateZ(Math.PI / 2 - (r(2.3) - 0.3) * 0.5).rotateY(r(3.1) * 6.3);
    list.push(blade.translate((r(4.7) - 0.5) * (w - 0.3), 0.075, (r(5.9) - 0.5) * (d - 0.3)));
  }
  return list;
}

/** La litière d'un box (w × d) : un lit de paille bosselé, relevé au pied des murs (seed : chaque box est différent). */
export function strawBed(w, d, seed) {
  const geo = new THREE.PlaneGeometry(w, d, 18, 20).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const wall = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z));
    const bank = Math.max(0, 1 - wall / BANK.reach) ** 1.5 * BANK.height;
    p.setY(i, 0.03 + bank * (0.7 + 0.6 * noise3(x * 2 + seed, 1, z * 2)) + noise3(x * 3.1 + seed * 5, 3, z * 3.1) * 0.05);
  }
  geo.computeVertexNormals();
  return mergeGeometries([geo, ...strands(w, d, seed)]);
}

/**
 * Pose le sol dans g. size : { w (longueur de l'allée), aisle (sa demi-largeur), passage (demi-largeur de l'entrée), end
 * (z de la porte) } ; fallback : la matière sans les photos. Renvoie le groupe des brins à balayer.
 */
export function stableFloor(g, { w, aisle, passage, end }, fallback) {
  const paved = pavedMaterial({ aisle, passage }) ?? fallback;
  const depth = end - aisle;
  add(g, slab([w - 0.2, aisle * 2], [0, 0]), paved, [0, FLOOR_Y, 0], null, false);
  add(g, slab([passage * 2, depth], [0, aisle + depth / 2]), paved, [0, FLOOR_Y, aisle + depth / 2], null, false);
  const straw = strawDecal(fringeTexture());
  const half = FRINGE.depth / 2;
  const front = w / 2 - passage;
  fringe(g, straw, { at: [0, -aisle + half], rot: 0, length: w - 0.2 });
  for (const s of [-1, 1]) {
    fringe(g, straw, { at: [s * (passage + front / 2), aisle - half], rot: Math.PI, length: front - 0.1 });
    fringe(g, straw, { at: [s * (passage - half), aisle + depth / 2], rot: s * -Math.PI / 2, length: depth });
  }
  const loose = new THREE.Group();
  g.add(loose);
  litter(loose, w - 1.5);
  return loose;
}
