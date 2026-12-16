// 🎪 Journée portes ouvertes : l'enfant la prévoit à l'avance (une fois par saison du jeu), prépare la ferme (planches
// de clôture à changer, animaux nourris et brossés, boxes propres, décorations), puis le jour J des visiteurs se
// promènent. Leur note et l'argent gagné dépendent des travaux faits et de l'état des animaux (openDayScore).
// La ferme accueille aussi quelques chiens du refuge (foster) : on les soigne, et pendant les portes ouvertes une
// famille peut en adopter un.
// Logique pure (tests/openDay.test.js) ; le monde 3D : src/game/OpenDay.js ; l'écran : src/ui/openDay.js.
//
// Dans le profil (sauvegardé) : profile.openDay = { planned (jour J, ou null), lastDay, prep: { boards: [ids],
// decor: [ids] }, history: [{ day, stars, score, visitors, money }], adopted: [{ name, breed, sex, day }] }.
// Les chiens du refuge sont dans profile.animals, avec a.foster = { since }.

import { DAYS_PER_YEAR } from './time.js';
import { createAnimal, happiness } from './animal.js';
import { SPECIES } from './species.js';
import { earn, addStat } from './profile.js';
import { pick } from './rng.js';
import { forgetAnimal } from './sale.js';

export const OPEN_DAY = {
  seasonDays: DAYS_PER_YEAR / 4, // une fois par saison du jeu (3 jours)
  noticeDays: 2, // prévue au moins 2 jours à l'avance : le temps de préparer
  boards: 4, // planches abîmées à changer
  decor: 4, // décorations à poser
  needOk: 70, // nourri, brossé, box propre : au moins 70
  droppingsMax: 6, // crottins par terre : au-delà, la cour fait « sale »
  ticket: 4, // 🪙 par visiteur
  baseVisitors: 4,
  visitorsPerStar: 2,
  shownVisitors: 6, // au plus, dans le monde 3D (les autres sont « dans la foule »)
  historyMax: 8,
};

/** Les chiens du refuge accueillis à la ferme. */
export const FOSTER = {
  max: 2,
  readyHappy: 60, // prêt à partir dans une famille : heureux…
  readyHealth: 70, // … et en bonne santé
  reward: 40, // 🪙 le petit merci de la famille
  needs: [35, 55], // ils arrivent un peu fatigués : il faut s'en occuper
};

/** Les travaux, dans l'ordre de la liste, avec leur poids dans la note (sur 100, l'état des animaux en plus). */
export const TASKS = [
  { id: 'fence', icon: '🪵', weight: 20 },
  { id: 'feed', icon: '🥕', weight: 20 },
  { id: 'brush', icon: '🧽', weight: 15 },
  { id: 'clean', icon: '🧹', weight: 15 },
  { id: 'decor', icon: '🎈', weight: 10 },
];
const ANIMALS_WEIGHT = 20;

/** Les étoiles : score minimum pour 1, 2, 3, 4, 5 étoiles. */
const STAR_FLOORS = [0, 30, 50, 70, 88];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const round5 = (v) => Math.round(v / 5) * 5;

/** L'état des portes ouvertes de ce profil (créé ou réparé : anciennes parties). */
export function openDayState(profile) {
  const s = profile.openDay && typeof profile.openDay === 'object' ? profile.openDay : {};
  const list = (v) => (Array.isArray(v) ? v : []);
  profile.openDay = {
    planned: Number.isFinite(s.planned) ? s.planned : null,
    lastDay: Number.isFinite(s.lastDay) ? s.lastDay : null,
    prep: { boards: list(s.prep?.boards), decor: list(s.prep?.decor) },
    history: list(s.history),
    adopted: list(s.adopted),
  };
  return profile.openDay;
}

/** Peut-on prévoir des portes ouvertes ? { ok, reason ('planned' | 'tooSoon'), from (premier jour possible) }. */
export function canPlan(profile, day) {
  const s = openDayState(profile);
  if (s.planned !== null) return { ok: false, reason: 'planned', from: s.planned };
  const from = s.lastDay === null ? day : s.lastDay + OPEN_DAY.seasonDays;
  if (day < from) return { ok: false, reason: 'tooSoon', from };
  return { ok: true, from: day };
}

