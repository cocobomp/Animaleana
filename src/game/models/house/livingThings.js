// Le salon de la maison : le poêle à bois et ses bûches, les livres, ce qui est posé sur la table basse et le canapé, le
// portemanteau, le tapis de l'entrée et les bottes. Repère de la maison (houseInterior.js).

import * as THREE from 'three';

import { tendril } from '../../care/objects/tendril.js';
import { rng } from '../../care/textures.js';
import { TintBatch, pillow, roundBox, turned } from '../tintKit.js';
import { woodFire } from './woodFire.js';

const FLOOR = 0.14;
export const STOVE = { x: 4.1, z: -0.12 };
export const COATS = { x: -1.14, z: 2.32 };
export const BOOKCASE = { x: 0.95, z: -0.15 };
const PIPE_END = 4.88; // (le mur de droite : le tuyau y entre)
const IRON = 0x2b2c2e;
const WOOD = 0x8a6440;
const BRASS = 0xb08d4c;

function woodStove(b) {
  const { x, z } = STOVE;
  const y = FLOOR;
  b.tint('matte', 0x4c4d4e, roundBox(1.0, 0.03, 0.82, 0.006), { at: [x, y + 0.015, z + 0.06] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.tint('matte', IRON, turned([[0, 0], [0.03, 0], [0.018, 0.04], [0.026, 0.13]], 10), { at: [x + sx * 0.22, y + 0.03, z + sz * 0.15] });
  b.tint('matte', IRON, roundBox(0.56, 0.56, 0.42, 0.03, 3), { at: [x, y + 0.42, z] });
  b.tint('matte', IRON, roundBox(0.63, 0.034, 0.49, 0.014, 3), { at: [x, y + 0.715, z] });
  b.tint('matte', 0x37383a, roundBox(0.44, 0.42, 0.03, 0.02, 3), { at: [x, y + 0.44, z + 0.218] });
  b.tint('metal', BRASS, new THREE.TorusGeometry(0.022, 0.006, 6, 14), { at: [x + 0.185, y + 0.44, z + 0.245] });
  // le tuyau, ses bagues, et la bouilloire en fonte qui humidifie l'air
  const pipe = [[0, 0.86, 0], [0, 1.3, 0], [0, 1.98, 0], [0.05, 2.12, 0], [0.2, 2.17, 0], [0.5, 2.17, 0], [PIPE_END - x, 2.17, 0]];
  b.tint('matte', IRON, tendril(pipe, () => 0.062, { segs: 40, sides: 16 }), { at: [x, 0, z - 0.07] });
  for (const ry of [0.89, 1.7]) b.tint('matte', 0x3a3b3d, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 18), { at: [x, ry, z - 0.07] });
  b.tint('matte', 0x3a3b3d, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20).rotateZ(Math.PI / 2), { at: [PIPE_END, 2.17, z - 0.07] });
  b.tint('matte', 0x3c3e40, turned([[0, 0], [0.06, 0], [0.082, 0.03], [0.07, 0.075], [0.035, 0.092], [0, 0.1]], 18), { at: [x + 0.18, y + 0.732, z + 0.08] });
  b.tint('matte', 0x3c3e40, new THREE.TorusGeometry(0.06, 0.005, 6, 16, Math.PI), { at: [x + 0.18, y + 0.8, z + 0.08] });
}

/** Les bûches rangées à côté du poêle. */
function logs(b) {
  const r = rng(221);
  const at = [STOVE.x + 0.66, FLOOR, STOVE.z - 0.06];
  [[4, 0.06], [3, 0.165], [2, 0.262]].forEach(([n, y]) => {
    for (let i = 0; i < n; i++) {
      const radius = 0.05 + r() * 0.012;
      const bark = new THREE.CylinderGeometry(radius, radius * 0.96, 0.34, 12, 1, true).rotateX(Math.PI / 2);
      const place = { at: [at[0] + (i - (n - 1) / 2) * 0.118, at[1] + y, at[2]], rot: [0, (r() - 0.5) * 0.1, r() * 6] };
      b.tint('matte', 0x6b5440, bark, { ...place, shade: (p, c) => c.multiplyScalar(0.7 + 0.5 * Math.abs(Math.sin(p.x * 210 + p.y * 160))) });
      b.tint('matte', 0xcfa873, new THREE.CircleGeometry(radius, 14).translate(0, 0, 0.17), { ...place, shade: (p, c) => c.multiplyScalar(0.8 + 0.2 * Math.sin(Math.hypot(p.x, p.y) * 520)) });
    }
  });
}

