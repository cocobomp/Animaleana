// 🏘️ Ce qui meuble la rue et la place : la fontaine de pierre, les réverbères, les bancs ronds autour des arbres, les
// bacs à fleurs, les tables du café. Chaque pièce se pose au repère courant du lot (b.local).

import * as THREE from 'three';

const STONE = 0xc2baa9;
const STONE_DARK = 0xa79f8e;
const IRON = 0x24282a;
const WOOD = 0x8f6b46;
export const FOUNTAIN = { r: 2.3, rim: 0.62, water: 0.5, pillar: 2.5, spout: 1.35 };

/** Un anneau à n pans, creux (margelle, bac), de rayon r, haut de h, épais de t. */
function ringWall(r, h, t, n) {
  const s = new THREE.Shape(Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r)));
  const inner = r - t;
  s.holes.push(new THREE.Path(Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos((-i / n) * Math.PI * 2) * inner, Math.sin((-i / n) * Math.PI * 2) * inner))));
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

/** La fontaine à huit pans : deux marches, le bassin, la colonne et sa boule, quatre goulots de bronze. */
export function fountain(b) {
  const { r, rim, pillar, spout } = FOUNTAIN;
  b.put('stone', new THREE.CylinderGeometry(r + 0.7, r + 0.75, 0.14, 8), STONE_DARK, [0, 0.07, 0], [0, Math.PI / 8, 0]);
  b.put('stone', ringWall(r, rim, 0.24, 8), STONE, [0, 0.12, 0], [0, Math.PI / 8, 0]);
  b.put('stone', ringWall(r + 0.09, 0.1, 0.4, 8), STONE, [0, rim + 0.1, 0], [0, Math.PI / 8, 0]);
  b.put('stone', new THREE.CylinderGeometry(r - 0.2, r - 0.2, 0.08, 8), 0x6f7a72, [0, 0.16, 0], [0, Math.PI / 8, 0]);
  b.put('stone', new THREE.CylinderGeometry(0.46, 0.56, 0.75, 8), STONE, [0, 0.5, 0]);
  b.put('stone', new THREE.CylinderGeometry(0.27, 0.34, pillar - 0.7, 8), STONE, [0, 0.8 + (pillar - 0.7) / 2, 0]);
  b.put('stone', new THREE.CylinderGeometry(0.44, 0.3, 0.2, 8), STONE, [0, pillar + 0.18, 0]);
  b.put('stone', new THREE.SphereGeometry(0.3, 14, 10), STONE, [0, pillar + 0.52, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    b.rod('gloss', [c * 0.3, spout, s * 0.3], [c * 0.82, spout + 0.02, s * 0.82], 0.035, 0x8a6a38);
    b.rod('gloss', [c * 0.82, spout + 0.03, s * 0.82], [c * 0.86, spout - 0.08, s * 0.86], 0.034, 0x8a6a38);
  }
  // (des géraniums autour de la colonne, dans un bac de pierre)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.put('leaf', new THREE.IcosahedronGeometry(0.17, 0), 0x4a7d36, [Math.cos(a) * 0.52, 0.96, Math.sin(a) * 0.52], [i, i, 0]);
    b.put('bloom', new THREE.IcosahedronGeometry(0.13, 0), i % 3 ? 0xd4383f : 0xf2e9e4, [Math.cos(a + 0.2) * 0.58, 1.08, Math.sin(a + 0.2) * 0.58], [i, 0, i]);
  }
}

/** Un réverbère de fonte : fût, crosse, lanterne à quatre vitres (elles s'allument le soir). Rend la hauteur de sa lumière. */
export function streetLamp(b) {
  b.put('iron', new THREE.CylinderGeometry(0.075, 0.13, 0.5, 8), IRON, [0, 0.25, 0]);
  b.put('iron', new THREE.CylinderGeometry(0.03, 0.05, 2.9, 8), IRON, [0, 1.9, 0]);
  b.put('iron', new THREE.TorusGeometry(0.06, 0.018, 5, 10), IRON, [0, 2.9, 0], [Math.PI / 2, 0, 0]);
  const y = 3.62;
  b.put('iron', new THREE.CylinderGeometry(0.1, 0.05, 0.1, 6), IRON, [0, y - 0.3, 0]);
  for (let i = 0; i < 4; i++) {
    b.local([0, y, 0], (i * Math.PI) / 2, () => {
      const pane = new THREE.PlaneGeometry(0.27, 0.44);
      pane.rotateX(-0.12);
      b.put('glass', pane, 0, [0, 0, 0.155]);
      b.rod('iron', [0.115, -0.23, 0.115], [0.165, 0.23, 0.165], 0.012, IRON, 4);
    });
  }
  b.put('iron', new THREE.ConeGeometry(0.27, 0.22, 4), IRON, [0, y + 0.33, 0], [0, Math.PI / 4, 0]);
  b.put('iron', new THREE.SphereGeometry(0.035, 6, 5), IRON, [0, y + 0.47, 0]);
  return y;
}

