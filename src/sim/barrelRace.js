// 🛢️ Les tonneaux (barrel racing) : le trèfle à trois tonneaux, départ lancé. Le chrono part en passant la ligne ; on fait
// le tour de chaque tonneau (à droite ou à gauche d'abord, puis l'autre, puis celui du fond), et on rentre au grand
// galop. Un tonneau renversé : 5 s de plus. Logique pure (tests/western.test.js) ; le jeu : src/game/western/BarrelSession.js.
// Repère : la carrière, centre en 0, entrée vers +x.

import { MEDALS, medalFor } from './crossCourse.js';
import { wrapAngle } from './western.js';

export const BARRELS = {
  line: 10.5, // (x de la ligne de départ et d'arrivée)
  start: 17.6, // (x du départ : quelques foulées pour se lancer)
  spots: { right: { x: 2.5, z: -7 }, left: { x: 2.5, z: 7 }, top: { x: -12.5, z: 0 } },
  radius: 0.29,
  height: 0.88,
  reach: 7.5, // (m : on compte le tour quand on est près du tonneau)
  turned: 4.4, // (rad : le tour est fait)
  penalty: 5, // (s par tonneau renversé)
  maxTime: 120,
};
export const BARREL_IDS = Object.keys(BARRELS.spots);

const DEG = Math.PI / 180;
const ARC_STEPS = 24;
/** Un tour de tonneau (angles en degrés, à r mètres) : [{ x, z }]. */
const arc = (id, from, to, r) => Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
  const a = (from + ((to - from) * i) / ARC_STEPS) * DEG;
  return { x: BARRELS.spots[id].x + Math.cos(a) * r, z: BARRELS.spots[id].z + Math.sin(a) * r };
});

/** Le tracé du trèfle, à droite d'abord, à r mètres des tonneaux : [{ x, z }] de l'entrée à l'entrée. */
export const cloverTrack = (r = 1.7) => [
  { x: BARRELS.start, z: 0 },
  ...arc('right', 80, 355, r),
  ...arc('left', 200, -95, r),
  ...arc('top', -65, -290, r),
  { x: BARRELS.start, z: 0 },
];

export const newBarrelRun = () => ({ phase: 'ready', t: 0, order: ['right', 'left', 'top'], step: 0, wind: {}, splits: [], fallen: [] });

/** Le tonneau à tourner maintenant, ou null (on rentre). */
export const nextBarrel = (run) => run.order[run.step] ?? null;
export const runTime = (run) => run.t + run.fallen.length * BARRELS.penalty;

const angleFrom = (id, p) => Math.atan2(p.z - BARRELS.spots[id].z, p.x - BARRELS.spots[id].x);
const distanceTo = (id, p) => Math.hypot(p.z - BARRELS.spots[id].z, p.x - BARRELS.spots[id].x);

/** Le premier tonneau est au choix (droite ou gauche) : on ne suit les deux que tant qu'aucun n'est tourné. */
const candidates = (run) => (run.step === 0 ? ['right', 'left'] : [run.order[run.step]].filter(Boolean));

function trackTurns(run, from, to) {
  for (const id of candidates(run)) {
    if (distanceTo(id, to) > BARRELS.reach) continue;
    run.wind[id] = (run.wind[id] ?? 0) + wrapAngle(angleFrom(id, to) - angleFrom(id, from));
    if (Math.abs(run.wind[id]) < BARRELS.turned) continue;
    if (run.step === 0 && id === 'left') run.order = ['left', 'right', 'top'];
    run.step += 1;
    run.splits.push(runTime(run));
    return { what: 'turned', id, step: run.step };
  }
  return null;
}

/** Part du pas de temps restante une fois la ligne passée (le chrono est juste au centième). */
const afterLine = (from, to) => Math.abs(to.x - BARRELS.line) / Math.max(1e-6, Math.abs(to.x - from.x));

/**
 * Un pas : le cheval va de from à to ({ x, z }) en dt secondes. Modifie run et renvoie ce qui arrive : null ou { what :
 * 'start' | 'turned' (id, step) | 'done' (time) | 'early' (ligne passée trop tôt) | 'timeout' }.
 */
