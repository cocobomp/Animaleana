// 🏘️ Le marché : trois étals sous leurs toiles rayées — les fleurs, les fromages, le pain. Repère local : le client
// arrive par +z, le comptoir devant lui.

import * as THREE from 'three';

import { quad } from './townHouse.js';

const POLE = 0xb59a72;
const COUNTER = 0x8f6d48;
const CRUST = [0xb9793a, 0xc98b46, 0xa5642e];
const RIND = [0xd8a94a, 0xe2bd68, 0xb98a3c, 0xcf9440];

/** La toile à rayures sur ses quatre poteaux, et le comptoir. */
function frame(b, [c1, c2], w = 2.8) {
  const [front, back, depth] = [2.15, 2.6, 1.9];
  for (const x of [-w / 2, w / 2]) {
    b.box('planks', [0.07, front, 0.07], POLE, [x, front / 2, depth / 2]);
    b.box('planks', [0.07, back, 0.07], POLE, [x, back / 2, -depth / 2]);
  }
  const n = 8;
  for (let i = 0; i < n; i++) {
    const [xa, xb] = [((i / n) - 0.5) * (w + 0.4), (((i + 1) / n) - 0.5) * (w + 0.4)];
    const color = i % 2 ? c1 : c2;
    b.put('cloth', quad([xa, back + 0.04, -depth / 2 - 0.15], [xb, back + 0.04, -depth / 2 - 0.15], [xb, front, depth / 2 + 0.35], [xa, front, depth / 2 + 0.35]), color);
    b.put('cloth', quad([xa, front, depth / 2 + 0.35], [xb, front, depth / 2 + 0.35], [xb, front - 0.22, depth / 2 + 0.36], [xa, front - 0.22, depth / 2 + 0.36]), color);
  }
  b.box('planks', [w, 0.06, 0.95], COUNTER, [0, 0.86, 0.42], [0.1, 0, 0]);
  b.box('planks', [w - 0.05, 0.8, 0.05], COUNTER, [0, 0.42, 0.84]);
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) b.box('planks', [0.05, 0.85, 0.8], COUNTER, [x, 0.42, 0.42]);
}

/** Des seaux de fleurs coupées, sur le comptoir et par terre. */
function flowerStall(b, blooms) {
  frame(b, [0xf3eee2, 0x5d8a6a]);
  const spots = [[-1.05, 0.88, 0.25], [-0.35, 0.88, 0.25], [0.35, 0.88, 0.25], [1.05, 0.88, 0.25], [-0.75, 0.84, 0.62], [0, 0.84, 0.62], [0.75, 0.84, 0.62], [-1.1, 0, 1.2], [-0.4, 0, 1.25], [0.35, 0, 1.2], [1.05, 0, 1.25]];
  spots.forEach(([x, y, z], i) => {
    b.put('gloss', new THREE.CylinderGeometry(0.17, 0.12, 0.28, 10), i % 3 ? 0x9fa8ab : 0x6f8f86, [x, y + 0.15, z]);
    for (let k = 0; k < 7; k++) {
      const a = (k / 6) * Math.PI * 2;
      const r = k === 6 ? 0 : 0.14;
      b.put('leaf', new THREE.ConeGeometry(0.05, 0.3, 4), 0x568a3e, [x + Math.cos(a) * r * 0.7, y + 0.36, z + Math.sin(a) * r * 0.7]);
      b.put('bloom', new THREE.IcosahedronGeometry(0.075, 0), blooms[(i + (k > 3 ? 1 : 0)) % blooms.length], [x + Math.cos(a) * r, y + 0.5 + (k % 2) * 0.05, z + Math.sin(a) * r], [k, i, 0]);
    }
  });
}

/** Des meules et des quartiers de fromage. */
function cheeseStall(b) {
  frame(b, [0xf3eee2, 0xb4483f]);
  for (let i = 0; i < 4; i++) {
    const x = -1.05 + i * 0.7;
    const n = 1 + (i % 3);
    for (let k = 0; k < n; k++) b.put('paint', new THREE.CylinderGeometry(0.24, 0.24, 0.11, 18), RIND[(i + k) % RIND.length], [x, 0.96 + k * 0.115, 0.24]);
  }
  for (let i = 0; i < 5; i++) {
    const wedge = new THREE.CylinderGeometry(0.2, 0.2, 0.12, 6, 1, false, i, 0.9);
    b.put('paint', wedge, 0xf0d68a, [-1 + i * 0.5, 0.92, 0.7]);
    b.box('paint', [0.13, 0.09, 0.012], 0x2e3a35, [-0.8 + i * 0.5, 0.95, 0.86], [-0.3, 0, 0]);
  }
  b.box('planks', [0.6, 0.03, 0.34], 0xb08a5a, [1.05, 0.9, 0.62]);
}

/** Des miches, des tresses et des baguettes dans leurs paniers. */
function breadStall(b) {
  frame(b, [0xf3eee2, 0xc99a4a]);
  for (let i = 0; i < 5; i++) {
    const x = -1.1 + i * 0.55;
    b.put('planks', new THREE.CylinderGeometry(0.24, 0.19, 0.13, 12), 0x9b7546, [x, 0.96, 0.24]);
    for (let k = 0; k < 4; k++) b.put('paint', new THREE.SphereGeometry(0.1, 8, 6), CRUST[(i + k) % 3], [x + (k % 2 ? 0.09 : -0.09), 1.05 + (k > 1 ? 0.07 : 0), 0.2 + (k % 3) * 0.05], [0, k, 0], [1.25, 0.7, 0.9]);
  }
  for (let i = 0; i < 6; i++) b.put('paint', new THREE.CapsuleGeometry(0.05, 0.42, 3, 7), CRUST[i % 3], [-0.95 + i * 0.13, 0.95, 0.68], [Math.PI / 2 + 0.1, 0, 0.1]);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) b.put('paint', new THREE.SphereGeometry(0.085, 7, 5), CRUST[1], [0.25 + i * 0.36, 0.94, 0.56 + k * 0.08], [0, 0, 0], [1.3 - k * 0.12, 0.75, 1]);
}

const STALLS = { flowers: flowerStall, cheese: cheeseStall, bread: (b) => breadStall(b) };
export const STALL_HALF = { w: 1.6, d: 1.15 };

export const marketStall = (b, kind, blooms) => STALLS[kind](b, blooms);
