// Le chien de la ferme rassemble les chevaux et les ramène vers l'écurie (ou les emmène au pré) : un berger simple.
// Il contourne le groupe par le côté le plus court, se place derrière lui (à l'opposé de la porte) en balayant
// de gauche à droite, et le pousse vers la porte. Logique pure sur des points { x, z }.

export const ROUNDUP = {
  behind: 3.5, // (m) derrière le bord du groupe
  sweep: 1.3, // (rad/s) balayage de gauche à droite
  sweepMax: 5, // (m) amplitude du balayage, au plus
  minSpread: 1.5, // (m) rayon du groupe, au moins
  arrive: 3, // (m) un cheval est arrivé à moins de ça de la porte (ou du centre du pré)
  circle: 0.6, // part du rayon de contournement en plus du rayon du groupe
  maxTime: 120, // (s) au-delà, ceux qui restent y vont seuls
};

/** Centre et rayon d'un groupe de points. */
export function groupOf(points) {
  const n = points.length || 1;
  const c = points.reduce((s, p) => ({ x: s.x + p.x / n, z: s.z + p.z / n }), { x: 0, z: 0 });
  const spread = Math.max(ROUNDUP.minSpread, ...points.map((p) => Math.hypot(p.x - c.x, p.z - c.z)));
  return { center: c, spread };
}

/** Le point derrière le groupe (à l'opposé du but), avec le balayage à l'instant time. */
export function behindSpot(group, goal, time, phase = 0) {
  let bx = group.center.x - goal.x;
  let bz = group.center.z - goal.z;
  const len = Math.hypot(bx, bz) || 1;
  bx /= len;
  bz /= len;
  const sweep = Math.sin(time * ROUNDUP.sweep + phase) * Math.min(ROUNDUP.sweepMax, group.spread + 1);
  const back = group.spread + ROUNDUP.behind;
  return { x: group.center.x + bx * back - bz * sweep, z: group.center.z + bz * back + bx * sweep };
}

/**
 * Où va le chien maintenant (dog : sa place) : s'il est du côté du but, il contourne le groupe (par le côté le plus
 * court, à distance pour ne pas le disperser) ; sinon, il va derrière lui.
 */
export function dogSpot(dog, group, goal, time, phase = 0) {
  const spot = behindSpot(group, goal, time, phase);
  const toGoal = { x: goal.x - group.center.x, z: goal.z - group.center.z };
  const toDog = { x: dog.x - group.center.x, z: dog.z - group.center.z };
  const ahead = toGoal.x * toDog.x + toGoal.z * toDog.z > 0; // le chien est entre le groupe et le but
  if (!ahead) return spot;
  const r = group.spread * (1 + ROUNDUP.circle) + ROUNDUP.behind;
  const cross = toGoal.x * toDog.z - toGoal.z * toDog.x;
  const side = cross >= 0 ? 1 : -1; // on tourne du côté où il est déjà
  const dl = Math.hypot(toDog.x, toDog.z) || 1;
  // un quart de tour autour du centre, à la distance r
  const ux = toDog.x / dl;
  const uz = toDog.z / dl;
  return { x: group.center.x + (ux * Math.cos(side) - uz * Math.sin(side)) * r, z: group.center.z + (ux * Math.sin(side) + uz * Math.cos(side)) * r };
}

/** Ce cheval est-il arrivé ? */
export const arrivedAt = (p, goal, r = ROUNDUP.arrive) => Math.hypot(p.x - goal.x, p.z - goal.z) < r;

/** Tous arrivés ? */
export const allArrived = (points, goal, r = ROUNDUP.arrive) => points.every((p) => arrivedAt(p, goal, r));

/** Qui peut rassembler les chevaux : un chien de berger d'abord, sinon un chien adulte de la ferme, libre. */
export function pickHerdDog(dogs) {
  const free = dogs.filter((d) => d.species === 'dog' && !d.following && !d.housed && !d.sick && !d.lame && d.adult !== false);
  return free.find((d) => d.role === 'herder') ?? free.sort((a, b) => (b.skills?.herding ?? 0) - (a.skills?.herding ?? 0))[0] ?? null;
}
