// Les murets et les clôtures des champs laissent passer les balades : là où une étape les franchit, une ouverture, comme
// aux vrais champs. Le chemin de la balade la prend (src/game/trail/). Fonctions pures (tests/fieldGates.test.js).

import { TRAIL } from '../../../sim/activities.js';
import { BIOME_ROUTES, DURATIONS, ridePlan, SPECIAL_ROUTES, STABLE_DOOR } from '../../../sim/trailGuide.js';

/** Une ouverture : sa demi-largeur, et l'écart sous lequel deux passages n'en font qu'une (m). */
export const GATE = { half: 2.2, apart: 9 };
const SHORTEST = 1; // (m : un bout de mur plus court ne se construit pas)

const legsOf = (stops) => stops.slice(1).map((b, i) => [stops[i], b]);

/** Par où passe chaque balade du lieu place (src/sim/places.js), du départ à l'arrivée : [[{ x, z }]]. */
export function rideStops({ id, biome }) {
  const routes = [...(BIOME_ROUTES[biome] ?? []), SPECIAL_ROUTES[id]].filter(Boolean);
  const guided = routes.flatMap((route) => Object.keys(DURATIONS).map((duration) => [STABLE_DOOR, ...ridePlan({ route, duration, place: id }).points]));
  return [[TRAIL.start, ...TRAIL.checkpoints], ...guided];
}

/** Leurs étapes, tout droit : [[a, b]]. */
export const rideLegs = (place) => rideStops(place).flatMap(legsOf);

/** Les côtés d'une ligne points [[x, z]] : { a, b, from (m depuis son début), length }. */
function sidesOf(points) {
  let from = 0;
  return points.slice(1).map((b, i) => {
    const a = points[i];
    const side = { a, b, from, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
    from += side.length;
    return side;
  });
}

/** Où les étapes legs franchissent un côté : m depuis le début de la ligne. */
function crossings({ a: [ax, az], b: [bx, bz], from, length }, legs) {
  const [ux, uz] = [(bx - ax) / length, (bz - az) / length];
  const along = (p) => (p.x - ax) * ux + (p.z - az) * uz;
  const beside = (p) => (p.z - az) * ux - (p.x - ax) * uz;
  return legs.flatMap(([p, q]) => {
    const [before, after] = [beside(p), beside(q)];
    if (before * after > 0 || before === after) return [];
    const s = along(p) + ((along(q) - along(p)) * before) / (before - after);
    return s >= 0 && s <= length ? [from + s] : [];
  });
}

/** Le milieu des ouvertures : un pour chaque groupe de passages, jamais tout au bout de la ligne. */
function middles(spots, total) {
  const groups = [];
  for (const s of [...spots].sort((p, q) => p - q)) {
    const last = groups.at(-1);
    if (last && s - last[0] <= GATE.apart) last[1] = s;
    else groups.push([s, s]);
  }
  return groups.map(([from, to]) => Math.min(Math.max((from + to) / 2, GATE.half), total - GATE.half));
}

/**
 * La ligne points [[x, z]] ouverte là où passent les étapes legs : { runs (ses morceaux [[x, z]]), gates [{ x, z }] (le
 * milieu des ouvertures), ends [{ x, z, turn, side }] (leurs bords ; turn : le lacet de la ligne ; side : -1 si le mur est
 * avant, 1 s'il est après) }.
 */
export function openLine(points, legs) {
  const sides = sidesOf(points);
  const total = sides.at(-1).from + sides.at(-1).length;
  const at = (s) => {
    const { a, b, from, length } = sides.filter((side) => side.from <= s).at(-1) ?? sides[0];
    const t = (s - from) / length;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, turn: -Math.atan2(b[1] - a[1], b[0] - a[0]) };
  };
  const spots = middles(sides.flatMap((side) => crossings(side, legs)), total);
  const cuts = spots.flatMap((s) => [s - GATE.half, s + GATE.half]);
  const edges = [0, ...cuts, total];
  const runs = [];
  for (let i = 0; i < edges.length; i += 2) {
    const [from, to] = [edges[i], edges[i + 1]];
    if (to - from < SHORTEST) continue;
    const [first, last] = [at(from), at(to)].map(({ x, z }) => [x, z]);
    runs.push([first, ...sides.filter((side) => side.from > from && side.from < to).map(({ a }) => a), last]);
  }
  const borders = cuts.map((s, i) => ({ s, side: i % 2 ? 1 : -1 })).filter(({ s }) => s > SHORTEST && s < total - SHORTEST);
  const gates = spots.map((s) => ({ x: at(s).x, z: at(s).z }));
  return { runs, gates, ends: borders.map(({ s, side }) => ({ ...at(s), side })) };
}
