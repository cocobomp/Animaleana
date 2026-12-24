// La cuisine de la maison : l'évier et son robinet, la cuisinière et sa hotte, le frigo, et ce qui traîne sur le plan de
// travail (bouilloire, pain, pommes, ustensiles, herbes au bord de la fenêtre). Repère de la maison (houseInterior.js).

import * as THREE from 'three';

import { tendril } from '../../care/objects/tendril.js';
import { TintBatch, faceted, pillow, roundBox, turned } from '../tintKit.js';

const TOP = 1.08; // (m) le plan de travail
const WALL = -3.4; // la face du mur du fond
export const SINK_X = 1.62;
export const STOVE_X = 3.86;
const STEEL = 0xb9bec0;
const IRON = 0x2a2b2c;
const CREAM = 0xe6dfcd;
const WOOD = 0x9b7446;

function sink(b) {
  const z = -3.09;
  b.tint('metal', STEEL, roundBox(0.72, 0.014, 0.48, 0.006), { at: [SINK_X, TOP + 0.005, z] });
  // (le bac : une cuvette sombre vers le fond, peinte à plat dans son rebord)
  const bowl = new THREE.PlaneGeometry(0.4, 0.38, 12, 12).rotateX(-Math.PI / 2);
  b.tint('metal', 0x8f9698, bowl, {
    at: [SINK_X - 0.12, TOP + 0.0135, z],
    shade: (p, c) => c.multiplyScalar(0.34 + 0.5 * Math.max(Math.abs(p.x) / 0.2, Math.abs(p.z) / 0.19) ** 3),
  });
  for (let i = 0; i < 6; i++) b.tint('metal', 0x8f9698, new THREE.BoxGeometry(0.012, 0.004, 0.34), { at: [SINK_X + 0.14 + i * 0.034, TOP + 0.014, z] });
  b.tint('metal', STEEL, turned([[0.03, 0], [0.028, 0.02], [0.015, 0.03], [0.014, 0.1]], 14), { at: [SINK_X - 0.12, TOP, WALL + 0.1] });
  b.tint('metal', STEEL, tendril([[0, 0.08, 0], [0, 0.27, 0.005], [0, 0.35, 0.06], [0, 0.33, 0.15], [0, 0.26, 0.17]], () => 0.0115, { segs: 22, sides: 10 }), { at: [SINK_X - 0.12, TOP, WALL + 0.1] });
  for (const s of [-1, 1]) b.tint('metal', STEEL, new THREE.CylinderGeometry(0.012, 0.016, 0.05, 10), { at: [SINK_X - 0.12 + s * 0.09, TOP + 0.03, WALL + 0.1] });
}

function saucepan(b, x, z, color) {
  const at = [x, TOP + 0.022, z];
  b.tint('glossy', color, turned([[0, 0], [0.1, 0], [0.112, 0.012], [0.114, 0.12], [0.12, 0.125], [0.115, 0.128]], 26), { at });
  b.tint('glossy', color, turned([[0.115, 0.124], [0.09, 0.142], [0.03, 0.152], [0, 0.153]], 26), { at });
  b.tint('metal', STEEL, new THREE.SphereGeometry(0.015, 10, 8), { at: [x, at[1] + 0.166, z] });
  for (const s of [-1, 1]) b.tint('glossy', color, new THREE.TorusGeometry(0.024, 0.007, 6, 12, Math.PI), { at: [x + s * 0.112, at[1] + 0.09, z], rot: [Math.PI / 2, 0, -s * Math.PI / 2] });
}

function kettle(b, x, z) {
  const at = [x, TOP + 0.022, z];
  b.tint('metal', 0xb9764a, turned([[0, 0], [0.095, 0], [0.108, 0.02], [0.1, 0.09], [0.066, 0.14], [0.032, 0.152], [0.03, 0.162], [0, 0.166]], 26), { at });
  b.tint('metal', 0xb9764a, tendril([[0.085, 0.05, 0], [0.14, 0.08, 0], [0.165, 0.135, 0]], (k) => 0.02 - 0.011 * k, { segs: 10, sides: 10 }), { at });
  b.tint('matte', 0x3a2a20, tendril([[-0.07, 0.12, 0], [-0.065, 0.215, 0], [0, 0.245, 0], [0.065, 0.215, 0], [0.07, 0.12, 0]], () => 0.0085, { segs: 18, sides: 8 }), { at });
}