const BOOKS = [0x6e2f2a, 0x2f4557, 0x9a7a3e, 0x46583f, 0x54404f, 0xbfb39a, 0x7a5a3c, 0x33302e, 0x8f9a93, 0xa35b3a];
/** La hauteur de chaque rayon de la bibliothèque (m), et le côté qu'y prennent les livres. */
const ROWS = [[0.2, 'left'], [0.55, 'all'], [0.92, 'right'], [1.29, 'all'], [1.655, 'left']];
const SHELF = { x0: BOOKCASE.x - 0.53, x1: BOOKCASE.x + 0.53, z: BOOKCASE.z + 0.03, half: 0.53 };

function books(b) {
  const r = rng(233);
  for (const [y, side] of ROWS) {
    let x = side === 'right' ? SHELF.x0 + SHELF.half : SHELF.x0;
    const end = side === 'left' ? SHELF.x0 + SHELF.half : SHELF.x1;
    while (x < end - 0.03) {
      const [w, h, d] = [0.016 + r() * 0.026, 0.17 + r() * 0.09, 0.13 + r() * 0.04];
      const isLeaning = r() < 0.08;
      const color = BOOKS[Math.floor(r() * BOOKS.length)];
      const at = [x + w / 2 + (isLeaning ? 0.02 : 0), y + h / 2, SHELF.z + 0.02 - (0.17 - d) / 2];
      const rot = [0, 0, isLeaning ? 0.16 : 0];
      b.tint('matte', color, new THREE.BoxGeometry(w, h, d), { at, rot, shade: (p, c, n) => { if (n.y > 0.5) c.set(0xd9ceb4); } });
      b.tint('matte', 0xc9a659, new THREE.BoxGeometry(w * 0.8, 0.005, 0.002), { at: [at[0], y + h * 0.78, at[2] + d / 2], rot });
      x += w + 0.0015 + (isLeaning ? 0.05 : 0);
    }
  }
}

/** Sur les rayons, entre les livres : une coupe gagnée, une photo, une boîte, un petit cheval de bois. */
function shelfThings(b) {
  const { z } = SHELF;
  const { x: cx } = BOOKCASE;
  b.tint('metal', BRASS, turned([[0, 0], [0.04, 0], [0.042, 0.012], [0.012, 0.03], [0.01, 0.06], [0.04, 0.085], [0.052, 0.16], [0.048, 0.16], [0.03, 0.09]], 22), { at: [cx + 0.22, 1.655, z] });
  for (const s of [-1, 1]) b.tint('metal', BRASS, new THREE.TorusGeometry(0.026, 0.004, 6, 14), { at: [cx + 0.22 + s * 0.06, 1.655 + 0.125, z] });
  b.tint('matte', WOOD, roundBox(0.17, 0.21, 0.014, 0.004), { at: [cx + 0.4, 1.655 + 0.105, z - 0.02], rot: [-0.16, -0.2, 0] });
  b.tint('matte', 0x8fa38a, new THREE.PlaneGeometry(0.13, 0.17), { at: [cx + 0.3985, 1.655 + 0.1065, z - 0.01], rot: [-0.16, -0.2, 0], shade: (p, c) => { if (p.y > 0) c.set(0xc9d4d6); } });
  for (const [dx, color] of [[0.16, 0xb7a37c], [0.39, 0x7c8a86]]) {
    const x = cx + dx;
    b.tint('cloth', color, roundBox(0.2, 0.2, 0.18, 0.015, 3), { at: [x, 0.3, z] });
    b.tint('matte', 0xe9e0cc, new THREE.BoxGeometry(0.07, 0.03, 0.002), { at: [x, 0.32, z + 0.0915] });
  }
  // le cheval de bois
  const wood = 0xb48a5a;
  const [hx, hy] = [cx - 0.27, 0.92];
  const at = (x, y) => [hx + x, hy + y, z];
  b.tint('matte', wood, new THREE.CapsuleGeometry(0.026, 0.07, 4, 12).rotateZ(Math.PI / 2), { at: at(0, 0.115) });
  for (const [dx, lean] of [[-0.045, 0.1], [-0.03, -0.08], [0.035, 0.06], [0.05, -0.12]]) b.tint('matte', wood, new THREE.CylinderGeometry(0.01, 0.007, 0.1, 8), { at: at(dx, 0.05), rot: [0, 0, lean] });
  b.tint('matte', wood, tendril([[0.05, 0.12, 0], [0.085, 0.165, 0], [0.095, 0.195, 0]], (k) => 0.024 - 0.008 * k, { segs: 8, sides: 10 }), { at: [hx, hy, z] });
  b.tint('matte', wood, new THREE.SphereGeometry(0.018, 12, 8), { at: at(0.115, 0.195), scale: [1.7, 0.85, 0.8], rot: [0, 0, -0.5] });
  b.tint('matte', 0x3b2a1c, tendril([[0.03, 0.15, 0], [0.065, 0.19, 0], [0.09, 0.214, 0]], () => 0.007, { segs: 8, sides: 6 }), { at: [hx, hy, z] });
  b.tint('matte', 0x3b2a1c, tendril([[-0.055, 0.13, 0], [-0.085, 0.1, 0], [-0.088, 0.04, 0]], (k) => 0.008 - 0.003 * k, { segs: 8, sides: 6 }), { at: [hx, hy, z] });
}

