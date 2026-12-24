// 🚗 Où la voiture se gare dans la cour : une place libre près de la maison, que l'on voit de la cour, jamais dans un
// chemin, devant une porte, dans un enclos ou sur une construction de la joueuse, avec la place de prendre son élan
// derrière le hayon.

import { footprintOf, structuresAt } from '../../sim/construction.js';
import { ENCLOSURES } from '../nav.js';
import { CAR_SIZE } from './bakedCar.js';
import { wallsBetween } from './clearView.js';

/** La place préférée : devant, à droite de la maison, le hayon vers la cour. */
const BEST = { x: 11.6, z: -10.8, heading: Math.PI };
/** Là où elle est quand elle la cherche des yeux : au milieu de la cour, devant la maison (m). */
const EYES = { x: 0, y: 1.5, z: -5 };
const SEEN = { y: 1.1, ends: [-1.9, 1.9] }; // (m) : l'avant et l'arrière de la voiture
const HIDDEN_COST = 14; // (m) : cachée par un mur, on ne la trouverait pas
const SEARCH = { step: 1, rings: 34, turns: 28 };
const HALF = { l: CAR_SIZE.length / 2, w: CAR_SIZE.width / 2 };
const GAP = 0.75; // (m) : autour de la voiture, on passe à pied
const DOOR_GAP = 2.4; // (m) : devant une porte
const PATH_HALF = 1.5; // (m) : demi-largeur d'un chemin
const HEART = 9; // (m) : le milieu de la cour reste libre
const RUN_UP = { len: 5.5, half: 0.9 }; // (m) : l'élan des chiens, derrière le hayon
const FLAT = 0.35; // (m) : pente tolérée sous la voiture
const TURN_COST = 3; // (m) : on préfère le hayon vers la cour
// (le chemin des visiteurs : src/game/Clients.js)
const VISITORS = [{ x0: 28, z0: 1.2, x1: 13, z1: 1.2 }, { x0: 13, z0: 1.2, x1: 5, z1: -2.5 }];
const HEADINGS = [Math.PI, 0, Math.PI / 2, -Math.PI / 2];

const overlap = (a, b, m) => Math.abs(a.x - b.x) < a.hw + b.hw + m && Math.abs(a.z - b.z) < a.hd + b.hd + m;

function toSegment(x, z, s) {
  const vx = s.x1 - s.x0;
  const vz = s.z1 - s.z0;
  const t = Math.min(1, Math.max(0, ((x - s.x0) * vx + (z - s.z0) * vz) / (vx * vx + vz * vz || 1)));
  return Math.hypot(x - s.x0 - vx * t, z - s.z0 - vz * t);
}

const isAcross = (heading) => Math.abs(Math.sin(heading)) > 0.5;

/** L'emprise au sol de la voiture garée là. */
export function carRect({ x, z, heading }) {
  const across = isAcross(heading);
  return { x, z, hw: across ? HALF.l : HALF.w, hd: across ? HALF.w : HALF.l };
}

/** La bande derrière le hayon (l'avant est vers heading). */
function runUpRect({ x, z, heading }) {
  const back = HALF.l + RUN_UP.len / 2;
  const across = isAcross(heading);
  return {
    x: x - Math.sin(heading) * back, z: z - Math.cos(heading) * back,
    hw: across ? RUN_UP.len / 2 : RUN_UP.half, hd: across ? RUN_UP.half : RUN_UP.len / 2,
  };
}

/** Ce qui occupe la cour : { solid, doors, paths, heightAt, isWater } (rectangles, points, segments). */
export function yardOf(world, profile) {
  const pens = ENCLOSURES.filter((e) => !e.absent).map(({ x, z, hw, hd }) => ({ x, z, hw, hd }));
  const built = structuresAt(profile, profile.home).map(footprintOf);
  return {
    solid: [...world.colliders.filter((c) => !c.vehicle && c.hw), ...pens, ...built],
    doors: world.interactables.filter((i) => i.id !== 'car' && i.kind !== 'spot'),
    paths: [...(world.paths ?? []), ...VISITORS],
    heightAt: (x, z) => world.heightAt(x, z),
    isWater: (x, z) => world.isWater(x, z),
    isHidden: (x, z) => !!wallsBetween(world, EYES, { x, y: SEEN.y, z }),
  };
}

/** Un mur la cache-t-il, vue du milieu de la cour ? */
function isOutOfSight({ x, z, heading }, yard) {
  return SEEN.ends.some((k) => yard.isHidden(x + Math.sin(heading) * k, z + Math.cos(heading) * k));
}

/** La voiture tient-elle ici sans gêner ? */
export function isFreeSpot(spot, yard) {
  const rect = carRect(spot);
  if (Math.hypot(spot.x, spot.z) < HEART) return false;
  const run = runUpRect(spot);
  if (yard.solid.some((c) => overlap(rect, c, GAP) || overlap(run, c, 0))) return false;
  if (yard.doors.some((d) => overlap(rect, { x: d.x, z: d.z, hw: 0, hd: 0 }, DOOR_GAP))) return false;
  const ends = [-1, 0, 1].map((k) => ({ x: spot.x + Math.sin(spot.heading) * k * HALF.l, z: spot.z + Math.cos(spot.heading) * k * HALF.l }));
  if (ends.some((p) => yard.paths.some((s) => toSegment(p.x, p.z, s) < PATH_HALF + HALF.w))) return false;
  const heights = [...ends, { x: rect.x - rect.hw, z: rect.z - rect.hd }, { x: rect.x + rect.hw, z: rect.z + rect.hd }].map((p) => yard.heightAt(p.x, p.z));
  if (Math.max(...heights) - Math.min(...heights) > FLAT) return false;
  return !ends.some((p) => yard.isWater(p.x, p.z));
}

/** La meilleure place libre, ou null. */
export function findCarSpot(yard) {
  let best = null;
  let bestCost = Infinity;
  for (let ring = 0; ring <= SEARCH.rings; ring++) {
    const r = ring * SEARCH.step;
    if (r >= bestCost) break;
    for (let i = 0; i < (ring ? SEARCH.turns : 1); i++) {
      const a = (i / SEARCH.turns) * Math.PI * 2;
      for (const heading of HEADINGS) {
        const near = r + (heading === BEST.heading ? 0 : TURN_COST);
        const spot = { x: BEST.x + Math.cos(a) * r, z: BEST.z + Math.sin(a) * r, heading };
        if (near >= bestCost || !isFreeSpot(spot, yard)) continue;
        const cost = near + (isOutOfSight(spot, yard) ? HIDDEN_COST : 0);
        if (cost < bestCost) [best, bestCost] = [spot, cost];
      }
    }
  }
  return best;
}
