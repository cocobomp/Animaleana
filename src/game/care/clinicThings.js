// Ce qui meuble le cabinet du vétérinaire (clinic.js) : la paillasse sauge au plateau de chêne et son évier, les bocaux
// de coton, les flacons, l'étagère, l'armoire à pharmacie, les affiches, l'horloge, la plante au bord de la fenêtre.
// Repère du mur du fond : x le long du mur, y la hauteur, z vers la pièce.

import * as THREE from 'three';

import { POSTERS, posterTexture } from '../models/insideFabrics.js';
import { TintBatch, pillow, roundBox, turned } from '../models/tintKit.js';
import { tendril } from './objects/tendril.js';
import { rng } from './textures.js';

const SAGE = 0x66786c;
const SAGE_LIGHT = 0x74867a;
const OAK = 0xb08656;
const STEEL = 0xb9bec0;
const DARK = 0x343b3a;
const TOP = 0.92; // (m) le plateau de la paillasse
const DEPTH = 0.5;
const FLASKS = [0x7a4a28, 0xe6e1d3, 0x4f7f93, 0x6d9270, 0xc29a4a, 0xa65a48];

function counter(b, [x0, x1]) {
  const [w, mid] = [x1 - x0, (x0 + x1) / 2];
  b.tint('matte', DARK, new THREE.BoxGeometry(w, 0.1, DEPTH - 0.08), { at: [mid, 0.05, DEPTH / 2 - 0.04] });
  b.tint('matte', SAGE, new THREE.BoxGeometry(w, 0.78, DEPTH - 0.03), { at: [mid, 0.49, DEPTH / 2 - 0.015] });
  b.tint('matte', OAK, roundBox(w + 0.04, 0.042, DEPTH + 0.04, 0.012), { at: [mid, TOP - 0.021, DEPTH / 2 + 0.01] });
  const n = Math.max(2, Math.round(w / 0.52));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * w) / n;
    const front = DEPTH - 0.024;
    b.tint('matte', SAGE_LIGHT, roundBox(w / n - 0.022, 0.15, 0.024, 0.006), { at: [x, 0.785, front] });
    b.tint('matte', SAGE_LIGHT, roundBox(w / n - 0.022, 0.55, 0.024, 0.006), { at: [x, 0.42, front] });
    b.tint('matte', SAGE, roundBox(w / n - 0.13, 0.44, 0.012, 0.004), { at: [x, 0.42, front + 0.008] });
    b.tint('metal', 0xb08d57, new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8).rotateZ(Math.PI / 2), { at: [x, 0.785, front + 0.032] });
    b.tint('metal', 0xb08d57, new THREE.SphereGeometry(0.014, 10, 8), { at: [x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.045), 0.62, front + 0.024] });
  }
}

function sink(b, x) {
  b.tint('metal', STEEL, roundBox(0.56, 0.014, 0.4, 0.006), { at: [x, TOP + 0.004, 0.27] });
  const bowl = new THREE.PlaneGeometry(0.44, 0.3, 10, 10).rotateX(-Math.PI / 2);
  b.tint('metal', 0x8f9698, bowl, { at: [x, TOP + 0.0125, 0.285], shade: (p, c) => c.multiplyScalar(0.35 + 0.5 * Math.max(Math.abs(p.x) / 0.22, Math.abs(p.z) / 0.15) ** 3) });
  b.tint('metal', STEEL, turned([[0.03, 0], [0.028, 0.02], [0.015, 0.03], [0.014, 0.1]], 14), { at: [x, TOP, 0.1] });
  b.tint('metal', STEEL, tendril([[0, 0.08, 0], [0, 0.27, 0.005], [0, 0.36, 0.06], [0, 0.34, 0.15], [0, 0.27, 0.17]], () => 0.012, { segs: 22, sides: 10 }), { at: [x, TOP, 0.1] });
  for (const s of [-1, 1]) b.tint('metal', STEEL, roundBox(0.07, 0.014, 0.02, 0.006), { at: [x + s * 0.09, TOP + 0.05, 0.1] });
  // le savon, et les serviettes propres
  const soap = [x + 0.36, TOP, 0.16];
  b.tint('glossy', 0x8fb3a2, turned([[0, 0], [0.036, 0], [0.04, 0.012], [0.038, 0.12], [0.014, 0.145], [0.013, 0.17]], 18), { at: soap });
  b.tint('matte', DARK, tendril([[0, 0.165, 0], [0, 0.2, 0], [0, 0.205, 0.05]], () => 0.006, { segs: 8, sides: 6 }), { at: soap });
  [0xe6dfd0, 0x8ba79b, 0xe6dfd0, 0xc7b48f].forEach((color, i) => {
    b.tint('cloth', color, roundBox(0.32 - i * 0.008, 0.042, 0.23, 0.02, 3), { at: [x - 0.54 + 0.01 * Math.sin(i * 4), TOP + 0.023 + i * 0.041, 0.23], rot: [0, 0.05 * Math.sin(i * 7), 0] });
  });
}