/** Une tasse, une bougie, un magazine ouvert sur la table basse. */
function coffeeTable(b) {
  const y = 0.612;
  b.tint('glossy', 0x4f6f7c, turned([[0, 0], [0.032, 0], [0.04, 0.012], [0.042, 0.088], [0.038, 0.088], [0.036, 0.014]], 20), { at: [2.98, y, 1.38] });
  b.tint('matte', 0x3d2417, new THREE.CircleGeometry(0.036, 18).rotateX(-Math.PI / 2), { at: [2.98, y + 0.074, 1.38] });
  b.tint('glossy', 0x4f6f7c, new THREE.TorusGeometry(0.024, 0.006, 6, 14), { at: [3.03, y + 0.046, 1.38] });
  b.tint('matte', 0xe8dfc8, new THREE.CylinderGeometry(0.032, 0.032, 0.07, 18), { at: [2.62, y + 0.035, 1.3] });
  b.tint('matte', 0x2a2018, new THREE.CylinderGeometry(0.0015, 0.0015, 0.014, 5), { at: [2.62, y + 0.077, 1.3] });
  for (const s of [-1, 1]) {
    const page = new THREE.PlaneGeometry(0.2, 0.27, 10, 1).rotateX(-Math.PI / 2);
    const p = page.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, 0.006 + 0.016 * Math.sin(((p.getX(i) * -s + 0.1) / 0.2) * Math.PI) * 0.9);
    page.computeVertexNormals();
    b.tint('matte', 0xf0ece2, page, { at: [2.76 + s * 0.099, y, 1.63], shade: (q, c) => { if (s < 0 ? q.z < 0.02 : q.z > 0.05) c.set(s < 0 ? 0x86906c : 0xb9a88a); } });
  }
}

const isStripe = (v, step, width) => Math.abs((((v % step) + step) % step) - step / 2) < width;
/** Un tissu écossais. */
const tartan = (p, c) => {
  if (isStripe(p.x, 0.12, 0.018)) c.multiplyScalar(0.55);
  if (isStripe(p.z, 0.12, 0.018)) c.multiplyScalar(0.6);
  if (isStripe(p.x + 0.03, 0.12, 0.004) || isStripe(p.z + 0.03, 0.12, 0.004)) c.set(0xd8c9a4);
};

function onTheSofa(b) {
  b.tint('cloth', 0x8a4a38, pillow(0.44, 0.44, 0.17), { at: [4.62, 0.83, 0.92], rot: [0, 0, Math.PI / 2 - 0.36] });
  b.tint('cloth', 0xc3b083, pillow(0.4, 0.4, 0.16), { at: [4.55, 0.81, 1.27], rot: [0.12, 0.2, Math.PI / 2 - 0.42] });
  for (let i = 0; i < 3; i++) b.tint('cloth', 0x5f7a72, new THREE.BoxGeometry(0.46, 0.03, 0.42, 24, 1, 24), { at: [4.42, 0.66 + i * 0.031, 2.2], rot: [0, 0.1 + i * 0.03, 0], shade: tartan });
  b.tint('cloth', 0x9c6a42, pillow(0.38, 0.38, 0.15), { at: [1.13, 0.77, 2.63], rot: [0.55, 2.3, 0] });
}