/** La cuisinière : la plaque, le four sous le plan de travail, la hotte au-dessus. */
function stove(b) {
  const z = -3.09;
  b.tint('glossy', 0x1c1d1f, roundBox(0.6, 0.016, 0.5, 0.006), { at: [STOVE_X, TOP + 0.006, z] });
  for (const [x, dz] of [[-0.15, 0.11], [0.15, 0.11], [-0.15, -0.12], [0.15, -0.12]]) b.tint('matte', 0x55585a, new THREE.TorusGeometry(0.085, 0.003, 4, 26).rotateX(Math.PI / 2), { at: [STOVE_X + x, TOP + 0.016, z + dz] });
  saucepan(b, STOVE_X - 0.15, z - 0.1, 0x9c3a2e);
  kettle(b, STOVE_X + 0.15, z + 0.08);
  // le four
  const face = -2.772;
  b.tint('metal', STEEL, roundBox(0.53, 0.76, 0.03, 0.008), { at: [STOVE_X, 0.6, face - 0.01] });
  b.tint('glossy', 0x17181a, roundBox(0.42, 0.36, 0.014, 0.012), { at: [STOVE_X, 0.53, face + 0.008] });
  b.tint('metal', 0xd5d8d9, new THREE.CylinderGeometry(0.009, 0.009, 0.42, 10).rotateZ(Math.PI / 2), { at: [STOVE_X, 0.765, face + 0.045] });
  for (const s of [-1, 1]) b.tint('metal', STEEL, new THREE.CylinderGeometry(0.006, 0.006, 0.045, 8).rotateX(Math.PI / 2), { at: [STOVE_X + s * 0.18, 0.765, face + 0.022] });
  for (let i = 0; i < 4; i++) b.tint('matte', IRON, new THREE.CylinderGeometry(0.02, 0.023, 0.026, 14).rotateX(Math.PI / 2), { at: [STOVE_X - 0.165 + i * 0.11, 0.9, face + 0.016] });
  // le torchon sur la poignée
  const towel = new THREE.PlaneGeometry(0.2, 0.34, 10, 6);
  b.tint('cloth', 0xe4ded0, towel, { at: [STOVE_X + 0.05, 0.6, face + 0.06], shade: (p, c) => { if (Math.abs(Math.abs(p.y) - 0.11) < 0.03) c.set(0xa84a3c); } });
  // la hotte
  b.tint('matte', CREAM, faceted(turned([[0.44, 0], [0.45, 0.05], [0.42, 0.07], [0.17, 0.36], [0.15, 0.4], [0.15, 0.85]], 4).rotateY(Math.PI / 4)), { at: [STOVE_X, 1.98, WALL + 0.24], scale: [1, 1, 0.72] });
  b.tint('matte', WOOD, roundBox(0.68, 0.035, 0.49, 0.006), { at: [STOVE_X, 1.985, WALL + 0.24] });
}

function fridge(b) {
  const [x, z, w, d] = [-0.95, -3.03, 0.74, 0.66];
  const mint = 0xa9c3b4;
  b.tint('glossy', mint, roundBox(w, 1.86, d, 0.07, 4), { at: [x, 1.1, z] });
  for (const [y, h] of [[0.83, 1.18], [1.72, 0.56]]) b.tint('glossy', mint, roundBox(w - 0.02, h, 0.05, 0.025, 3), { at: [x, y, z + d / 2 + 0.012] });
  for (const [y, h] of [[1.2, 0.3], [1.62, 0.2]]) b.tint('metal', 0xd5d8d9, tendril([[0, -h / 2, 0], [0, -h / 2 + 0.02, 0.035], [0, h / 2 - 0.02, 0.035], [0, h / 2, 0]], () => 0.009, { segs: 16, sides: 8 }), { at: [x + 0.29, y, z + d / 2 + 0.035] });
  // les photos, le dessin et la liste, tenus par des aimants
  const front = z + d / 2 + 0.0385;
  for (const [px, py, pw, ph, color, magnet] of [[-0.18, 1.72, 0.14, 0.11, 0xf4f1e6, 0xb5432f], [0.02, 1.78, 0.1, 0.13, 0xe9d9a8, 0x3d6a8c], [-0.16, 1.24, 0.16, 0.21, 0xfaf8f2, 0xd2a13a]]) {
    b.tint('matte', color, new THREE.PlaneGeometry(pw, ph), { at: [x + px, py, front], rot: [0, 0, px * 0.3] });
    b.tint('matte', px < -0.17 ? 0x7d9a6a : 0x8a7a5c, new THREE.PlaneGeometry(pw * 0.8, ph * 0.52), { at: [x + px, py + ph * 0.08, front + 0.001], rot: [0, 0, px * 0.3] });
    b.tint('glossy', magnet, new THREE.SphereGeometry(0.011, 10, 6), { at: [x + px, py + ph * 0.44, front + 0.002] });
  }
}