/** Un bocal de verre au couvercle d'acier, plein de coton ou de compresses. */
function jar(b, x, h, filling) {
  const [r, z] = [0.056, 0.17];
  const fluff = (p, c, n) => c.multiplyScalar(n.y > 0.5 ? 1 : 0.86 + 0.14 * Math.sin(p.y * 160 + Math.atan2(p.z, p.x) * 5));
  b.tint('matte', filling, new THREE.CylinderGeometry(r * 0.94, r * 0.9, h * 0.8, 20, 8), { at: [x, TOP + h * 0.42, z], shade: fluff });
  b.tint('glossy', 0xd5e0dd, turned([[r, h * 0.8], [r * 1.01, h * 0.96], [r * 0.9, h]], 22), { at: [x, TOP, z] });
  b.tint('metal', STEEL, turned([[r * 0.94, h], [r * 0.96, h + 0.016], [r * 0.3, h + 0.026], [0.012, h + 0.03], [0.015, h + 0.05], [0, h + 0.054]], 22), { at: [x, TOP, z] });
}

function flask(b, [x, y, z], h, color) {
  const r = 0.032;
  b.tint('glossy', color, turned([[0, 0], [r * 0.94, 0], [r, 0.01], [r, h * 0.68], [r * 0.42, h * 0.84], [r * 0.42, h * 0.92]], 16), { at: [x, y, z] });
  b.tint('matte', 0xf1ede2, new THREE.CylinderGeometry(r * 1.02, r * 1.02, h * 0.34, 16, 1, true), { at: [x, y + h * 0.36, z] });
  b.tint('matte', DARK, new THREE.CylinderGeometry(r * 0.52, r * 0.52, h * 0.14, 12), { at: [x, y + h * 0.95, z] });
}

function carton(b, [x, y, z], [w, h, d], color) {
  b.tint('matte', 0xf1ede2, roundBox(w, h, d, 0.004, 1), { at: [x, y + h / 2, z] });
  b.tint('matte', color, new THREE.BoxGeometry(w * 1.01, h * 0.3, d * 1.01), { at: [x, y + h * 0.24, z] });
}

/** Une rangée de flacons et de boîtes, du bout x0 au bout x1. */
function row(b, { x0, x1, y, z, seed, tall = 0.17 }) {
  const r = rng(seed);
  for (let x = x0 + 0.05; x < x1 - 0.03;) {
    const color = FLASKS[Math.floor(r() * FLASKS.length)];
    const h = tall * (0.7 + r() * 0.35);
    if (r() > 0.45) {
      flask(b, [x, y, z + (r() - 0.5) * 0.02], h, color);
      x += 0.078 + r() * 0.012;
    } else {
      const w = 0.08 + r() * 0.05;
      carton(b, [x + w / 2 - 0.03, y, z], [w, h * 0.9, 0.09], color);
      x += w + 0.018;
    }
  }
}

