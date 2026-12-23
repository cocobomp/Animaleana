// Mèches de poil (furSow.js) qui suivent la peau sur leur longueur : quelle mèche pousse là où passe un point de la
// mèche, comment rester au-dessus de cette peau, et ce qui l'y tient. Sans rendu : testé en node.
import * as THREE from 'three';

/** Recherche de la peau que longe une mèche (skinAlong) : maille (m), et accord des normales (même côté de la peau). */
const SKIN_CELL = 0.006;
const SAME_SIDE = 0.3;
/** La mèche bouge avec la peau qu'elle longe si celle-ci tient aux mêmes os (part commune) : sinon elle s'étirerait. */
const SHARED_BONES = 0.55;

const _q = new THREE.Vector3();
const _m = new THREE.Vector3();

/** Cherche les mèches par leur racine : near(p, n) → la plus proche du point p, poussant du même côté de la peau que n. */
function rootFinder(roots) {
  const box = new THREE.Box3();
  for (const r of roots) box.expandByPoint(_q.fromArray(r.skin.position));
  const size = box.getSize(new THREE.Vector3()).divideScalar(SKIN_CELL).floor().addScalar(1);
  const cellOf = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= size.x || y >= size.y || z >= size.z ? -1 : x + size.x * (y + size.y * z));
  const first = new Int32Array(size.x * size.y * size.z).fill(-1);
  const next = new Int32Array(roots.length);
  const spot = (p) => _m.copy(p).sub(box.min).divideScalar(SKIN_CELL).floor();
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
 * La peau que longe chaque mèche (flow : part de sa longueur où elle la suit) : elle en prend la couleur, les os et le
 * relief. Sans cela, les rayures fines se cassent en tirets et la mèche s'enfonce dans la peau d'après (gorge levée,
 * creux du cou). Renvoie (i, v, dir) → la mèche plantée là où passe le point v de la mèche i, couchée dans le sens dir.
 */
export function skinAlong(roots, flow) {
  if (!(flow > 0)) return (i) => i;
  const near = rootFinder(roots);
  return (i, v, dir) => {
    if (v === 0) return i;
    const r = roots[i];
    _q.fromArray(r.skin.position).addScaledVector(dir, r.len * flow * v);
    const found = near(_q, r.skin.normal);
    return found < 0 ? i : found;
  };
}

/** Relève le point p s'il passe à moins de rise (m) au-dessus de la peau où pousse la mèche on ; up : l'élan gardé d'un rang à l'autre (sinon la mèche se casse). */
export function clearSkin(p, on, { rise, up }) {
  const [a, n] = [on.skin.position, on.skin.normal];
  p.add(up);
  const height = (p.x - a[0]) * n[0] + (p.y - a[1]) * n[1] + (p.z - a[2]) * n[2];
  if (height >= rise) return;
  _m.fromArray(n).multiplyScalar(rise - height);
  p.add(_m);
  up.add(_m);
}

/** Part des os que deux mèches ont en commun (0 à 1). */
const sharedBones = (a, b) => a.bones.reduce((t, bone, c) => t + (a.weights[c] ? Math.min(a.weights[c], b.weights[b.bones.indexOf(bone)] ?? 0) : 0), 0) / 255;

/** Ce qui porte un point de la mèche r au-dessus de la mèche on : la peau de celle-ci, si elle tient aux mêmes os. */
export const holderOf = (r, on) => (on === r || sharedBones(r, on) > SHARED_BONES ? on : r);
