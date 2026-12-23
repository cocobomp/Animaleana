// Couleur d'une mèche de poil le long de sa longueur (furLay.js) : celle des mèches plantées là où elle passe. Sans cela,
// les rayures fines (chat tigré) se cassent en tirets. Sans rendu : testé en node.
import * as THREE from 'three';

/** Maille (m) de la recherche, et accord des normales (même côté de la peau). */
const CELL = 0.006;
const SAME_SIDE = 0.3;

const _q = new THREE.Vector3();
const _m = new THREE.Vector3();

/** Cherche les mèches par leur racine : near(p, n) → la plus proche du point p, poussant du même côté de la peau que n ; -1 : aucune. */
function rootFinder(roots) {
  const box = new THREE.Box3();
  for (const r of roots) box.expandByPoint(_q.fromArray(r.skin.position));
  const size = box.getSize(new THREE.Vector3()).divideScalar(CELL).floor().addScalar(1);
  const cellOf = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= size.x || y >= size.y || z >= size.z ? -1 : x + size.x * (y + size.y * z));
  const first = new Int32Array(size.x * size.y * size.z).fill(-1);
  const next = new Int32Array(roots.length);
  const spot = (p) => _m.copy(p).sub(box.min).divideScalar(CELL).floor();
  roots.forEach((r, i) => {
    const { x, y, z } = spot(_q.fromArray(r.skin.position));
    next[i] = first[cellOf(x, y, z)];
    first[cellOf(x, y, z)] = i;
  });
  return (p, n) => {
    const { x, y, z } = spot(p);
    let best = -1;
    let least = Infinity;
    for (let k = 0; k < 27; k++) {
      const cell = cellOf(x - 1 + (k % 3), y - 1 + (Math.floor(k / 3) % 3), z - 1 + Math.floor(k / 9));
      for (let i = cell < 0 ? -1 : first[cell]; i >= 0; i = next[i]) {
        const { position: a, normal: b } = roots[i].skin;
        const d = (a[0] - p.x) ** 2 + (a[1] - p.y) ** 2 + (a[2] - p.z) ** 2;
        if (d >= least || b[0] * n[0] + b[1] * n[1] + b[2] * n[2] < SAME_SIDE) continue;
        least = d;
        best = i;
      }
    }
    return best;
  };
}

/**
 * Où lire la couleur de la mèche i quand elle passe au point p : (i, p) → numéro de la mèche qui pousse là. flow : part du
 * chemin suivie (1 : juste dessous ; moins : sa pointe garde un peu de la couleur de sa racine).
 */
export function tintAlong(roots, flow) {
  const near = rootFinder(roots);
  return (i, p) => {
    const { position, normal } = roots[i].skin;
    const found = near(_q.fromArray(position).lerp(p, flow), normal);
    return found < 0 ? i : found;
  };
}