export function barrelTick(run, from, to, dt) {
  const inward = from.x > BARRELS.line && to.x <= BARRELS.line;
  const outward = from.x < BARRELS.line && to.x >= BARRELS.line;
  if (run.phase === 'ready') {
    if (!inward) return null;
    run.phase = 'run';
    run.t = dt * afterLine(from, to);
    return { what: 'start' };
  }
  if (run.phase !== 'run') return null;
  if (outward && run.step >= run.order.length) {
    run.t += dt * (1 - afterLine(from, to));
    run.phase = 'done';
    return { what: 'done', time: runTime(run) };
  }
  run.t += dt;
  if (run.t > BARRELS.maxTime) {
    run.phase = 'done';
    return { what: 'timeout' };
  }
  if (outward) return { what: 'early' };
  return trackTurns(run, from, to);
}

/** Un tonneau renversé (une seule fois chacun). Renvoie vrai s'il vient de tomber. */
export function knock(run, id) {
  if (run.fallen.includes(id)) return false;
  run.fallen.push(id);
  return true;
}

// Le corps du cheval, vu de dessus : un trait de la croupe au poitrail, et sa demi-largeur (pour un cheval de taille 1).
const BODY = { back: -0.85, front: 1.0, half: 0.3 };
const BRUSH = 0.1; // (m : effleuré, il se balance sans tomber)

/**
 * Le cheval ({ x, z, heading, scale }) et un tonneau posé en b ({ x, z }) : null (loin), 'brush' (il se balance) ou
 * 'fall' ; away : direction (rad) dans laquelle il part, à l'opposé du cheval.
 */
export function barrelTouch(b, horse) {
  const s = horse.scale ?? 1;
  const [sx, sz] = [Math.sin(horse.heading), Math.cos(horse.heading)];
  const along = Math.max(BODY.back * s, Math.min(BODY.front * s, (b.x - horse.x) * sx + (b.z - horse.z) * sz));
  const dx = b.x - (horse.x + sx * along);
  const dz = b.z - (horse.z + sz * along);
  const gap = Math.hypot(dx, dz) - BARRELS.radius - BODY.half * s;
  if (gap > 0) return null;
  return { what: gap > -BRUSH ? 'brush' : 'fall', away: Math.atan2(dx, dz) };
}

/** Vitesse moyenne (m/s) à tenir sur le tracé pour chaque médaille, avec un cheval de taille 1. */
const PACE = { bronze: 3.3, silver: 4.2, gold: 5.1 };
const TRACK = 92; // (m : le trèfle, de la ligne à la ligne)
const MIN_SCALE = 0.5;
/** Un petit cheval va moins vite, mais tourne plus court : on lui en tient compte à moitié. */
const paceScale = (scale) => (Math.max(MIN_SCALE, scale) + 1) / 2;

/** Les temps à battre (s, au dixième) : { bronze, silver, gold }. */
export const barrelTargets = (scale = 1) => Object.fromEntries(MEDALS.map((m) => [m, Math.round((TRACK / (PACE[m] * paceScale(scale))) * 10) / 10]));

/** La médaille et les étoiles (0 à 3) pour ce temps. */
export function barrelResult(time, scale) {
  const medal = medalFor(time, barrelTargets(scale));
  return { medal, stars: MEDALS.indexOf(medal) + 1 };
}

const GHOST_STEP = 0.2; // (s entre deux places gardées)
const GHOST_MAX = 400;
const round = (v) => Math.round(v * 100) / 100;

/** Garde la place du cheval pour le fantôme de son meilleur passage : track est un tableau plat [x, z, cap, x, z, cap…]. */
export function ghostRecord(track, t, p) {
  if (track.length >= GHOST_MAX * 3 || t < (track.length / 3) * GHOST_STEP) return;
  track.push(round(p.x), round(p.z), round(p.heading));
}

/** La place du fantôme à t secondes, ou null (pas encore parti, ou arrivé). */
export function ghostAt(track, t) {
  const n = Math.floor((track?.length ?? 0) / 3);
  const at = t / GHOST_STEP;
  const i = Math.floor(at);
  if (t < 0 || i + 1 >= n) return null;
  const k = at - i;
  const v = (j, c) => track[j * 3 + c];
  return {
    x: v(i, 0) + (v(i + 1, 0) - v(i, 0)) * k,
    z: v(i, 1) + (v(i + 1, 1) - v(i, 1)) * k,
    heading: v(i, 2) + wrapAngle(v(i + 1, 2) - v(i, 2)) * k,
  };
}

/** Un passage fini : garde le temps, les intermédiaires et la trace s'il bat le record. Renvoie { record, gap, extra }. */
export function barrelBest(before, run, { time, horse, track }) {
  const had = Number.isFinite(before.time);
  const record = !had || time < before.time;
  const extra = record ? { time: round(time), splits: run.splits.map(round), horse, ghost: track } : {};
  return { record, gap: had ? time - before.time : null, extra };
}