/** Prévoit les portes ouvertes dans noticeDays jours. Renvoie le jour J (ou null si impossible). */
export function planOpenDay(profile, day) {
  if (!canPlan(profile, day).ok) return null;
  const s = openDayState(profile);
  s.planned = day + OPEN_DAY.noticeDays;
  s.prep = { boards: [], decor: [] };
  return s.planned;
}

/** Jours avant le jour J (0 : c'est aujourd'hui, ou il est passé : on peut ouvrir). null : rien de prévu. */
export function daysUntil(profile, day) {
  const s = openDayState(profile);
  return s.planned === null ? null : Math.max(0, s.planned - day);
}

export const isOpenDayToday = (profile, day) => daysUntil(profile, day) === 0;

/** Les ids des planches et des décorations (le monde 3D place les objets ; la liste est fixe). */
export const boardIds = () => Array.from({ length: OPEN_DAY.boards }, (_, i) => `b${i + 1}`);
export const decorIds = () => Array.from({ length: OPEN_DAY.decor }, (_, i) => `d${i + 1}`);

/** Une planche changée, une décoration posée : true si c'est nouveau. */
export function fixBoard(profile, id) {
  return markPrep(profile, 'boards', id, boardIds());
}
export function placeDecor(profile, id) {
  return markPrep(profile, 'decor', id, decorIds());
}
function markPrep(profile, key, id, valid) {
  const s = openDayState(profile);
  if (s.planned === null || !valid.includes(id) || s.prep[key].includes(id)) return false;
  s.prep[key].push(id);
  return true;
}

/** Les animaux qu'on montre aux visiteurs : ceux de la ferme ici (et les chiens du refuge), pas ceux des clients. */
export const showAnimals = (profile, place = profile.place) => (profile.animals ?? [])
  .filter((a) => a.location === place && !a.client && !a.guest);

const ratioOf = (list, test) => (list.length ? list.filter(test).length / list.length : 1);

/**
 * Où en sont les travaux : [{ id, icon, ratio (0 à 1), done, n, total }].
 * ctx : { animals, boxes (propreté de chaque box utilisé, 0 à 100), droppings (crottins par terre) }.
 */
export function taskStatus(profile, ctx) {
  const s = openDayState(profile);
  const animals = ctx.animals ?? [];
  const ok = OPEN_DAY.needOk;
  const boxes = ctx.boxes ?? [];
  const boxRatio = ratioOf(boxes, (c) => c >= ok);
  const floorRatio = clamp01(1 - (ctx.droppings ?? 0) / OPEN_DAY.droppingsMax);
  const counts = {
    fence: [s.prep.boards.length, OPEN_DAY.boards],
    feed: [animals.filter((a) => a.needs.hunger >= ok && a.needs.thirst >= ok).length, animals.length],
    brush: [animals.filter((a) => a.needs.grooming >= ok).length, animals.length],
    decor: [s.prep.decor.length, OPEN_DAY.decor],
  };
  return TASKS.map((task) => {
    if (task.id === 'clean') {
      const ratio = (boxRatio + floorRatio) / 2;
      return { ...task, ratio, done: ratio >= 1, n: boxes.filter((c) => c >= ok).length, total: boxes.length, droppings: ctx.droppings ?? 0 };
    }
    const [n, total] = counts[task.id];
    const ratio = total ? n / total : 1;
    return { ...task, ratio, done: ratio >= 1, n, total };
  });
}

/** L'état des animaux (0 à 1) : surtout leur bonheur, un peu leur santé. Sans animal : 0,5. */
export function animalsCondition(animals) {
  if (!animals.length) return 0.5;
  const each = animals.map((a) => (0.6 * happiness(a) + 0.4 * (a.sick ? 30 : a.health)) / 100);
  return clamp01(each.reduce((s, v) => s + v, 0) / each.length);
}

/** Étoiles (1 à 5) pour une note sur 100. */
export function starsFor(score) {
  let stars = 0;
  for (const floor of STAR_FLOORS) if (score >= floor) stars += 1;
  return stars;
}

/**
 * La note des visiteurs (fonction pure). input : { tasks (taskStatus), condition (animalsCondition, 0 à 1),
 * sandbox }. Renvoie { score (0 à 100), stars, visitors, money, parts: [{ id, points, max }] }.
 */
