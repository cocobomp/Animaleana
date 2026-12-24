// Un box d'écurie pas encore acheté : la réserve de la ferme. Sol de terre battue et brins de paille, bottes en quinconce,
// planches et échelle contre le mur, sacs de copeaux, fourche et pelle. Repère du bâtiment ; dir : du mur vers l'allée.

import * as THREE from 'three';

import { painted } from './insideTextures.js';
import { add, bale } from './interiorKit.js';
import { PaintedSet } from './paintedSet.js';
import { sack } from './petFurniture.js';
import { bakeMeshes } from './tackModels.js';

const DEPTH = 1.65; // (m) du milieu du box au mur du fond
const FLOOR = [2.9, 3.4];

/** Brins de paille éparpillés sur le sol nu, plus serrés près des bottes (haut de l'image). */
const scatterTexture = () => painted('scatter', 512, 512, (ctx, w, h, rnd) => {
  ctx.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const y = h * rnd() ** 1.7;
    const x = rnd() * w;
    const a = rnd() * 6.3;
    const l = 5 + rnd() * 13;
    ctx.strokeStyle = ['#d9bd7a', '#b8975a', '#ecd9a4', '#8f7444'][Math.floor(rnd() * 4)];
    ctx.lineWidth = 0.7 + rnd() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
});
export const scatterMaterial = () => new THREE.MeshStandardMaterial({ map: scatterTexture(), transparent: true, depthWrite: false, roughness: 1 });

/** Outils et matériaux rangés contre le mur du fond et les côtés. */
function stored({ x, z, dir, i }) {
  const set = new PaintedSet();
  const back = z - dir * DEPTH;
  const side = i % 2 ? -1 : 1;
  const wood = [0xa98559, 0x94714a, 0xb8976a, 0x866542];
  // Planches debout, un peu penchées (au fond seulement : devant, elles cacheraient l'allée), et une pile à plat.
  for (let k = 0; dir > 0 && k < 5; k++) set.box([0.15, 1.75 + (k % 3) * 0.14, 0.03], wood[k % 4], [x + side * (0.72 + k * 0.13), 0.95, back + dir * (0.24 + k * 0.02)], [dir * -0.13, 0, (k - 2) * 0.012]);
  for (let k = 0; k < 6; k++) set.box([0.17, 0.045, 1.5], wood[(k + 1) % 4], [x + side * (1.05 + (k % 2) * 0.19), 0.12 + Math.floor(k / 2) * 0.05, z + dir * 0.55], [0, 0.02 * (k - 2), 0]);
  // Sacs de copeaux, deux couchés, un debout.
  set.add(sack(0.5, 0.72, 0.3), 0xcdb894, [x - side * 0.95, 0.08, z + dir * 0.75], [0, dir > 0 ? 0.3 : 2.8, 0]);
  set.add(sack(0.5, 0.72, 0.3), 0xa9946f, [x - side * 0.5, 0.2, z + dir * 1.12], [-Math.PI / 2, 0, 0.5]);
  // Fourche et pelle.
  for (const [dx, head] of dir > 0 ? [[0.05, 'fork'], [0.26, 'spade']] : []) {
    const px = x + side * dx;
    const pz = back + dir * 0.32;
    set.tube(0.016, 1.35, 0xb08a58, [px, 0.98, pz], [dir * -0.16, 0, 0], 8);
    if (head === 'spade') set.box([0.2, 0.28, 0.02], 0x6f777c, [px, 0.24, pz + dir * 0.12], [dir * -0.16, 0, 0]);
    else for (const o of [-1.5, -0.5, 0.5, 1.5]) set.tube(0.007, 0.3, 0x5a6166, [px + o * 0.055, 0.22, pz + dir * 0.12], [dir * -0.16, 0, 0], 5);
  }
  return set.build({ roughness: 0.85 });
}

/** La réserve d'un box fermé : { x, z (milieu du box), dir, i }, M : les matières communes des box. */
export function storeRoom(at, M) {
  const { x, z, dir, i } = at;
  const g = new THREE.Group();
  const still = new THREE.Group();
  g.add(still);
  add(still, new THREE.BoxGeometry(FLOOR[0], 0.02, FLOOR[1]), M.slab, [x, 0.068, z], null, false);
  const side = i % 2 ? -1 : 1;
  const pile = [[-0.95, 0, 0], [-0.42, 0, 0.03], [-0.98, 1, 0.02], [-0.46, 1, -0.02], [-0.72, 2, 0.04]];
  for (const [dx, level, dz] of pile) bale(still, [x + side * dx, 0.29 + level * 0.41, z - dir * (DEPTH - 0.62 - dz)], 0xc4ad74, Math.PI / 2 + dz * 2);
  bakeMeshes(still);
  add(g, new THREE.PlaneGeometry(...FLOOR), M.litter, [x, 0.084, z], [-Math.PI / 2, 0, dir > 0 ? 0 : Math.PI], false);
  g.add(stored(at));
  return g;
}