/** Une veste pendue : les épaules, le corps qui s'évase en plis. */
function coat(b, { at, color, tall, turn }) {
  const geo = turned([[0.02, 0], [0.09, -0.025], [0.15, -0.09], [0.15, -0.3], [0.175, -tall], [0.165, -tall]], 26);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const fold = 1 + 0.1 * Math.sin(Math.atan2(z, x) * 7) * Math.min(1, -y / tall);
    p.setXYZ(i, x * fold * 1.25, y, z * fold * 0.62);
  }
  geo.computeVertexNormals();
  b.tint('cloth', color, geo, { at, rot: [0, turn, 0] });
  for (const s of [-1, 1]) {
    const arm = [[s * 0.15, -0.07, 0], [s * 0.225, -0.24, 0.015], [s * 0.225, -tall * 0.82, 0.03]];
    b.tint('cloth', color, tendril(arm, (k) => 0.052 - 0.012 * k, { segs: 10, sides: 10 }), { at, rot: [0, turn, 0] });
  }
}

/** Le portemanteau de l'entrée : la veste d'écurie, le ciré, la bombe. */
function coatStand(b) {
  const { x, z } = COATS;
  b.tint('matte', WOOD, new THREE.CylinderGeometry(0.02, 0.024, 1.66, 12), { at: [x, FLOOR + 0.85, z] });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    const leg = [[0, 0.17, 0], [Math.cos(a) * 0.12, 0.13, Math.sin(a) * 0.12], [Math.cos(a) * 0.24, 0.012, Math.sin(a) * 0.24]];
    const peg = [[0, 1.52, 0], [Math.cos(a) * 0.09, 1.55, Math.sin(a) * 0.09], [Math.cos(a) * 0.13, 1.63, Math.sin(a) * 0.13]];
    for (const points of [leg, peg]) b.tint('matte', WOOD, tendril(points, () => 0.0125, { segs: 8, sides: 8 }), { at: [x, FLOOR, z] });
  }
  coat(b, { at: [x + 0.12, FLOOR + 1.55, z + 0.1], color: 0x3d5244, tall: 0.78, turn: 0.9 });
  coat(b, { at: [x - 0.08, FLOOR + 1.54, z - 0.11], color: 0xb08a3c, tall: 0.86, turn: 0.7 });
  // la bombe, posée tout en haut
  b.tint('matte', 0x1f2023, new THREE.SphereGeometry(0.115, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), { at: [x, FLOOR + 1.64, z], scale: [0.92, 0.95, 1.14] });
  b.tint('matte', 0x1f2023, new THREE.CylinderGeometry(0.1, 0.1, 0.008, 18, 1, false, -0.9, 1.8), { at: [x, FLOOR + 1.645, z + 0.085] });
}

function riderBoots(b) {
  for (const [dx, turn] of [[0, 0.12], [0.14, -0.06]]) {
    const at = [COATS.x + 0.36 + dx, FLOOR, 3.12];
    const rot = [0, Math.PI + turn, 0];
    b.tint('glossy', 0x231a15, turned([[0.038, 0.07], [0.043, 0.13], [0.056, 0.3], [0.06, 0.42], [0.056, 0.422], [0.04, 0.12]], 18), { at, rot, scale: [1, 1, 1.18] });
    b.tint('glossy', 0x231a15, new THREE.SphereGeometry(0.045, 16, 10), { at, rot, scale: [1, 1, 1] });
    b.tint('glossy', 0x231a15, new THREE.SphereGeometry(1, 18, 10).scale(0.044, 0.046, 0.125).translate(0, 0.05, 0.06), { at, rot });
    b.tint('matte', 0x15100d, roundBox(0.082, 0.018, 0.25, 0.008).translate(0, 0.01, 0.055), { at, rot });
  }
  b.tint('cloth', 0x8a6f4a, roundBox(0.95, 0.022, 0.56, 0.008), { at: [0, FLOOR + 0.02, 3.02], shade: (p, c) => c.multiplyScalar(Math.abs(p.x) > 0.44 || Math.abs(p.z) > 0.25 ? 0.5 : 1) });
}

/** Rend { group, fire } : fire est le feu derrière la vitre du poêle (woodFire.js). */
export function livingThings() {
  const b = new TintBatch();
  [woodStove, logs, books, shelfThings, coffeeTable, onTheSofa, coatStand, riderBoots].forEach((build) => build(b));
  const group = new THREE.Group();
  b.build(group, { shadow: true });
  const fire = woodFire(0.33, 0.27);
  fire.position.set(STOVE.x, FLOOR + 0.45, STOVE.z + 0.2345);
  group.add(fire);
  return { group, fire };
}