export function openDayScore({ tasks, condition, sandbox = false }) {
  const parts = tasks.map((t) => ({ id: t.id, points: Math.round(t.weight * clamp01(t.ratio)), max: t.weight }));
  parts.push({ id: 'animals', points: Math.round(ANIMALS_WEIGHT * clamp01(condition)), max: ANIMALS_WEIGHT });
  const score = parts.reduce((s, p) => s + p.points, 0);
  const stars = starsFor(score);
  const visitors = OPEN_DAY.baseVisitors + stars * OPEN_DAY.visitorsPerStar;
  const money = sandbox ? 0 : round5(visitors * OPEN_DAY.ticket * (0.6 + score / 125));
  return { score, stars, visitors, money, parts };
}

/** Le jour J : les portes s'ouvrent. Garde le résultat, paie, et la prochaine fois sera à la saison suivante. */
export function runOpenDay(profile, day, result) {
  const s = openDayState(profile);
  if (s.planned === null || day < s.planned) return false;
  earn(profile, result.money);
  s.lastDay = day;
  s.planned = null;
  s.prep = { boards: [], decor: [] };
  s.history = [{ day, stars: result.stars, score: result.score, visitors: result.visitors, money: result.money }, ...s.history]
    .slice(0, OPEN_DAY.historyMax);
  addStat(profile, 'openDays');
  return true;
}

// ---------------------------------------------------------------- chiens du refuge

export const isFoster = (a) => !!a?.foster;
export const fosterDogs = (profile) => (profile.animals ?? []).filter(isFoster);

/** Prêt à partir dans une famille : heureux et en bonne santé. */
export const fosterReady = (a) => !a.sick && a.health >= FOSTER.readyHealth && happiness(a) >= FOSTER.readyHappy;

/** Races courantes (sans région) : les chiens du refuge du coin. */
const fosterBreeds = () => SPECIES.dog.breeds.filter((b) => b.origin === null);

/**
 * Le refuge confie des chiens à la ferme jusqu'à FOSTER.max. Ils arrivent un peu fatigués (besoins bas).
 * avoidNames : prénoms déjà pris. Renvoie les nouveaux chiens (déjà dans profile.animals).
 */
export function welcomeFosters(profile, day, { rng = Math.random, avoidNames = [], place = profile.home } = {}) {
  const out = [];
  const taken = [...avoidNames];
  while (fosterDogs(profile).length < FOSTER.max) {
    const breed = pick(fosterBreeds(), rng);
    const ageDays = Math.round(SPECIES.dog.adultYears * DAYS_PER_YEAR * (1.2 + rng() * 2));
    const a = createAnimal({ species: 'dog', breed: breed.id, ageDays, location: place, rng, day, avoidNames: taken });
    const [lo, hi] = FOSTER.needs;
    for (const k of Object.keys(a.needs)) a.needs[k] = Math.round(lo + rng() * (hi - lo));
    a.bond = 0;
    a.foster = { since: day };
    taken.push(a.name);
    profile.animals.push(a);
    out.push(a);
  }
  return out;
}

/** Le chien qu'une famille adopte aujourd'hui : le plus heureux de ceux qui sont prêts (ou null). */
export function adoptionPick(profile, place = profile.place) {
  const ready = fosterDogs(profile).filter((a) => a.location === place && fosterReady(a));
  return ready.sort((x, y) => happiness(y) - happiness(x))[0] ?? null;
}

/** Une famille adopte ce chien : il part (au revoir), la famille dit merci. Renvoie la récompense, ou null. */
export function adoptFoster(profile, id, day) {
  const a = profile.animals.find((x) => x.id === id && isFoster(x));
  if (!a) return null;
  profile.animals = profile.animals.filter((x) => x.id !== id);
  forgetAnimal(profile, id); // (plus d'aide qui s'en occupe en priorité, plus d'inscription aux concours)
  openDayState(profile).adopted.unshift({ name: a.name, breed: a.breed, sex: a.sex, day });
  earn(profile, FOSTER.reward);
  addStat(profile, 'fostersAdopted');
  return { coins: FOSTER.reward, name: a.name, sex: a.sex };
}
