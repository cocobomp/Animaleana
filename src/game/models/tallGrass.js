// Les hautes herbes : de grosses touffes à épis que les bêtes ne broutent pas, en nappes dans les friches du pré
// (meadowPatches.js) et au pied des clôtures, là où la faux ne passe pas. Elles se voient de loin, sombres au pied et
// blondes en haut : le pré a du relief. En vrais brins, sans carte transparente (rien à trier, rapide sur téléphone).

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { isMown, meadowPlace } from '../meadowPatches.js';
import { addWind, tintHSL } from './nature.js';

const SEED = 977;
// Touffes, brins par touffe et distances (m) où elles s'effacent, selon la qualité.
const CLUMPS = { high: 1500, low: 900 };
const BLADES = { high: 30, low: 22 };
const FADE = { high: [80, 110], low: [62, 88] };
// Friches : à cette distance (m) de la cour, là où l'herbe dépasse cette hauteur (0 à 1).
const REACH = [15, 86];
const WILD = 0.8;
const CLEAR = 2.6; // (m : rien si près de ce qu'on touche)
const SIZES = [0.65, 1.3];
const TRIES = 12; // (tirages par touffe voulue, au plus)
// Pied des clôtures : un tirage tous les every m, part gardée, écart (m) à la clôture, taille, part du total.
const FENCE = { every: 1.3, kept: 0.6, off: [0.22, 0.6], size: 0.7, share: 0.3 };
// Une touffe : rayon du pied, hauteur des brins, écartement vers le dehors, demi-largeur (m), part des brins à épi, épi (m).
const CLUMP = { foot: 0.2, tall: [0.3, 0.8], out: [0.08, 0.5], width: 0.012, ears: 0.32, ear: [0.014, 0.13] };
const TONE = { root: 0.36, mid: 0.8, tip: 1.14, ear: [1.5, 1.3, 0.88] };
// Un brin fait moins d'un pixel à vingt mètres : il s'élargit de tant par mètre, au-delà de from.
const WIDEN = { from: 10, by: 0.0006 };
// Sous la neige : part de hauteur perdue, part de blanc au bout des brins (les tiges sèches la percent).
const SNOWED = { squash: 0.22, tips: 0.4 };
const STRAW = 0xb4a46a;
const LIGHT = 1.2; // (pied à l'ombre, pointes au soleil : en moyenne, la clarté du pré)
const CELL = 56; // (m : le pré est découpé en carrés, ceux hors de l'écran ne sont pas dessinés)

const between = ([a, b], k) => a + (b - a) * k;

/** Ajoute un brin à la touffe : pied, milieu courbé vers le dehors, pointe, et parfois un épi. side : de quoi l'élargir au loin. */
function addBlade({ pos, col, side, idx }, rng) {
  const around = rng() * Math.PI * 2;
  const turn = around + (rng() - 0.5) * 1.6;
  const foot = Math.sqrt(rng()) * CLUMP.foot;
  const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
  const tall = between(CLUMP.tall, rng());
  const out = between(CLUMP.out, rng());
  const at = (up, far) => [Math.cos(around) * foot + dx * out * far, tall * up, Math.sin(around) * foot + dz * out * far];
  const vertex = ([x, y, z], k, tone) => {
    pos.push(x - dz * CLUMP.width * k, y, z + dx * CLUMP.width * k);
    side.push(-dz * k, dx * k);
    col.push(...tone);
    return pos.length / 3 - 1;
  };
  const green = (v) => [v, v * 0.99, v * 0.86];
  const pair = (p, k, tone) => [vertex(p, -k, tone), vertex(p, k, tone)];
  const [a, b] = pair(at(0, 0), 1, green(TONE.root));
  const [c, d] = pair(at(0.6, 0.4), 0.8, green(TONE.mid));
  const top = vertex(at(1, 1), 0, green(TONE.tip));
  idx.push(a, b, d, a, d, c, c, d, top);
  if (rng() > CLUMP.ears) return;
  const [wide, long] = CLUMP.ear;
  const [x, y, z] = at(1, 1);
  const [left, right] = pair([x, y + long * 0.25, z], wide / CLUMP.width, TONE.ear);
  const low = vertex([x, y - long * 0.3, z], 0, TONE.ear);
  const high = vertex([x + dx * 0.03, y + long * 0.7, z + dz * 0.03], 0, TONE.ear);
  idx.push(low, right, left, left, right, high);
}

