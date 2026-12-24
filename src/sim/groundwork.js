// Le travail à pied (logique pure, pas de three.js) : les exercices qui se débloquent avec CE cheval, leurs étoiles, ce qu'il
// y gagne (obéissance, lien), sa fatigue, et la vitesse à laquelle il répond à ta voix. Jamais de punition : au pire, une
// petite hésitation, puis il fait ce que tu demandes.
//
// Dans l'animal (sauvegardé, facultatif) : a.groundwork = { stars: { walk: 2, … }, paid: { day, n } }.
// Le mouvement : src/sim/groundworkMove.js ; le jeu : src/game/Groundwork.js.
import { ageYears, lifeStage } from './animal.js';
import { SPECIES } from './species.js';

const TAU = Math.PI * 2;

/**
 * Les exercices, dans l'ordre. need : ce qu'il faut (tours, ou nombre de fois) ; props : ce qui se pose autour de toi ;
 * free : sans longe ; near : il se travaille devant toi (« viens » d'abord).
 */
export const EXERCISES = [
  { id: 'walk', icon: '🐴', need: 1, unit: 'laps' },
  { id: 'trot', icon: '🐎', need: 2, unit: 'laps' },
  { id: 'change', icon: '⇄', need: 2 },
  { id: 'halt', icon: '✋', need: 2 },
  { id: 'come', icon: '💚', need: 2 },
  { id: 'back', icon: '⬇️', need: 2, near: true },
  { id: 'hips', icon: '🔄', need: 2, near: true },
  { id: 'poles', icon: '🪵', need: 3, props: 'poles' },
  { id: 'jump', icon: '⤴️', need: 3, props: 'jump' },
  { id: 'free', icon: '🌿', need: 2, unit: 'laps', free: true },
  { id: 'joinup', icon: '🤝', need: 3, free: true, near: true },
];
const BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
export const exercise = (id) => BY_ID[id] ?? null;

/** Les badges de sa fiche : à partir de tant d'exercices réussis. */
export const BADGES = [['listens', 3], ['partner', 7], ['joined', EXERCISES.length]];

