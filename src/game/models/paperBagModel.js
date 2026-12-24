// 🛍️ Le sac en papier de l'animalerie : kraft plié, deux anses de corde, une patte dessinée. h : sa hauteur (m).

import * as THREE from 'three';

import { PaintedSet } from './paintedSet.js';
import { cord, shade } from './petToyShapes.js';

const KRAFT = 0xcaa06a;
const INK = 0x3f7a74;

/** Une patte : un coussinet et quatre doigts, à plat sur la face avant. */
function paw(set, z, k) {
  const dot = (x, y, r, sy = 1) => set.add(new THREE.CylinderGeometry(r * k, r * k, 0.002, 20), INK, [x * k, y * k, z], [Math.PI / 2, 0, 0], [1, 1, sy]);
  dot(0, 0.46, 0.105, 0.85);
  for (const [x, y] of [[-0.15, 0.6], [-0.055, 0.68], [0.055, 0.68], [0.15, 0.6]]) dot(x, y, 0.042, 1.25);
}

export function paperBagModel(h = 0.3) {
  const set = new PaintedSet();
  const [w, d] = [h * 0.78, h * 0.42];
  const t = Math.max(0.003, h * 0.012);
  for (const s of [-1, 1]) {
    set.box([w, h, t], KRAFT, [0, h / 2, (s * d) / 2]);
    // (les côtés rentrent un peu : le pli du soufflet)
    for (const k of [-1, 1]) set.box([t, h, d / 2], shade(KRAFT, 0.86), [(s * w) / 2 - s * d * 0.05, h / 2, (k * d) / 4], [0, s * k * 0.2, 0]);
    const y = h * 0.94;
    const z = (s * d) / 2;
    const arc = [[-w * 0.2, y, z + s * t], [-w * 0.17, h * 1.2, z], [0, h * 1.3, z * 0.84], [w * 0.17, h * 1.2, z], [w * 0.2, y, z + s * t]];
    set.add(cord(arc, h * 0.017), 0xf0e4cc);
  }
  set.box([w, t, d], shade(KRAFT, 0.7), [0, t / 2, 0]);
  set.box([w * 0.86, h * 0.05, d * 0.8], 0xf7f1e6, [0, h * 0.97, 0]); // (le papier de soie)
  paw(set, d / 2 + t / 2 + 0.001, h);
  const mesh = set.build({ roughness: 0.92 });
  mesh.name = 'paperBag';
  return mesh;
}

export function disposePaperBag(mesh) {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
}
