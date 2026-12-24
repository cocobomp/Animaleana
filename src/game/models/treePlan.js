// Où poussent les arbres et les herbes d'un lieu : des bosquets autour de la cour, assez près pour qu'on reconnaisse le
// pays du premier coup d'œil (les arbres isolés, plus loin : World.build) ; l'herbe haute au pied des clôtures et des
// arbres, où rien ne la fauche ni ne la piétine ; les fleurs des champs, par plaques.

import { mulberry32 } from '../../sim/rng.js';

// Distance (m) des bosquets au centre de la cour, arbres par bosquet, écart (m) entre deux fûts, rayon (m) du bosquet.
const RING = [30, 74];
const CLUMP = [2, 6];
const APART = 4.4;
const SPREAD = 8;
const SIZES = [0.85, 1.45];
// D'un bosquet au suivant : l'angle d'or, à peu près (ils font le tour de la cour sans s'aligner).
const TURN = 2.4;
// Herbe haute : écart (m) entre deux touffes le long d'une clôture, part gardée ; touffes au pied d'un arbre, et leur
// distance (m) au fût.
const FENCE_STEP = 0.55;
const FENCE_KEEP = 0.62;
const AT_TREE = 5;
const TREE_FOOT = [0.35, 0.85];
// Fleurs : touffes par plaque, et rayon (m) d'une plaque.
const DRIFT = [6, 14];
const DRIFT_RADIUS = 1.9;
// À l'arrivée d'un voyage : rien ne pousse jusqu'à BEHIND m derrière elle, à moins de ASIDE m (× la taille) de la vue, et de
// FAN m de plus par mètre de recul (avec un cheval qui la suit, la caméra se met de côté).
const BEHIND = 10;
const ASIDE = 2.6;
const FAN = 0.4;

// Les arbres de la première image : la joueuse arrive dans la cour face au +z, et un téléphone debout ne montre que 13° de
// part et d'autre. [x, z, taille], hors de la carrière, du paddock et de la vallée.
const FIRST_SIGHT = [[-6.6, 46, 1.35], [11, 76, 1.35], [-12.5, 41.5, 1.1], [-10, 74, 1.25], [15.8, 63.5, 1.2]];

/** Ceux-là : les essences du pays l'une après l'autre (species, la plus typique d'abord). Voir clumps pour le reste. */
export function firstSight({ species, isFree, heightAt }) {
  return FIRST_SIGHT.filter(([x, z]) => isFree(x, z))
    .map(([x, z, s], i) => ({ x, y: heightAt(x, z), z, s, r: 0.6 + i * 1.7, species: species[i % species.length] }));
}

/** Les arbres et buissons qui laissent la vue libre à l'arrivée ({ x, z, turn }, ou rien) : la caméra est derrière elle. */
export function openArrival(spots, arrival) {
  if (!arrival) return spots;
  const [ahead, side] = [Math.sin(arrival.turn), Math.cos(arrival.turn)];
  return spots.filter(({ x, z, s }) => {
    const [dx, dz] = [x - arrival.x, z - arrival.z];
    const behind = Math.max(0, Math.min(BEHIND, -(dx * ahead + dz * side)));
    return Math.hypot(dx + ahead * behind, dz + side * behind) > ASIDE * s + FAN * behind;
  });
}

/** Des arbres en bosquets : count, seed (le hasard du lieu), isFree(x, z) (place libre ?), planted (arbres déjà là). */
export function clumps({ count, seed, isFree, heightAt, planted = [] }) {
  const rng = mulberry32(seed);
  const out = [];
  let around = rng() * Math.PI * 2;
  for (let guard = 0; out.length < count && guard < count * 10; guard++) {
    around += TURN * (0.85 + rng() * 0.3);
    const far = RING[0] + rng() ** 1.3 * (RING[1] - RING[0]);
    const size = CLUMP[0] + Math.floor(rng() * (CLUMP[1] - CLUMP[0] + 1));
    for (let k = 0; k < size && out.length < count; k++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * SPREAD;
      const x = Math.cos(around) * far + Math.cos(a) * d;
      const z = Math.sin(around) * far + Math.sin(a) * d;
      const s = SIZES[0] + rng() * (SIZES[1] - SIZES[0]);
      const r = rng() * Math.PI * 2;
      if (!isFree(x, z) || [...planted, ...out].some((o) => Math.hypot(o.x - x, o.z - z) < APART)) continue;
      out.push({ x, y: heightAt(x, z), z, s, r });
    }
  }
  return out;
}

/**
 * L'herbe haute : au pied des clôtures (fences : rectangles minces { x, z, hw, hd }) et des arbres (trees) à moins de
 * reach m de la cour. grows(x, z) : y a-t-il de l'herbe ?
 */
export function footSpots({ fences, trees, seed, reach, grows, heightAt }) {
  const rng = mulberry32(seed);
  const out = [];
  const add = (x, z, s) => {
    if (grows(x, z)) out.push({ x, y: heightAt(x, z), z, s, r: rng() * Math.PI * 2 });
  };
  for (const f of fences) {
    const isWide = f.hw > f.hd;
    const half = Math.max(f.hw, f.hd);
    for (let d = -half; d < half; d += FENCE_STEP) {
      if (rng() > FENCE_KEEP) continue;
      const [along, off] = [d + rng() * 0.4, (rng() - 0.5) * 0.36];
      add(f.x + (isWide ? along : off), f.z + (isWide ? off : along), 0.5 + rng() * 0.6);
    }
  }
  for (const t of trees) {
    if (Math.hypot(t.x, t.z) > reach) continue;
    for (let k = 0; k < AT_TREE; k++) {
      const a = rng() * Math.PI * 2;
      const d = (TREE_FOOT[0] + rng() * (TREE_FOOT[1] - TREE_FOOT[0])) * t.s;
      add(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 0.55 + rng() * 0.5);
    }
  }
  return out;
}

/** Des fleurs par plaques : count touffes, entre near et far m de la cour ; grows(x, z) : y a-t-il de l'herbe ? */
export function drifts({ count, seed, near, far, grows, heightAt }) {
  const rng = mulberry32(seed);
  const out = [];
  for (let guard = 0; out.length < count && guard < count * 4; guard++) {
    const a = rng() * Math.PI * 2;
    const r = near + rng() * (far - near);
    const kind = rng() * Math.PI * 2; // (une plaque, une espèce : elle se choisit d'après r, le tour de la touffe)
    const size = DRIFT[0] + Math.floor(rng() * (DRIFT[1] - DRIFT[0]));
    for (let k = 0; k < size && out.length < count; k++) {
      const b = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * DRIFT_RADIUS;
      const x = Math.cos(a) * r + Math.cos(b) * d;
      const z = Math.sin(a) * r + Math.sin(b) * d;
      if (grows(x, z)) out.push({ x, y: heightAt(x, z), z, s: 0.75 + rng() * 0.5, r: kind, turn: rng() * Math.PI * 2 });
    }
  }
  return out;
}