/** Ce qui sert tous les jours, sur la paillasse : bocaux, flacons, gants, plateau d'instruments. */
function dailyThings(b, { jars, flasks, tray }) {
  jar(b, jars, 0.19, 0xf4f1ea);
  jar(b, jars + 0.14, 0.15, 0xdfe7e6);
  jar(b, jars + 0.27, 0.12, 0xe7d2b4);
  row(b, { x0: flasks, x1: flasks + 0.42, y: TOP, z: 0.15, seed: 12, tall: 0.2 });
  carton(b, [flasks + 0.56, TOP, 0.17], [0.24, 0.085, 0.12], 0x5b8aa0);
  b.tint('cloth', 0x9cc0cc, pillow(0.1, 0.07, 0.05), { at: [flasks + 0.56, TOP + 0.092, 0.17] });
  b.tint('metal', 0xcdd1d2, roundBox(0.36, 0.016, 0.22, 0.007), { at: [tray, TOP + 0.009, 0.26] });
  for (let i = 0; i < 5; i++) b.tint('metal', 0x8b9396, roundBox(0.009, 0.007, 0.16 - i * 0.012, 0.003, 1), { at: [tray - 0.12 + i * 0.055, TOP + 0.021, 0.26], rot: [0, (i - 2) * 0.06, 0] });
}

function shelf(b, [x, y], w, seed) {
  b.tint('matte', OAK, roundBox(w, 0.032, 0.2, 0.008), { at: [x, y, 0.1] });
  for (const s of [-1, 1]) b.tint('matte', DARK, tendril([[0, -0.13, 0.01], [0, -0.02, 0.02], [0, -0.016, 0.16]], () => 0.007, { segs: 10, sides: 6 }), { at: [x + s * (w / 2 - 0.12), y, 0] });
  row(b, { x0: x - w / 2 + 0.03, x1: x + w / 2 - 0.03, y: y + 0.016, z: 0.1, seed });
}

/** L'armoire à pharmacie : trois rayons derrière ses vitres, deux portes pleines dessous, la croix au fronton. */
function pharmacy(b, x) {
  const [w, h, d] = [1, 2.05, 0.42];
  b.tint('matte', 0x46544c, new THREE.BoxGeometry(w - 0.04, 1.08, 0.02), { at: [x, 1.4, 0.03] });
  for (const s of [-1, 1]) b.tint('matte', SAGE, roundBox(0.04, h, d, 0.006), { at: [x + s * (w / 2 - 0.02), h / 2, d / 2] });
  b.tint('matte', SAGE, roundBox(w + 0.05, 0.1, d + 0.04, 0.012), { at: [x, h + 0.02, d / 2] });
  b.tint('matte', SAGE, new THREE.BoxGeometry(w - 0.02, 0.84, d - 0.02), { at: [x, 0.42, d / 2 - 0.01] });
  for (let k = 0; k < 3; k++) {
    const y = 0.86 + k * 0.38;
    b.tint('matte', OAK, new THREE.BoxGeometry(w - 0.06, 0.024, d - 0.08), { at: [x, y, d / 2 - 0.02] });
    row(b, { x0: x - w / 2 + 0.04, x1: x + w / 2 - 0.04, y: y + 0.012, z: 0.2, seed: 31 + k, tall: 0.24 });
  }
  for (const s of [-1, 1]) {
    const cx = x + s * w * 0.235;
    b.tint('matte', SAGE_LIGHT, roundBox(w * 0.46, 0.74, 0.024, 0.006), { at: [cx, 0.43, d] });
    for (const e of [-1, 1]) b.tint('matte', SAGE_LIGHT, roundBox(0.04, 1.12, 0.024, 0.006), { at: [cx + e * (w * 0.23 - 0.02), 1.41, d] });
    for (const y of [0.87, 1.95]) b.tint('matte', SAGE_LIGHT, roundBox(w * 0.46, 0.05, 0.024, 0.006), { at: [cx, y, d] });
    b.tint('metal', 0xb08d57, new THREE.SphereGeometry(0.014, 10, 8), { at: [x + s * 0.045, 1.35, d + 0.024] });
  }
  for (const size of [[0.05, 0.16], [0.16, 0.05]]) b.tint('matte', 0x3f8f63, roundBox(...size, 0.014, 0.005), { at: [x, h + 0.16, d - 0.03] });
}

