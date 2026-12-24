// La place du contact d'un corps (castShade.js) : jusqu'où, autour de ses pieds et de son ventre, il cache une part visible
// du ciel. Au-delà, rien n'est dessiné : un corps ne coûte que ses abords.

import { PART_SIZE } from './castParts.js';

// Part du ciel cachée en dessous de laquelle on ne voit plus rien.
const LEAST = 0.06;
// Vue du sol à x mètres, une boule de rayon r à la hauteur y cache à peu près reach * y / (x² + y²)^1,5 du ciel
// (reach : r fois sa longueur). Elle en cache le plus, au plus loin, à la hauteur BEST * √(reach / LEAST).
const BEST = 0.439;

/** Rayon (m) du sol assombri par une capsule : son rayon r, sa demi-longueur, sa hauteur (de low à high). */
function reachOf(r, half, low, high) {
  const strength = (r * (r + half)) / LEAST;
  const y = Math.min(high, Math.max(low, BEST * Math.sqrt(strength)));
  return Math.sqrt(Math.max(0, (strength * y) ** (2 / 3) - y * y));
}

/** Le rectangle du sol assombri autour de count capsules : à travers (left, right) et le long de l'ombre (from, to), en m. */
export function contactArea(parts, count, { across, down }) {
  const area = { left: Infinity, right: -Infinity, from: Infinity, to: -Infinity };
  for (let i = 0; i < count; i++) {
    const [ax, ay, az, bx, by, bz, ra, rb] = parts.subarray(i * PART_SIZE, (i + 1) * PART_SIZE);
    const half = Math.hypot(bx - ax, by - ay, bz - az) / 2;
    const reach = reachOf((ra + rb) / 2, half, Math.min(ay, by), Math.max(ay, by));
    if (reach === 0) continue;
    for (const [x, z] of [[ax, az], [bx, bz]]) {
      const side = x * across.x + z * across.z;
      const far = x * down.x + z * down.z;
      area.left = Math.min(area.left, side - reach);
      area.right = Math.max(area.right, side + reach);
      area.from = Math.min(area.from, far - reach);
      area.to = Math.max(area.to, far + reach);
    }
  }
  return area;
}