/** La planche, le pain entamé et le couteau ; le pot d'ustensiles. */
function breadAndTools(b) {
  const z = -3.06;
  b.tint('matte', WOOD, roundBox(0.42, 0.022, 0.26, 0.008), { at: [0.62, TOP + 0.012, z], rot: [0, 0.12, 0] });
  const crust = (p, c) => c.lerp(new THREE.Color(0xe0b878), Math.max(0, Math.sin(p.x * 60) - 0.55) * 1.4 * Math.max(0, p.y * 20));
  b.tint('matte', 0xa8692f, new THREE.SphereGeometry(0.075, 22, 14), { at: [0.57, TOP + 0.07, z], rot: [0, 0.12, 0], scale: [1.7, 0.82, 1], shade: crust });
  b.tint('matte', 0xead3a2, roundBox(0.016, 0.1, 0.13, 0.03, 3), { at: [0.755, TOP + 0.034, z + 0.03], rot: [0, 0.2, 1.42] });
  b.tint('metal', STEEL, new THREE.BoxGeometry(0.19, 0.002, 0.026), { at: [0.6, TOP + 0.026, z + 0.1], rot: [0, 0.16, 0] });
  b.tint('matte', IRON, roundBox(0.09, 0.014, 0.022, 0.005), { at: [0.74, TOP + 0.03, z + 0.076], rot: [0, 0.16, 0] });
  const pot = [1.05, TOP, -3.24];
  b.tint('glossy', 0x5d7f8c, turned([[0, 0], [0.052, 0], [0.058, 0.01], [0.055, 0.15], [0.05, 0.15], [0.05, 0.02]], 22), { at: pot });
  [[-0.02, 0.32, 0.3], [0.024, 0.29, -0.24], [0.004, 0.35, 0.06], [0.018, 0.27, 0.42]].forEach(([dx, len, lean], i) => {
    const [touch, color] = i % 2 ? ['metal', STEEL] : ['matte', 0xb58a56];
    const tip = [dx - Math.sin(lean) * len, len, 0.01 * i];
    b.tint(touch, color, tendril([[dx, 0.02, 0], [dx - Math.sin(lean) * len * 0.5, len * 0.5, 0], tip], () => 0.0055, { segs: 8, sides: 6 }), { at: pot });
    b.tint(touch, color, new THREE.SphereGeometry(0.026, 12, 8), { at: pot.map((v, k) => v + tip[k]), scale: [1, 1.35, 0.3], rot: [0, 0, lean] });
  });
}

function fruitBowl(b, at, size = 1) {
  b.tint('glossy', 0xd8d2c4, turned([[0, 0.004], [0.06, 0], [0.065, 0.012], [0.12, 0.05], [0.15, 0.085], [0.155, 0.085], [0.12, 0.042], [0, 0.018]], 28), { at, scale: [size, size, size] });
  const fruit = [[0, 0.075, 0.04, 0xa8322a], [0.065, 0.075, -0.02, 0xc2a13a], [-0.062, 0.075, -0.018, 0x9aa844], [0.01, 0.135, 0.004, 0xb84a30]];
  for (const [x, y, z, color] of fruit) {
    b.tint('glossy', color, new THREE.SphereGeometry(0.038, 16, 12), { at: [at[0] + x * size, at[1] + y * size, at[2] + z * size], scale: [size, size * 0.92, size] });
    b.tint('matte', 0x4d3a22, new THREE.CylinderGeometry(0.0018, 0.0014, 0.02, 5), { at: [at[0] + x * size, at[1] + (y + 0.041) * size, at[2] + z * size], rot: [0, 0, 0.3] });
  }
}

