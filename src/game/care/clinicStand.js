// Ce qui porte l'animal pendant l'examen (clinic.js) : la table d'inox des petits et son tapis ; pour les grands, le
// plateau de la balance au sol et le travail (deux barres de contention, du côté du fond seulement).

import * as THREE from 'three';

import { TintBatch, roundBox, turned } from '../models/tintKit.js';
import { rubberTexture } from './clinicTextures.js';

/** Hauteur de la table d'examen (m). */
export const TABLE_H = 0.82;
const TABLE_TOP = 0.04;
const MAT_H = 0.012;
const PLATE_H = 0.04;
const STEEL = 0xc3c9cb;
const STEEL_DARK = 0x767f83;
const GREEN = 0x3d6f60;
const AMBER = 0xb98a2c;
const RUBBER_SIZE = 0.115; // (m) ce que couvre l'image du caoutchouc

/** Le dessus de ce qui porte l'animal. */
export const standHeight = (small) => (small ? TABLE_H + TABLE_TOP / 2 + MAT_H : PLATE_H);

/** Le tapis de caoutchouc : w × d, épais de t, posé en y. */
function rubberMat(g, keep, [w, d, t], y) {
  const map = keep(rubberTexture());
  map.repeat.set(w / RUBBER_SIZE, d / RUBBER_SIZE);
  const sides = keep(new THREE.MeshStandardMaterial({ color: 0x2f3a40, roughness: 0.9 }));
  const top = keep(new THREE.MeshStandardMaterial({ map, roughness: 0.82 }));
  const mesh = new THREE.Mesh(keep(new THREE.BoxGeometry(w, t, d)), [sides, sides, top, sides, sides, sides]);
  mesh.position.y = y + t / 2;
  mesh.receiveShadow = true;
  g.add(mesh);
}

/** La table d'examen. Renvoie { group, half } (half : sa demi-longueur). */
export function examTable(keep, { len, width }) {
  const g = new THREE.Group();
  const [w, d] = [Math.max(0.9, len * 1.7), Math.max(0.55, width * 3)];
  const b = new TintBatch();
  b.tint('metal', STEEL, roundBox(w, TABLE_TOP, d, 0.018, 4), { at: [0, TABLE_H, 0] });
  b.tint('metal', STEEL_DARK, roundBox(w * 0.8, 0.05, d * 0.72, 0.01), { at: [0, TABLE_H - 0.042, 0] });
  b.tint('metal', STEEL, turned([[0.17, 0.06], [0.16, 0.085], [0.075, 0.12], [0.07, 0.44], [0.055, 0.45], [0.055, TABLE_H - 0.06]], 28));
  b.tint('metal', STEEL_DARK, turned([[0.071, 0.42], [0.084, 0.425], [0.084, 0.455], [0.056, 0.46]], 28));
  b.tint('matte', 0x3a4244, roundBox(w * 0.52, 0.055, d * 0.72, 0.024, 3), { at: [0, 0.03, 0] });
  b.build(g, { shadow: true });
  rubberMat(g, keep, [w * 0.9, d * 0.84, MAT_H], TABLE_H + TABLE_TOP / 2);
  return { group: g, half: w / 2 };
}

/** La balance au sol et les barres du travail, à la taille de l'animal. */
export function weighingStocks(keep, { len, width, height }) {
  const g = new THREE.Group();
  const [w, d] = [len * 1.45, Math.max(0.6, width * 2.4)];
  const b = new TintBatch();
  b.tint('metal', STEEL_DARK, roundBox(w + 0.06, PLATE_H - 0.008, d + 0.06, 0.012), { at: [0, (PLATE_H - 0.008) / 2, 0] });
  for (const s of [-1, 1]) b.tint('matte', AMBER, roundBox(w + 0.05, 0.006, 0.028, 0.002, 1), { at: [0, PLATE_H - 0.006, s * (d / 2 + 0.012)] });
  const post = Math.max(0.035, height * 0.03);
  const [px, z, top] = [w / 2 + post, -d / 2 - 0.12, height * 1.1];
  for (const x of [-px, px]) {
    b.tint('glossy', GREEN, turned([[0, 0], [post * 2.4, 0], [post * 2.4, 0.014], [post, 0.02], [post, top], [post * 0.7, top + post * 0.5], [0, top + post * 0.62]], 20), { at: [x, 0, z] });
    for (const k of [0.45, 0.85]) b.tint('metal', STEEL_DARK, new THREE.CylinderGeometry(post * 1.28, post * 1.28, post * 2.3, 18), { at: [x, height * k, z] });
  }
  for (const k of [0.45, 0.85]) {
    b.tint('metal', STEEL, new THREE.CylinderGeometry(post * 0.72, post * 0.72, px * 2, 14).rotateZ(Math.PI / 2), { at: [0, height * k, z] });
    b.tint('matte', 0x4a4440, new THREE.CapsuleGeometry(post * 1.15, px * 1.1, 6, 16).rotateZ(Math.PI / 2), { at: [0, height * k, z] });
  }
  b.build(g, { shadow: true });
  rubberMat(g, keep, [w, d, 0.01], PLATE_H - 0.01);
  return g;
}