function clock(b, [x, y]) {
  b.tint('matte', OAK, new THREE.CylinderGeometry(0.17, 0.17, 0.035, 40).rotateX(Math.PI / 2), { at: [x, y, 0.02] });
  b.tint('matte', 0xf1ede2, new THREE.CircleGeometry(0.148, 40), { at: [x, y, 0.0385] });
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    b.tint('matte', DARK, new THREE.BoxGeometry(0.008, i % 3 ? 0.014 : 0.026, 0.002), { at: [x + Math.sin(a) * 0.124, y + Math.cos(a) * 0.124, 0.04], rot: [0, 0, -a] });
  }
  for (const [len, a, wide] of [[0.075, 0.9, 0.011], [0.11, -1.1, 0.007]]) b.tint('matte', DARK, new THREE.BoxGeometry(wide, len, 0.002), { at: [x + (Math.sin(a) * len) / 2, y + (Math.cos(a) * len) / 2, 0.042], rot: [0, 0, -a] });
}

/** Une plante aux longues feuilles, dans son pot de grès. */
function plant(b, [x, y, z], size) {
  const at = [x, y, z];
  b.tint('matte', 0xb9886a, turned([[0, 0], [0.06, 0], [0.082, 0.12], [0.088, 0.12], [0.088, 0.145], [0.074, 0.145], [0.072, 0.125], [0, 0.125]].map(([r, h]) => [r * size, h * size]), 22), { at });
  const r = rng(6);
  for (let i = 0; i < 17; i++) {
    const [a, out, up] = [i * 2.4, (0.07 + r() * 0.15) * size, (0.2 + r() * 0.2) * size];
    const side = [Math.cos(a), Math.sin(a)];
    const leaf = tendril([[0, 0.12 * size, 0], [side[0] * out * 0.4, 0.12 * size + up * 0.75, side[1] * out * 0.4], [side[0] * out, 0.12 * size + up, side[1] * out], [side[0] * out * 1.75, 0.12 * size + up * 0.7, side[1] * out * 1.75]], (k) => 0.019 * size * Math.sin(Math.PI * Math.min(1, 0.08 + k * 0.92)) ** 0.8, { segs: 9, sides: 5 });
    const tone = 0.72 + r() * 0.5;
    b.tint('matte', 0x4f7a45, leaf, { at, shade: (_, c, n) => c.multiplyScalar(tone * (0.8 + 0.2 * n.y)) });
  }
}

/** Une affiche encadrée de chêne (kind : POSTERS). */
function poster(g, b, [kind, x, y], paper) {
  const [w, h] = [0.52, 0.78];
  b.tint('matte', OAK, roundBox(w + 0.05, h + 0.05, 0.02, 0.006), { at: [x, y, 0.012] });
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (POSTERS[kind] + uv.getX(i)) / 4);
  const sheet = new THREE.Mesh(geo, paper);
  sheet.position.set(x, y, 0.0235);
  g.add(sheet);
}

/**
 * Les meubles le long du mur. at : { counter: [x0, x1], sink, jars, flasks, tray, plant: [x, y, z, taille],
 * shelves: [[x, y, largeur]], pharmacy (ou null), clock: [x, y], posters: [[kind, x, y]] }.
 */
export function clinicThings(at) {
  const g = new THREE.Group();
  const b = new TintBatch();
  counter(b, at.counter);
  sink(b, at.sink);
  dailyThings(b, at);
  at.shelves.forEach(([x, y, w], i) => shelf(b, [x, y], w, 51 + i));
  if (at.pharmacy !== null) pharmacy(b, at.pharmacy);
  clock(b, at.clock);
  plant(b, at.plant.slice(0, 3), at.plant[3]);
  const paper = new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.75 });
  at.posters.forEach((p) => poster(g, b, p, paper));
  b.build(g, { shadow: false });
  return g;
}