/** Le basilic et le persil, sur la tablette de la fenêtre. */
function herbs(b) {
  for (const [x, color, seed] of [[1.74, 0x5f8a3e, 1], [2.26, 0x4c7a3a, 5]]) {
    const at = [x, 1.265, WALL + 0.11];
    b.tint('matte', 0xa9623c, turned([[0, 0], [0.042, 0], [0.056, 0.085], [0.062, 0.085], [0.062, 0.105], [0.052, 0.105], [0.05, 0.09], [0, 0.09]], 18), { at });
    for (let i = 0; i < 34; i++) {
      const [a, k] = [i * 2.4 + seed, Math.sqrt(i / 34)];
      const leaf = new THREE.SphereGeometry(0.024, 7, 5);
      b.tint('matte', color, leaf, { at: [x + Math.cos(a) * k * 0.075, 1.265 + 0.215 - k * k * 0.1 + 0.012 * Math.sin(i * 5), at[2] + Math.sin(a) * k * 0.06], scale: [1, 0.28, 0.72], rot: [Math.sin(a) * k, a, -Math.cos(a) * k], shade: (_, c) => c.multiplyScalar(0.72 + 0.4 * (((i * 7) % 5) / 5)) });
    }
  }
}

/** L'étagère au mur, entre le frigo et la fenêtre : assiettes debout, tasses pendues, bocaux. */
function wallShelf(b) {
  const [x0, x1, y, z] = [-0.42, 0.98, 1.92, WALL + 0.12];
  b.tint('matte', WOOD, roundBox(x1 - x0, 0.034, 0.22, 0.006), { at: [(x0 + x1) / 2, y, z] });
  for (const x of [x0 + 0.14, x1 - 0.14]) b.tint('matte', IRON, tendril([[0, 0, -0.1], [0, -0.13, -0.09], [0, -0.03, 0.08]], () => 0.007, { segs: 10, sides: 6 }), { at: [x, y - 0.012, z] });
  [0xe9e4d6, 0x8fa9b0, 0xe9e4d6].forEach((color, i) => b.tint('glossy', color, turned([[0, 0], [0.07, 0.002], [0.125, 0.018], [0.125, 0.022], [0.07, 0.008], [0, 0.006]], 30), { at: [x0 + 0.18 + i * 0.13, y + 0.145, z - 0.07 + i * 0.02], rot: [Math.PI / 2 - 0.22, 0, 0] }));
  [[0.44, 0xc99a4e], [0.58, 0x7d5a3a], [0.72, 0xd8c9a0]].forEach(([dx, filling]) => {
    const at = [x0 + 0.24 + dx, y + 0.017, z];
    b.tint('matte', filling, new THREE.CylinderGeometry(0.044, 0.044, 0.1, 16), { at: [at[0], at[1] + 0.054, z] });
    b.tint('glossy', 0xdfe6e4, turned([[0.047, 0.1], [0.047, 0.125], [0.04, 0.138]], 18), { at });
    b.tint('matte', 0x8b6a44, new THREE.CylinderGeometry(0.043, 0.04, 0.026, 16), { at: [at[0], at[1] + 0.15, z] });
  });
  [0xa9432f, 0xe9e4d6, 0x5d7f8c, 0xd0a23c].forEach((color, i) => {
    const at = [x0 + 0.42 + i * 0.17, y - 0.115, z + 0.02];
    b.tint('glossy', color, turned([[0, 0], [0.03, 0], [0.038, 0.012], [0.04, 0.078], [0.036, 0.078], [0.034, 0.014]], 18), { at, rot: [0, 0, 0.14] });
    b.tint('glossy', color, new THREE.TorusGeometry(0.022, 0.0055, 6, 14), { at: [at[0] + 0.05, at[1] + 0.046, at[2]] });
  });
}

/** Sur la table : un chemin de table, une coupe de fruits. */
function tableTop(b) {
  b.tint('cloth', 0xc9bda2, new THREE.BoxGeometry(0.34, 0.004, 0.96), { at: [0.6, 0.862, -1.8], shade: (p, c) => { if (Math.abs(p.z) > 0.43) c.multiplyScalar(0.7); } });
  fruitBowl(b, [0.6, 0.864, -1.78], 1.1);
  b.tint('cloth', 0x8a3f34, pillow(0.38, 0.36, 0.06), { at: [0.6, 0.6, -1.12] });
}

export function kitchenThings() {
  const b = new TintBatch();
  [sink, stove, fridge, breadAndTools, herbs, wallShelf, tableTop].forEach((build) => build(b));
  fruitBowl(b, [2.86, TOP, -3.12]);
  const g = new THREE.Group();
  b.build(g, { shadow: true });
  return g;
}
