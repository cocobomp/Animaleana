// Où poussent les touffes d'herbe du pré (grassField.js) : hautes et serrées dans les hautes herbes, rares et rases là où
// l'on broute (meadowPatches.js), et en bordure des chemins, où ni les pas ni les roues ne passent. Tirage à part : le
// reste du décor ne bouge pas.

import { mulberry32 } from '../../sim/rng.js';
import { meadowPlace } from '../meadowPatches.js';

const SEED = 4242;
const MAX_TRIES = 4; // (tirages par touffe voulue, au plus)
/** Part des touffes gardées dans l'herbe rase, et taille d'une touffe : à ras, en épis. */
const KEPT_SHORT = 0.12;
const SIZE = { short: 0.6, tall: 1.55 };
/** Bordure des chemins : part des touffes, distance (m) au milieu du chemin, taille en plus. */
const VERGE = { share: 0.16, near: 1.45, far: 2.9, size: 1.3 };

/** Un point au hasard à moins de VERGE.far m d'un des chemins, tirés selon leur longueur. */
function besidePath(paths, rng) {
  const lengths = paths.map((p) => Math.hypot(p.x1 - p.x0, p.z1 - p.z0));
  let left = rng() * lengths.reduce((a, b) => a + b, 0);
  const k = Math.max(0, lengths.findIndex((l) => (left -= l) <= 0));
  const p = paths[k];
  const t = rng();
  const off = (rng() * 2 - 1) * (VERGE.far + 1.7) / (lengths[k] || 1); // (le chemin serpente autour de son tracé)
  return [p.x0 + (p.x1 - p.x0) * t - (p.z1 - p.z0) * off, p.z0 + (p.z1 - p.z0) * t + (p.x1 - p.x0) * off];
}

/**
 * Au plus count touffes { x, y, z, s, r } sur un disque de radius m autour de la ferme, plus serrées près d'elle.
 * world : heightAt, groundParts, paths ; isFree(x, z) : de l'herbe peut y pousser.
 */
export function tuftSpots(world, { count, radius, isFree }) {
  const rng = mulberry32(SEED);
  const out = [];
  const paths = world.paths ?? [];
  const add = (x, z, size) => out.push({ x, y: world.heightAt(x, z), z, s: (0.75 + rng() * 0.55) * size, r: rng() * Math.PI * 2 });
  const verges = paths.length ? Math.round(count * VERGE.share) : 0;
  for (let i = 0; i < verges * MAX_TRIES && out.length < verges; i++) {
    const [x, z] = besidePath(paths, rng);
    const { lane } = world.groundParts(x, z);
    if (lane > VERGE.near && lane < VERGE.far && isFree(x, z)) add(x, z, VERGE.size);
  }
  for (let i = 0; i < count * MAX_TRIES && out.length < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = 2 + radius * Math.pow(rng(), 0.7);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const { height } = meadowPlace(x, z);
    if (rng() > KEPT_SHORT + (1 - KEPT_SHORT) * height || !isFree(x, z)) continue;
    add(x, z, SIZE.short + (SIZE.tall - SIZE.short) * height);
  }
  return out;
}