function clumpGeometry(blades) {
  const rng = mulberry32(SEED);
  const parts = { pos: [], col: [], side: [], idx: [] };
  for (let i = 0; i < blades; i++) addBlade(parts, rng);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(parts.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(parts.col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(parts.side, 2));
  const n = new Float32Array(parts.pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1; // (normales vers le ciel : éclairées comme le sol)
  geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  geo.setIndex(parts.idx);
  return geo;
}

function clumpMaterial(fade) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  addWind(mat, 0.08, 0.8, 'clump', true, { fade });
  mat.customProgramCacheKey = () => `tall-grass-${fade.join('-')}`; // (les distances sont écrites dans le dessin)
  const windy = mat.onBeforeCompile;
  const [near, far] = fade.map((m) => m.toFixed(1));
  mat.onBeforeCompile = (sh, renderer) => {
    windy.call(mat, sh, renderer);
    sh.uniforms.gSnow = gfx.snow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float gSnow;\nvarying float vTip;')
      .replace('#include <project_vertex>', `{
  float reach = distance((instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition);
  transformed.xz += uv * ${WIDEN.by} * max(0.0, reach - ${WIDEN.from.toFixed(1)}) * (1.0 - smoothstep(${near}, ${far}, reach));
}
transformed.y *= 1.0 - gSnow * ${SNOWED.squash};
vTip = smoothstep(0.15, 0.7, position.y);
#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float gSnow;\nvarying float vTip;')
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW_WHITE}, gSnow * vTip * ${SNOWED.tips});`);
  };
  return mat;
}

/** Appelle grow(x, z) de loin en loin des deux côtés d'une clôture f ({ x, z, hw, hd }). */
function alongFence(f, rng, grow) {
  const isAlongX = f.hw > f.hd;
  const half = Math.max(f.hw, f.hd);
  for (let t = -half; t < half; t += FENCE.every) {
    if (rng() > FENCE.kept) continue;
    const along = t + rng() * FENCE.every;
    const off = between(FENCE.off, rng()) * (rng() < 0.5 ? -1 : 1);
    grow(f.x + (isAlongX ? along : off), f.z + (isAlongX ? off : along));
  }
}

/** La place est-elle libre ? Ni sol tassé, ni mur, ni rien qu'on touche. */
function isFree(world, x, z) {
  if (world.interactables.some((i) => Math.hypot(x - i.x, z - i.z) < CLEAR)) return false;
  if (world.colliders.some((c) => !c.fence && Math.abs(x - c.x) < c.hw + 0.4 && Math.abs(z - c.z) < c.hd + 0.4)) return false;
  return world.grassShare(x, z) > 0.95;
}

/** Une friche : l'herbe y est haute, on ne la fauche pas, et elle ne gêne ni une vue ni un passage (clearZones). */
const isWild = (world, x, z) => meadowPlace(x, z).height > WILD && !isMown(x, z)
  && !world.clearZones.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);

/** Au plus count touffes { x, y, z, s, r } dans le monde world ; isGreen(x, z) : de l'herbe peut y pousser. */
export function tallGrassSpots(world, { count, isGreen }) {
  const rng = mulberry32(SEED);
  const out = [];
  const grow = (x, z, size) => {
    if (isGreen(x, z) && isFree(world, x, z)) out.push({ x, y: world.heightAt(x, z), z, s: size * between(SIZES, rng()), r: rng() * Math.PI * 2 });
  };
  for (const f of world.fences ?? []) alongFence(f, rng, (x, z) => out.length < count * FENCE.share && grow(x, z, FENCE.size));
  for (let i = 0; i < count * TRIES && out.length < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = between(REACH, rng() ** 0.7);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (isWild(world, x, z)) grow(x, z, 1);
  }
  return out;
}

/**
 * Les hautes herbes du lieu. dry (0 à 1) : part des touffes sèches ; colorAt(x, z, c) : écrit dans c la couleur du pré ;
 * isGreen : voir tallGrassSpots.
 */
export function tallGrass(world, { dry, colorAt, isGreen }) {
  const g = new THREE.Group();
  const quality = gfx.quality === 'high' ? 'high' : 'low';
  const cells = new Map();
  for (const p of tallGrassSpots(world, { count: CLUMPS[quality], isGreen })) {
    const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(p);
  }
  if (!cells.size) return g;
  const [geo, mat] = [clumpGeometry(BLADES[quality]), clumpMaterial(FADE[quality])];
  const [m4, turn, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)];
  const [c, straw] = [new THREE.Color(), new THREE.Color(STRAW)];
  for (const list of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => {
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y - 0.03, p.z), turn.setFromAxisAngle(up, p.r), new THREE.Vector3(p.s, p.s, p.s)));
      colorAt(p.x, p.z, c).multiplyScalar(LIGHT);
      tintHSL(c, ((p.r * 5) % 0.03) - 0.015, 0, ((p.r * 11) % 0.08) - 0.04);
      if ((p.r * 100) % 1 < dry) c.lerp(straw, 0.45 + 0.4 * ((p.r * 37) % 1));
      im.setColorAt(i, c);
    });
    im.computeBoundingSphere();
    im.receiveShadow = true;
    g.add(im);
  }
  return g;
}
