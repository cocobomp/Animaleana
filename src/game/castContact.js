// La place du contact d'un corps (castShade.js) : jusqu'où, autour de ses pieds et de son ventre, il cache une part visible
// du ciel. Au-delà, rien n'est dessiné : un corps ne coûte que ses abords.

import { PART_SIZE } from './castParts.js';

// Part du ciel cachée en dessous de laquelle on ne voit plus rien.
const LEAST = 0.08;
// Vue du sol à x mètres, une boule de rayon r à la hauteur y cache à peu près reach * y / (x² + y²)^1,5 du ciel
// (reach : r fois sa longueur). Elle en cache le plus, au plus loin, à la hauteur BEST * √(reach / LEAST).
const BEST = 0.439;

/** Rayon (m) du sol assombri par une capsule : son rayon r, sa demi-longueur, sa hauteur (de low à high). */
function reachOf(r, half, low, high) {
  const strength = (r * (r + half)) / LEAST;
  const y = Math.min(high, Math.max(low, BEST * Math.sqrt(strength)));
  return Math.sqrt(Math.max(0, Math.cbrt(strength * y) ** 2 - y * y));
}

/** Le rectangle du sol assombri autour de count capsules : à travers (left, right) et le long de l'ombre (from, to), en m. */
export function contactArea(parts, count, { across, down }) {
  const area = { left: Infinity, right: -Infinity, from: Infinity, to: -Infinity };
  // (à chaque image, pour chaque corps : aucun tableau de passage)
  for (let a = 0; a < count * PART_SIZE; a += PART_SIZE) {
    const b = a + 3;
    const low = Math.min(parts[a + 1], parts[b + 1]);
    const high = Math.max(parts[a + 1], parts[b + 1]);
    const half = Math.sqrt((parts[b] - parts[a]) ** 2 + (high - low) ** 2 + (parts[b + 2] - parts[a + 2]) ** 2) / 2;
    const reach = reachOf((parts[a + 6] + parts[a + 7]) / 2, half, low, high);
    if (reach === 0) continue;
    for (let end = a; end <= b; end += 3) {
      const side = parts[end] * across.x + parts[end + 2] * across.z;
      const far = parts[end] * down.x + parts[end + 2] * down.z;
      area.left = Math.min(area.left, side - reach);
      area.right = Math.max(area.right, side + reach);
      area.from = Math.min(area.from, far - reach);
      area.to = Math.max(area.to, far + reach);
    }
  }
  return area;
}
