// Semis des mèches de poil (furCards.js) : où elles sont plantées sur la peau. Leur géométrie : furLay.js. Sans rendu :
// testé en node.
import * as THREE from 'three';

import { skinReader } from './furSkin.js';

/** Les genres de poil de l'atlas public/textures/poil-meches.webp (tools/poil/meches.mjs), une ligne chacun. */
export const CARD_KIND = { short: 0, long: 1, wool: 2, coarse: 3 };
export const CARD_KINDS = 4;
/** Mèches différentes par genre. */
export const CARD_VARIANTS = 8;
/** Largeur (points) de l'image des couleurs : un point par mèche. */
export const TINT_WIDTH = 64;

/** Hasard fixe : le même pelage à chaque construction. */
function random(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Les quatre os qui portent le plus le point (w) du triangle : { bones, weights }. */
function skinAt({ skinIndex, skinWeight }, tri, w) {
  const bones = [];
  const sums = [];
  for (let v = 0; v < 3; v++) for (let c = 0; c < 4; c++) {
    const k = skinWeight.getComponent(tri[v], c) * w[v];
    if (!(k > 0)) continue;
    const b = skinIndex.getComponent(tri[v], c);
    const i = bones.indexOf(b);
    if (i >= 0) sums[i] += k;
    else {
      bones.push(b);
      sums.push(k);
    }
  }
  const order = bones.map((_, i) => i).sort((a, b) => sums[b] - sums[a]).slice(0, 4);
  const total = order.reduce((t, i) => t + sums[i], 0) || 1;
  // (en 255e, de somme juste : sinon la mèche glisserait de quelques millimètres vers l'origine)
  const weights = [0, 1, 2, 3].map((c) => Math.round(((sums[order[c]] ?? 0) / total) * 255));
  weights[0] += 255 - weights.reduce((t, x) => t + x, 0);
  return { bones: [0, 1, 2, 3].map((c) => bones[order[c]] ?? 0), weights };
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** Aire du triangle tri de la peau position. */
function areaOf(position, tri) {
  _a.fromBufferAttribute(position, tri[0]);
  _b.fromBufferAttribute(position, tri[1]).sub(_a);
  _c.fromBufferAttribute(position, tri[2]).sub(_a);
  return _b.cross(_c).length() / 2;
}

/** Cumul des poids des triangles : leur aire, divisée par la surface que couvre une mèche à cet endroit. */
function weighTriangles({ position, pose }, corners, n, hairAt) {
  const sum = new Float64Array(n + 1);
  const middle = [1 / 3, 1 / 3, 1 / 3];
  for (let t = 0; t < n; t++) {
    const tri = corners(t);
    const hair = hairAt(tri, middle);
    let weight = 0;
    if (hair?.len > 0) weight = (Math.max(areaOf(position, tri), pose ? areaOf(pose, tri) : 0) / (hair.len * hair.width)) * (hair.dense ?? 1);
    sum[t + 1] = sum[t] + weight;
  }
  return sum;
}

/**
 * Sème les mèches sur le pelage geo (indexé, lié à un squelette). at(root) : le poil en un point de la peau (root : ses
 * attributs, position, normal, uv, cmpRest…), ou null (pas de poil ici) :
 * - len, width (m), dir (Vector3, sens du poil), lift (relevé, 0 à 1), droop (retombée), spread (désordre, rad), kind ;
 * - au choix, dense (mèches en plus ou en moins ici, × ; 1 sans) et les réglages d'une mèche (furLay.js).
 * count : nombre visé. pose : attribut de la peau dans la pose montrée (elle s'y étire : autant de mèches qu'il en faut).
 * Renvoie les racines (tri, w : leur triangle et leur place dedans), mélangées (les premières couvrent déjà tout l'animal), ou null.
 */
export function sowCards(geo, { at, count, seed = 7, pose = null }) {
  const { attributes } = geo;
  const index = geo.index.array;
  const drawn = Number.isFinite(geo.drawRange.count) ? geo.drawRange.count : index.length;
  const n = Math.floor(Math.min(index.length, drawn) / 3);
  const read = skinReader(attributes);
  const corners = (t) => [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
  const sum = weighTriangles({ position: attributes.position, pose: attributes[pose] }, corners, n, (tri, w) => at(read(tri, w)));
  const total = sum[n];
  if (!(total > 0)) return null;
  const rnd = random(seed);
  const roots = [];
  let t = 0;
  for (let k = 0; k < count; k++) {
    const goal = ((k + rnd()) / count) * total;
    while (t < n - 1 && sum[t + 1] < goal) t++;
    let u = rnd();
    let v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const tri = corners(t);
    const w = [1 - u - v, u, v];
    const root = read(tri, w);
    const hair = at(root);
    if (!(hair?.len > 0)) continue;
    const skin = Object.fromEntries(Object.entries(root).map(([name, value]) => [name, value.slice()]));
    roots.push({ ...hair, dir: hair.dir.clone(), skin, tri, w, ...skinAt(attributes, tri, w), rnd: [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()] });
  }
  for (let i = roots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [roots[i], roots[j]] = [roots[j], roots[i]];
  }
  return roots;
}
