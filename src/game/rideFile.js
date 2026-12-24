// 🐴 Au départ d'une balade guidée, les cavaliers se rangent derrière toi, chacun à une place libre : ni dans l'abreuvoir,
// ni dans la clôture, ni l'un dans l'autre. La file reste droite quand rien ne gêne, sinon elle tourne un peu.

const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]; // (rad)
const BODY = 1.1; // (m) : un cheval, de part et d'autre de son milieu
const APART = 2.4; // (m) : d'un cheval à un autre de la file

function isClear(world, { x, z }, placed) {
  const pushed = { x, z };
  world.resolveCollisions(pushed, BODY);
  return pushed.x === x && pushed.z === z && placed.every((p) => Math.hypot(p.x - x, p.z - z) >= APART);
}

/** Les places de la file : from, où tu es ; heading, où tu vas (rad) ; gaps, l'écart de chacun avec celui d'avant (m). */
export function rideFile(world, from, heading, gaps) {
  const placed = [];
  let ahead = from;
  let back = heading + Math.PI;
  for (const gap of gaps) {
    const spots = TURNS.map((turn) => ({ turn, x: ahead.x + Math.sin(back + turn) * gap, z: ahead.z + Math.cos(back + turn) * gap }));
    const { x, z, turn } = spots.find((spot) => isClear(world, spot, placed)) ?? spots[0];
    back += turn;
    ahead = { x, z, heading: back - Math.PI };
    placed.push(ahead);
  }
  return placed;
}
