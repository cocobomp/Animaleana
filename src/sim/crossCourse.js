// Le cross en compétition contre soi-même : un chrono à battre pour chaque cheval (bronze, argent, or, selon sa taille),
// l'écart avec son propre record à chaque obstacle, et le sans-faute (aucun refus, aucun appel raté). Logique pure
// (tests/crossCourse.test.js) ; le jeu : src/game/FreeJumps.js ; l'affichage : src/ui/crossHud.js.
//
// Dans le profil (absent d'une ancienne partie) : cross { time (s), splits (s, un par obstacle), horse (nom), medals
// { <id du cheval> : 'bronze' | 'silver' | 'gold' } }. Le record entier d'avant reste dans stats.crossBest.

import { TRAIL } from './activities.js';
import { logSpots } from './freeJumps.js';

export const MEDALS = ['bronze', 'silver', 'gold'];
/** Vitesse moyenne à tenir (m/s) pour un cheval de taille 1 : petit galop, galop soutenu, grand galop sans rien perdre. */
const PACE = { bronze: 4.3, silver: 5.8, gold: 7.2 };
const MIN_SCALE = 0.5;

/** Longueur (m) du tracé, du premier au dernier obstacle, en suivant le chemin. */
export function crossLength(trail = TRAIL) {
  const spots = logSpots(trail);
  const points = [trail.start, ...trail.checkpoints];
  let length = 0;
  let from = spots[0];
  for (let i = 1; i < spots.length; i++) {
    // (entre deux troncs, posés un tronçon sur deux : les deux virages du chemin)
    for (const p of [points[2 * i], points[2 * i + 1], spots[i]]) {
      length += Math.hypot(p.x - from.x, p.z - from.z);
      from = p;
    }
  }
  return length;
}

/** Les temps à battre (s) avec un cheval de cette taille : { bronze, silver, gold }. */
export function crossTargets(scale = 1, length = crossLength()) {
  const k = Math.max(MIN_SCALE, scale);
  return Object.fromEntries(MEDALS.map((m) => [m, Math.round(length / (PACE[m] * k))]));
}

/** La médaille pour ce temps, ou null. */
export const medalFor = (time, targets) => [...MEDALS].reverse().find((m) => time <= targets[m]) ?? null;

/** L'écart (s) avec le record à l'obstacle i (négatif : en avance), ou null sans record. */
export function splitGap(record, i, time) {
  const ref = record?.splits?.[i];
  return Number.isFinite(ref) ? time - ref : null;
}

/** « +1,2 s », « −0,8 s ». */
export function fmtGap(gap, lang = 'fr') {
  const s = `${gap < 0 ? '−' : '+'}${Math.abs(gap).toFixed(1)} s`;
  return lang === 'fr' ? s.replace('.', ',') : s;
}

/**
 * Un cross fini : met à jour profile.cross et renvoie { medal, best (médaille du cheval désormais), record (battu ou
 * premier), gap (écart avec l'ancien record, ou null) }. run : { time, splits, horse : { id, name }, scale }.
 */
export function finishCross(profile, run) {
  const before = profile.cross ?? null;
  const medal = medalFor(run.time, crossTargets(run.scale));
  const medals = { ...(before?.medals ?? {}) };
  if (medal && MEDALS.indexOf(medal) > MEDALS.indexOf(medals[run.horse.id])) medals[run.horse.id] = medal;
  const had = Number.isFinite(before?.time);
  const record = !had || run.time < before.time;
  profile.cross = record
    ? { time: run.time, splits: [...run.splits], horse: run.horse.name, medals }
    : { ...before, medals };
  return { medal, best: medals[run.horse.id] ?? null, record, gap: had ? run.time - before.time : null };
}
