// Le tracé d'une balade, pur (tests/routeLine.test.js) : le chemin passe par chaque étape, fait le tour des murs et des
// arbres, et serpente un peu entre les deux.

import { wayRound } from './wayRound.js';

const STEP = 1; // (m entre deux points)
const MEANDER = { wide: 1.1, long: 23, short: 9 }; // (m : de combien il serpente, et ses deux longueurs d'onde)
const TIED = 7; // (m de part et d'autre d'une étape, où il se remet droit)
const CLEAR = { easy: 1.6, tight: 0.8 }; // (m libres de chaque côté : un cheval passe à l'aise, ou tout juste)
const ASIDE = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]; // (m : les écarts essayés)
const EARLY = 3; // (m : il s'écarte avant l'arbre, et revient après)
const SMOOTH = 6;

const gap = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

/** Des points tous les mètres le long de corners, le dernier compris ; tie : à quelle distance (m) du bout le plus proche. */
function walk(corners) {
  const total = corners.slice(1).reduce((sum, c, i) => sum + gap(corners[i], c), 0);
  const points = [];
  let done = 0;
  corners.slice(1).forEach((to, i) => {
    const from = corners[i];
    const length = gap(from, to);
    if (length < 1e-6) return;
    const [ux, uz] = [(to.x - from.x) / length, (to.z - from.z) / length];
    const count = Math.max(1, Math.round(length / STEP));
    for (let k = 0; k < count; k++) {
      const m = (k / count) * length;
      points.push({ x: from.x + ux * m, z: from.z + uz * m, nx: -uz, nz: ux, tie: Math.min(done + m, total - done - m) });
    }
    done += length;
  });
  const last = corners[corners.length - 1];
  return [...points, { x: last.x, z: last.z, nx: 0, nz: 0, tie: 0 }];
}

/** De combien le chemin s'écarte à s m du départ (il ne serpente pas près des étapes). */
function meander(s, tie) {
  const wave = Math.sin((s / MEANDER.long) * Math.PI * 2) * 0.65 + Math.sin((s / MEANDER.short) * Math.PI * 2 + 1.7) * 0.35;
  return wave * MEANDER.wide * Math.min(1, tie / TIED);
}

/** Le plus petit écart qui laisse passer un cheval, à l'aise si possible ; 0 si rien n'est libre. */
function sidestep(p, isFree) {
  const tried = (margin) => ASIDE.find((m) => isFree(p.x + p.nx * m, p.z + p.nz * m, margin));
  return tried(CLEAR.easy) ?? tried(CLEAR.tight) ?? 0;
}

const larger = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a);

/** Le même tracé, écarté de ce qui le gêne. */
function avoid(points, isFree) {
  const steps = points.map((p) => (p.tie ? sidestep(p, isFree) : 0));
  return points.map((p, k) => {
    const off = p.tie ? steps.slice(Math.max(0, k - EARLY), k + EARLY + 1).reduce(larger, 0) : 0;
    return { ...p, x: p.x + p.nx * off, z: p.z + p.nz * off };
  });
}

const average = (list, i, key) => (list[i - 1][key] + list[i][key] * 2 + list[i + 1][key]) / 4;

/** Adoucit la ligne, sans bouger ses deux bouts. */
function soften(points) {
  let line = points;
  for (let pass = 0; pass < SMOOTH; pass++) {
    line = line.map((p, i) => (!i || i === line.length - 1 ? p : { ...p, x: average(line, i, 'x'), z: average(line, i, 'z') }));
  }
  return line;
}

/** Une étape, de corners[0] au dernier coin : elle serpente ; plus droite là où elle frôlerait un mur. from : m déjà faits. */
function legOf(corners, from, isFree) {
  const plain = walk(corners);
  const winding = plain.map((p, k) => {
    const m = meander(from + k * STEP, p.tie);
    return { ...p, x: p.x + p.nx * m, z: p.z + p.nz * m };
  });
  const drawings = [() => avoid(winding, isFree), () => avoid(plain, isFree), () => plain];
  let best = { brushed: Infinity };
  for (const draw of drawings) {
    const line = soften(draw());
    const brushed = line.filter((p) => !isFree(p.x, p.z, CLEAR.tight)).length;
    if (brushed < best.brushed) best = { line, brushed };
    if (!brushed) break;
  }
  return best.line;
}

/**
 * La ligne qui passe par les étapes stops [{ x, z }] : { points [{ x, z, s (m depuis le départ), dir }], stops [s de
 * chaque étape] }. isFree(x, z, marge) : rien de construit ni de planté à marge m.
 */
export function routeLine(stops, isFree) {
  const line = [{ ...stops[0], isStop: true }];
  stops.slice(1).forEach((stop, i) => {
    const leg = legOf(wayRound(stops[i], stop, isFree), line.length * STEP, isFree).slice(1);
    line.push(...leg.map((p, k) => ({ ...p, isStop: k === leg.length - 1 })));
  });
  let s = 0;
  const points = line.map((p, i) => {
    if (i) s += gap(line[i - 1], p);
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    return { x: p.x, z: p.z, s, dir: Math.atan2(b.x - a.x, b.z - a.z), isStop: p.isStop };
  });
  return { points: points.map(({ isStop, ...p }) => p), stops: points.filter((p) => p.isStop).map((p) => p.s) };
}

/** Le point de la ligne le plus près de (x, z) : { i, away (m) }. */
export function nearestOn(points, x, z) {
  let best = { i: 0, away: Infinity };
  points.forEach((p, i) => {
    const away = Math.hypot(p.x - x, p.z - z);
    if (away < best.away) best = { i, away };
  });
  return best;
}
