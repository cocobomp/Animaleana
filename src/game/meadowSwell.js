// Les ondulations du pré, pour la lumière seulement : des bosses larges et douces dont le soleil éclaire un flanc et laisse
// l'autre à l'ombre. Le sol, lui, ne bouge pas (personne ne marche en l'air) : seules les normales du terrain changent.

import * as THREE from 'three';

import { valueNoise } from './valueNoise.js';

// Bosses : taille (par mètre) et hauteur (m), des grandes aux petites.
const SWELLS = [{ size: 0.045, height: 2.2 }, { size: 0.12, height: 0.6 }];
const STEP = 1.2; // (m : écart des deux points qui donnent la pente)
// La cour reste plate : les bosses naissent à cette distance (m) de son milieu, pleines un peu plus loin.
const YARD = [16, 34];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Hauteur (m) des bosses en (x, z). */
export function swellAt(x, z) {
  let h = 0;
  for (const { size, height } of SWELLS) h += (valueNoise(x * size + 60, z * size + 90) - 0.5) * height;
  return h * smooth(YARD[0], YARD[1], Math.hypot(x, z));
}

/** Penche les normales d'un terrain (sommets dans le repère du monde) comme si ses bosses y étaient. flat(x, z) : 1 où le sol est plat pour de bon. */
export function swellNormals(geometry, flat = () => 0) {
  const { position: p, normal } = geometry.attributes;
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const k = (1 - flat(x, z)) / (2 * STEP);
    if (k <= 0) continue;
    n.fromBufferAttribute(normal, i);
    n.x -= (swellAt(x + STEP, z) - swellAt(x - STEP, z)) * k * n.y;
    n.z -= (swellAt(x, z + STEP) - swellAt(x, z - STEP)) * k * n.y;
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}
