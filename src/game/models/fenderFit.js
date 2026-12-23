// Le fender (étrivière large de la selle western) mis à la jambe du cavalier : en haut il reste posé contre le flanc,
// plus bas il s'en écarte peu à peu et finit juste au-dessus de l'étrier, où que soit le pied (gearModels.fitStirrup).

import { TILE } from './westernLeather.js';
import { fenderEndOf, fenderGeometry } from './westernSaddle.js';

const TRIES = 14; // (pour trouver la bonne longueur)
const LEAVES = 1.7; // (le cuir quitte le flanc doucement, surtout vers le bas)

/** La longueur dont le bas arrive à la hauteur y, le long du flanc. */
function lengthTo(F, side, flen, y) {
  let [lo, hi] = [0.3 * flen, 1.6 * flen];
  for (let i = 0; i < TRIES; i++) {
    const m = (lo + hi) / 2;
    if (fenderEndOf(F, side, m)[1] > y) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/**
 * Pour un côté de la selle ; lift : le haut de l'étrier au-dessus de son centre. Renvoie (at, light) → la géométrie du
 * fender quand l'étrier est en at (repère du corps). light : le pied a bougé un peu, le même cuir se plie.
 */
export function fenderFit(F, side, { flen, tool, lift }) {
  let cut = null; // { geo, flat (sommets contre le flanc), share (part du chemin vers l'étrier), end }
  const recut = (y) => {
    const len = lengthTo(F, side, flen, y);
    const geo = fenderGeometry(F, side, len, tool);
    const { position, uv } = geo.attributes;
    const share = Float32Array.from({ length: uv.count }, (_, i) => Math.max(0, 1 - (uv.getY(i) * TILE[tool]) / len) ** LEAVES);
    cut = { geo, flat: position.array.slice(), share, end: fenderEndOf(F, side, len) };
  };
  return (at, light = false) => {
    if (!light || !cut) recut(at.y + lift);
    const { geo, flat, share, end } = cut;
    const pos = geo.attributes.position;
    const [dx, dy, dz] = [at.x - end[0], at.y + lift - end[1], at.z - end[2]];
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, flat[i * 3] + dx * share[i], flat[i * 3 + 1] + dy * share[i], flat[i * 3 + 2] + dz * share[i]);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  };
}
