// Où elle met pied à terre (logique pure, tests/dismountSpot.test.js) : à gauche du cheval, comme à la vraie écurie. Un mur,
// une clôture, de l'eau, une autre bête ou une voiture de ce côté : à droite ; sinon derrière lui, ou devant. Jamais de
// l'autre côté d'un obstacle : rien ne coupe le trajet entre la selle et l'endroit où elle arrive.
import { moveBody } from './bodyMove.js';
import { crossesRect } from './crossRect.js';
import { bodyGap } from './herdSpace.js';

/** (m) La place qu'il lui faut contre un mur, et à côté d'une autre bête. */
const ROOM = { wall: 0.35, beast: 0.25 };
/** (m) À un petit pas du flanc du cheval : sa demi-largeur (cheval de taille 1), puis l'écart. */
const FLANK = { half: 0.42, gap: 0.6 };
/** (m) Un peu devant ou derrière l'étrier ; derrière la croupe ; devant la tête (cheval de taille 1, puis l'écart). */
const ALONG = 0.7;
const ENDS = { behind: 1.15, ahead: 1.9, gap: 0.6 };

const LEFT = 1;
const RIGHT = -1;

/** Les places à essayer, de la meilleure à la dernière : side (1 : à sa gauche, -1 : à sa droite, 0 : au bout), out et along (m). */
function placesFor(scale) {
  const out = FLANK.half * scale + FLANK.gap;
  const beside = [LEFT, RIGHT].flatMap((side) => [0, ALONG, -ALONG].map((along) => ({ side, out, along })));
  const atEnds = [-(ENDS.behind * scale + ENDS.gap), ENDS.ahead * scale + ENDS.gap].map((along) => ({ side: 0, out: 0, along }));
  return [...beside, ...atEnds];
}

/** Rien à cette place, et rien en travers du chemin depuis la selle. */
function isClear(saddle, spot, { colliders, isWater, beasts }) {
  if (isWater(spot.x, spot.z)) return false;
  const isOnPath = (c) => crossesRect(saddle, spot, c) && !crossesRect(saddle, saddle, c); // (en selle au-dessus d'un petit obstacle)
  if (colliders.some((c) => crossesRect(spot, spot, c, ROOM.wall) || isOnPath(c))) return false;
  const body = { x: spot.x, z: spot.z, heading: 0, half: 0, r: ROOM.beast };
  return beasts.every((b) => bodyGap(body, b).gap >= 0);
}

/**
 * horse : { x, z, heading, scale } ; around : { colliders, isWater(x, z), beasts (les autres, src/sim/herdSpace.js) }.
 * Renvoie { x, z, side } : side 1 à sa gauche, -1 à sa droite, 0 ailleurs.
 */
export function dismountSpot(horse, around) {
  const [sin, cos] = [Math.sin(horse.heading), Math.cos(horse.heading)];
  const at = ({ side, out, along }) => ({ x: horse.x + cos * side * out + sin * along, z: horse.z - sin * side * out + cos * along, side });
  const spots = placesFor(horse.scale).map(at);
  const best = spots.find((spot) => isClear(horse, spot, around));
  if (best) return best;
  // (bloquée de partout : au plus près de sa place habituelle, sans rien traverser)
  const last = { x: spots[0].x, z: spots[0].z };
  moveBody(last, ROOM.wall, { colliders: around.colliders, from: horse });
  return around.isWater(last.x, last.z) ? { x: horse.x, z: horse.z, side: 0 } : { ...last, side: 0 };
}