export const GROUNDWORK = {
  minEnergy: 15, // en dessous, on arrête : il se repose
  slowEnergy: 25, // en dessous, il ne galope plus et répond moins vite
  // par seconde : ce que chaque allure lui coûte et lui apporte (dix minutes de pas et de trot : un tiers de son énergie)
  tire: { halt: 0, walk: 0.035, trot: 0.08, canter: 0.16 },
  move: { halt: 0, walk: 0.1, trot: 0.24, canter: 0.34 },
  first: { obedience: 2.5, bond: 2 }, // la première fois (tout savoir : autant qu'une dizaine de séances de longe)
  better: { obedience: 1.5, bond: 1 }, // une étoile de plus
  again: { obedience: 0.5, bond: 0.5 }, // refaire un exercice connu
  againDay: 6, // au plus, par jour de jeu
  star2: 0.62,
  star3: 0.82,
  holdStill: 1.6, // (s) arrêté à la voix : il reste sans bouger
  breakTime: 1.2, // (s) hors du trot plus longtemps : le tour recommence
  walkWith: 12, // (m) le join-up : il te suit au moins sur ce chemin
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const starsMap = (a) => a.groundwork?.stars ?? {};

/** Étoiles de cet exercice avec ce cheval (0 : pas encore réussi). */
export const starsFor = (a, id) => clamp(Math.round(Number(starsMap(a)[id]) || 0), 0, 3);
export const doneCount = (a) => EXERCISES.filter((e) => starsFor(a, e.id) > 0).length;
export const totalStars = (a) => EXERCISES.reduce((n, e) => n + starsFor(a, e.id), 0);
/** Un exercice s'ouvre quand le précédent est réussi avec ce cheval. */
export const isOpen = (a, id) => {
  const i = EXERCISES.findIndex((e) => e.id === id);
  return i === 0 || (i > 0 && starsFor(a, EXERCISES[i - 1].id) > 0);
};
/** Le prochain exercice à découvrir, ou null (il sait tout). */
export const nextExercise = (a) => EXERCISES.find((e) => !starsFor(a, e.id))?.id ?? null;
/** Il sait tout faire : l'exercice où il lui manque encore des étoiles, ou null. */
export function weakestExercise(a) {
  const low = [...EXERCISES].sort((x, y) => starsFor(a, x.id) - starsFor(a, y.id))[0];
  return starsFor(a, low.id) < 3 ? low.id : null;
}
/** Son badge ('listens', 'partner', 'joined'), ou null. */
export function badgeOf(a) {
  const n = doneCount(a);
  return BADGES.filter(([, min]) => n >= min).pop()?.[0] ?? null;
}

/** Peut-on travailler avec lui maintenant ? { ok } ou { ok: false, reason } (textes gw_no_<raison>). */
export function canWork(a) {
  if (a?.species !== 'horse') return { ok: false, reason: 'notHorse' };
  if (lifeStage(a) === 'baby') return { ok: false, reason: 'baby' };
  if (a.sick) return { ok: false, reason: 'sick' };
  if (a.lame) return { ok: false, reason: 'lame' };
  if ((a.needs?.energy ?? 100) < GROUNDWORK.minEnergy) return { ok: false, reason: 'tired' };
  return { ok: true };
}

/** L'allure la plus vive qu'il peut prendre : pas de galop fatigué, pleine ou trop jeune. */
export function topGait(a) {
  if (a.pregnant) return 'walk';
  const isYoung = ageYears(a) < (SPECIES.horse.rideYears ?? 3) * 0.75;
  if (isYoung || (a.needs?.energy ?? 100) < GROUNDWORK.slowEnergy) return 'trot';
  return 'canter';
}

/** Ce qu'il te fait confiance et t'écoute, de 0 à 1. */
export const trustOf = (a) => clamp(((a.skills?.obedience ?? 10) * 0.55 + (a.bond ?? 0) * 0.45) / 100, 0, 1);

/** Les petites hésitations : il te regarde, renifle le sol, secoue la tête… puis il obéit. */
export const ANTICS = ['look', 'sniff', 'shake'];

/**
 * Sa réponse à ta voix : { delay (s), antic } (antic : une petite hésitation, ou null). Plus il t'écoute, plus c'est
 * immédiat ; isClear : le stick ou le caveçon l'aide à comprendre (groundworkGear.js) ; un exercice qu'il connaît bien va
 * plus vite.
 */
export function reply(a, { isClear = false, stars = 0 } = {}, rng = Math.random) {
  const trust = trustOf(a);
  const isTired = (a.needs?.energy ?? 100) < GROUNDWORK.slowEnergy;
  let delay = 0.16 + 0.8 * (1 - trust) ** 1.6 + (isTired ? 0.3 : 0);
  delay *= (isClear ? 0.7 : 1) * (1 - 0.1 * stars) * (0.88 + rng() * 0.24);
  const chance = clamp(0.42 * (1 - trust) - 0.1 * stars - (isClear ? 0.08 : 0), 0.02, 0.4);
  const antic = rng() < chance ? ANTICS[Math.floor(rng() * ANTICS.length) % ANTICS.length] : null;
  return { delay: delay + (antic ? 0.9 : 0), antic };
}

/** Une image de travail : ce que l'allure lui coûte et lui apporte. */
export function effort(a, gait, dt) {
  const n = a.needs;
  if (!n) return;
  n.energy = clamp((n.energy ?? 100) - (GROUNDWORK.tire[gait] ?? 0) * dt, 0, 100);
  n.exercise = clamp((n.exercise ?? 50) + (GROUNDWORK.move[gait] ?? 0) * dt, 0, 100);
}

/** Un exercice qui commence. */
export const newGoal = (id) => ({ id, value: 0, off: 0, still: 0, wait: false, isHeld: true, breaks: 0, slips: 0, sides: {} });

/** Un tour de plus à cette allure (tours, en fraction) ; quitter le trot trop longtemps ramène au tour entier. */
function countLap(goal, { arc, gait }, want, dt) {
  const isRight = want ? gait === want : gait !== 'halt';
  if (isRight) {
    goal.value += Math.max(0, arc) / TAU;
    goal.off = 0;
    return;
  }
  goal.off += dt;
  if (goal.off < GROUNDWORK.breakTime || goal.value % 1 < 0.05) return;
  goal.value = Math.floor(goal.value);
  goal.breaks += 1;
}

const COUNT = {
  walk: (goal, f, dt) => countLap(goal, f, null, dt),
  trot: (goal, f, dt) => countLap(goal, f, 'trot', dt),
  free: (goal, f, dt) => { if (f.free) countLap(goal, f, null, dt); },
  change: (goal, f) => { goal.value += f.count('changed'); },
  halt: (goal, f, dt) => {
    if (f.count('halted')) goal.wait = true;
    if (f.gait !== 'halt') {
      goal.wait = false;
      goal.isHeld = false; // (isHeld : il est resté assez longtemps sans bouger, il peut repartir)
    }
    goal.still = goal.wait ? goal.still + dt : 0;
    if (goal.still < GROUNDWORK.holdStill) return;
    goal.value += 1;
    goal.wait = false;
    goal.isHeld = true;
  },
  come: (goal, f) => { goal.value += f.count('came'); },
  back: (goal, f) => { goal.value += f.count('backed'); },
  hips: (goal, f) => {
    for (const e of f.events) if (e.type === 'yielded') goal.sides[e.side] = true;
    goal.value = Object.keys(goal.sides).length;
  },
  poles: (goal, f) => { goal.value += f.count('poles'); },
  jump: (goal, f) => { goal.value += f.count('jumped'); },
  joinup: (goal, f) => {
    if (!f.follow) return;
    goal.value = Math.min(1, f.follow.dist / GROUNDWORK.walkWith) + Math.min(2, f.follow.stops);
  },
};

/**
 * Une image d'exercice. frame : { events ([{ type }]), arc (rad autour de toi), gait, free (sans longe), follow }.
 * Renvoie { done, value, need, isUp } (isUp : on vient de réussir un tour ou une fois de plus).
 */
export function trackGoal(goal, frame, dt) {
  const { need } = exercise(goal.id);
  const before = Math.floor(goal.value + 1e-6);
  const count = (type) => frame.events.filter((e) => e.type === type).length;
  COUNT[goal.id](goal, { ...frame, count }, dt);
  goal.value = Math.min(need, goal.value);
  const now = Math.floor(goal.value + 1e-6);
  return { done: goal.value >= need - 1e-6, value: goal.value, need, isUp: now > before };
}

/** Les étoiles d'un exercice réussi : sa confiance, sa régularité (steady : 0 à 1), et ton matériel (bonus : gearBonus). */
export function starsEarned(a, goal, { steady = 1, bonus = 0 } = {}) {
  const quality = 0.44 + 0.34 * trustOf(a) + 0.2 * steady + bonus - 0.07 * goal.breaks - 0.05 * goal.slips;
  if (quality >= GROUNDWORK.star3) return 3;
  return quality >= GROUNDWORK.star2 ? 2 : 1;
}

function gainFor(a, had, got, day) {
  if (!had) return GROUNDWORK.first;
  if (got > had) return GROUNDWORK.better;
  const paid = a.groundwork.paid?.day === day ? a.groundwork.paid.n : 0;
  if (paid >= GROUNDWORK.againDay) return { obedience: 0, bond: 0 };
  a.groundwork.paid = { day, n: paid + 1 };
  return GROUNDWORK.again;
}

/**
 * Exercice réussi : noté pour ce cheval (jamais moins d'étoiles qu'avant), et il progresse. Renvoie
 * { stars, isFirst, isBetter, gain, opened (l'exercice qui s'ouvre), badge (s'il vient de le gagner) }.
 */
export function finishExercise(a, id, stars, day = 0) {
  const had = starsFor(a, id);
  const badge = badgeOf(a);
  a.groundwork ??= {};
  a.groundwork.stars = { ...a.groundwork.stars, [id]: Math.max(had, stars) };
  const gain = gainFor(a, had, stars, day);
  a.skills ??= {};
  a.skills.obedience = clamp((a.skills.obedience ?? 10) + gain.obedience, 0, 100);
  a.bond = clamp((a.bond ?? 0) + gain.bond, 0, 100);
  const next = EXERCISES[EXERCISES.findIndex((e) => e.id === id) + 1]?.id ?? null;
  const now = badgeOf(a);
  return { stars, isFirst: !had, isBetter: had > 0 && stars > had, gain, opened: had ? null : next, badge: now === badge ? null : now };
}

/** Il connaît le join-up : il te suit partout sans longe ni licol (src/sim/gear.js canLead). */
export const hasJoined = (a) => starsFor(a, 'joinup') > 0;