/** Le banc rond autour d'un arbre : une grille au pied, des lattes en éventail, un dossier bas. */
export function roundBench(b) {
  const [r0, r1] = [0.75, 1.22];
  const n = 8;
  b.put('stone', ringWall(0.7, 0.05, 0.16, 12), STONE_DARK, [0, 0.01, 0]);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    b.local([0, 0, 0], a, () => {
      for (const r of [r0 + 0.06, (r0 + r1) / 2, r1 - 0.06]) b.box('planks', [2 * r * Math.tan(Math.PI / n) - 0.03, 0.045, 0.13], WOOD, [0, 0.45, r]);
      b.box('planks', [2 * (r0 - 0.02) * Math.tan(Math.PI / n), 0.16, 0.04], WOOD, [0, 0.72, r0 - 0.02]);
    });
    b.local([0, 0, 0], (i / n) * Math.PI * 2, () => {
      b.box('iron', [0.04, 0.44, 0.05], IRON, [0, 0.22, r1 - 0.1]);
      b.box('iron', [0.04, 0.8, 0.05], IRON, [0, 0.4, r0]);
      b.box('iron', [0.04, 0.04, r1 - r0], IRON, [0, 0.41, (r0 + r1) / 2]);
    });
  }
}

/** Un banc droit (dossier vers -z). */
export function bench(b) {
  for (const z of [-0.16, 0, 0.16]) b.box('planks', [1.7, 0.045, 0.13], WOOD, [0, 0.45, z]);
  for (const y of [0.66, 0.82]) b.box('planks', [1.7, 0.12, 0.04], WOOD, [0, y, -0.27 - (y - 0.66) * 0.3], [-0.2, 0, 0]);
  for (const x of [-0.7, 0.7]) {
    b.box('iron', [0.05, 0.44, 0.42], IRON, [x, 0.22, 0]);
    b.rod('iron', [x, 0.42, -0.2], [x, 0.9, -0.34], 0.022, IRON, 5);
  }
}

/** Un bac de bois plein de fleurs (couleurs de la saison). */
export function planter(b, { blooms, leaf = 0x4d8138, w = 1.3, seed = 0 }) {
  b.box('planks', [w, 0.46, 0.5], 0x7a5a3e, [0, 0.23, 0]);
  b.box('paint', [w - 0.08, 0.04, 0.42], 0x3b2b1e, [0, 0.45, 0]);
  const n = Math.round(w * 7);
  for (let i = 0; i < n; i++) {
    const [x, z] = [(i / (n - 1) - 0.5) * (w - 0.2), ((i * 3 + seed) % 3 - 1) * 0.13];
    const up = ((i * 5 + seed) % 4) * 0.05;
    b.put('leaf', new THREE.IcosahedronGeometry(0.15, 0), leaf, [x, 0.55 + up * 0.5, z], [i, seed, 0]);
    b.put('bloom', new THREE.IcosahedronGeometry(0.085, 0), blooms[(i + seed) % blooms.length], [x + 0.04, 0.7 + up, z + 0.04], [seed, i, 0]);
  }
}

/** Une table ronde de café et ses deux chaises ; parasol en été. */
export function cafeTable(b, { parasol = null, seed = 0 }) {
  b.put('gloss', new THREE.CylinderGeometry(0.36, 0.36, 0.035, 18), 0xd9d3c6, [0, 0.74, 0]);
  b.rod('iron', [0, 0, 0], [0, 0.73, 0], 0.03, IRON);
  b.put('iron', new THREE.CylinderGeometry(0.22, 0.24, 0.03, 12), IRON, [0, 0.015, 0]);
  b.put('gloss', new THREE.CylinderGeometry(0.04, 0.03, 0.07, 10), 0xf4f1ea, [0.12, 0.79, 0.08]);
  for (let i = 0; i < 2; i++) {
    b.local([Math.cos(seed + i * Math.PI) * 0.72, 0, Math.sin(seed + i * Math.PI) * 0.72], Math.PI / 2 - (seed + i * Math.PI) + Math.PI, () => {
      b.box('planks', [0.4, 0.035, 0.38], 0x5f7f6d, [0, 0.45, 0]);
      b.box('planks', [0.4, 0.22, 0.03], 0x5f7f6d, [0, 0.8, -0.2]);
      for (const [x, z, h] of [[-0.17, 0.16, 0.45], [0.17, 0.16, 0.45], [-0.17, -0.18, 0.9], [0.17, -0.18, 0.9]]) b.rod('iron', [x, 0, z], [x, h, z], 0.014, IRON, 4);
    });
  }
  if (!parasol) return;
  b.rod('planks', [0, 0.7, 0], [0, 2.55, 0], 0.028, 0xcbb28a);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const cone = new THREE.ConeGeometry(1.45, 0.5, 1, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
    b.put('cloth', cone, parasol[i % 2], [0, 2.42, 0]);
  }
}
