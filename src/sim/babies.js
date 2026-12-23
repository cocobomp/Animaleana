// 🍼 Les petits : qui peut se rencontrer, combien de temps on attend, combien de places il reste, combien ils naissent.
// Des règles courtes, et ça marche TOUJOURS quand elles sont remplies : un mâle et une femelle, adultes tous les deux,
// pas malades, la femelle n'attend pas déjà des petits, et une place libre. L'attente dure un jour de jeu pour toutes les
// espèces (30 minutes réelles au rythme normal) ; ensuite la maman ATTEND la joueuse : rien ne naît sans elle
// (src/ui/babiesBirth.js). Logique pure (tests/babies.test.js).
//
// Dans la maman (sauvegardé) : pregnant = { father, due (le jour, lu par les anciennes versions), from, at (minutes de
// l'horloge du jeu), told (le message a déjà sonné), litter (les petits, tirés au début de la naissance), born (combien
// sont déjà séchés et nommés), isDry (le poulain, le veau : séché et nommé, il lui reste à se lever) } ; restUntil : la
// fin de son jour de repos après une naissance (minutes de l'horloge).

import { breed, lifeStage, namesInUse } from './animal.js';
import { STRUCTURES, capacityOf, structuresAt } from './construction.js';
import { BASE_BOXES, boxCount, ensureFacilities, hasUpgrade } from './facilities.js';
import { SPECIES } from './species.js';
import { dayOf, DAYS_PER_YEAR, minutesPerSecond } from './time.js';

const DAY_MINUTES = 1440;
/** L'attente : un jour de jeu, pour toutes les espèces. */
export const WAIT_MINUTES = DAY_MINUTES;
/** Le repos de la maman après une naissance. */
export const REST_MINUTES = DAY_MINUTES;
/** Au plus autant d'animaux dans un lieu (au-delà, un téléphone ne suit plus). */
export const FARM_MAX = 40;
/** Juste après la naissance, la famille reste blottie dans le nid (minutes de jeu : trois minutes réelles). */
const CUDDLE_MINUTES = 144;
/** Fin d'attente : elle prépare son nid et marche plus lentement (part de l'attente). */
export const NESTING_FROM = 0.75;

// ---------------------------------------------------------------- les places

const LIVESTOCK = ['sheep', 'goat', 'cow'];
/** Places de départ de chaque groupe ; build : la construction qui en ajoute. */
const PLACES = {
  dog: { base: 8, build: 'kennel', basket: true },
  cat: { base: 8, build: null, basket: true },
  rabbit: { base: 12, build: 'hutch' },
  horse: { base: 12, build: 'paddockSmall' },
  livestock: { base: 16, build: 'pasture' },
};
/** Le « Panier douillet » de la maison (src/sim/facilities.js) : des places en plus pour les chiens et les chats. */
const BASKET_PLACES = 4;

export const placeGroup = (species) => (LIVESTOCK.includes(species) ? 'livestock' : species);
const isOwn = (a) => !a.client && !a.guest;

/** Les places de cette espèce dans un lieu : { used, cap, free, build (la construction qui en ajoute), basket }. */
export function placesFor(profile, species, place = profile.place) {
  const group = placeGroup(species);
  const def = PLACES[group];
  const f = ensureFacilities(profile);
  let cap = def.base;
  if (group === 'horse') cap += Math.max(0, boxCount(f) - BASE_BOXES);
  const hasBasket = hasUpgrade(f, 'house', 'basket');
  if (def.basket && hasBasket) cap += BASKET_PLACES;
  for (const s of structuresAt(profile, place)) if (STRUCTURES[s.type]?.species?.includes(species)) cap += capacityOf(s);
  const here = profile.animals.filter((a) => a.location === place);
  const used = here.filter((a) => isOwn(a) && placeGroup(a.species) === group).length;
  const free = Math.max(0, Math.min(cap - used, FARM_MAX - here.length));
  return { used, cap, free, build: def.build, basket: !!def.basket && !hasBasket, crowded: here.length >= FARM_MAX };
}

// ---------------------------------------------------------------- qui peut se rencontrer

/** Dans combien de jours cet animal est adulte (0 : il l'est). */
export function daysToAdult(a) {
  const left = SPECIES[a.species].adultYears * DAYS_PER_YEAR - a.ageDays;
  return left > 0 ? Math.max(1, Math.ceil(left)) : 0;
}

const isGrown = (a) => ['adult', 'senior'].includes(lifeStage(a));

/**
 * Ce qu'il manque pour les présenter, ou null si tout va bien (alors ça marche toujours). Une seule chose à la fois :
 * { id : 'pair' | 'young' | 'sick' | 'expecting' | 'rest' | 'room', who (l'animal concerné), n (jours), minutes }.
 * ctx : { profile, clock }.
 */
export function meetBlock(a, b, { profile, clock }) {
  if (a.species !== b.species || a.sex === b.sex) return { id: 'pair', who: a };
  const young = [a, b].filter((x) => !isGrown(x)).sort((x, y) => daysToAdult(y) - daysToAdult(x))[0];
  if (young) return { id: 'young', who: young, n: daysToAdult(young) };
  const sick = [a, b].find((x) => x.sick);
  if (sick) return { id: 'sick', who: sick };
  const mother = a.sex === 'f' ? a : b;
  if (mother.pregnant) return { id: 'expecting', who: mother };
  if ((mother.restUntil ?? 0) > clock) return { id: 'rest', who: mother, minutes: mother.restUntil - clock };
  const room = placesFor(profile, mother.species, mother.location);
  if (room.free < 1) return { id: 'room', who: mother, room };
  return null;
}

// ---------------------------------------------------------------- l'attente

/** Ils se sont rencontrés : la femelle attend des petits. Renvoie la maman. */
export function expectBabies(a, b, clock) {
  const mother = a.sex === 'f' ? a : b;
  const father = mother === a ? b : a;
  const at = clock + WAIT_MINUTES;
  mother.pregnant = { father: father.id, from: clock, at, due: dayOf(at) };
  return mother;
}

/** Une attente commencée avec les anciennes règles (en jours, jusqu'à six) : raccourcie, un jour de jeu au plus. */
export function settleWait(mother, clock) {
  const p = mother.pregnant;
  if (!p || Number.isFinite(p.at)) return p ?? null;
  const oldEnd = Number.isFinite(p.due) ? (p.due - 1) * DAY_MINUTES : clock;
  p.at = Math.max(clock, Math.min(oldEnd, clock + WAIT_MINUTES));
  p.from = p.at - WAIT_MINUTES;
  p.due = dayOf(p.at);
  return p;
}

/** Où en est l'attente : { k (0 → 1), left (minutes de jeu), ready, nesting }, ou null si elle n'attend rien. */
export function waitView(mother, clock) {
  const p = mother?.pregnant;
  if (!p) return null;
  const at = Number.isFinite(p.at) ? p.at : clock + WAIT_MINUTES;
  const left = Math.max(0, at - clock);
  const k = Math.max(0, Math.min(1, 1 - left / WAIT_MINUTES));
  return { k, left, ready: left <= 0, nesting: k >= NESTING_FROM };
}

/** Elle vient d'avoir ses petits : ils restent blottis dans le nid. */
export const isCuddling = (a, clock) => !a.pregnant && (a.restUntil ?? 0) - clock > REST_MINUTES - CUDDLE_MINUTES;

/** De vraies minutes pour ces minutes de jeu (au moins 1), au rythme choisi dans les réglages. */
export const realMinutes = (gameMinutes, speed = 'normal') => Math.max(1, Math.ceil(gameMinutes / minutesPerSecond(speed) / 60));

const FIRST_BUMP = 0.12; // (on devine quelque chose dès le début)
/** Le pas d'une maman : au début de l'attente (un bon pas), et tout à la fin. */
const PACE = { from: 0.5, early: 1.6, late: 0.62 };
/** La rondeur du ventre (0 à 1) : on la voit dès le premier quart, toute ronde à la fin. */
export function bellyOf(a, clock) {
  const w = waitView(a, clock);
  if (!w) return 0;
  const k = w.k * w.k * (3 - 2 * w.k) * 0.45 + w.k * 0.55; // (elle grossit tout du long, un peu plus vite au milieu)
  return FIRST_BUMP + (1 - FIRST_BUMP) * k;
}

/** Son pas avec ce ventre (part de son pas habituel) : plus de galop ; de plus en plus lent vers la fin. */
export function heavyPace(belly) {
  const late = Math.max(0, belly - PACE.from) / (1 - PACE.from);
  return PACE.early + (PACE.late - PACE.early) * late;
}

// ---------------------------------------------------------------- la portée

/** Combien de petits au plus : jamais plus que les places libres (au moins un : elle l'attend déjà). */
export function litterRange(profile, species, place) {
  const [min, max] = SPECIES[species].litter;
  const free = Math.max(1, placesFor(profile, species, place).free);
  return { min: Math.min(min, free), max: Math.min(max, free) };
}

/**
 * La portée de cette maman, tirée une seule fois (au début de sa naissance) puis gardée dans la partie : on peut
 * quitter au milieu et retrouver les mêmes petits. Renvoie les petits.
 */
export function drawLitter(profile, mother, { day, rng = Math.random } = {}) {
  const p = mother.pregnant;
  if (!p) return [];
  if (Array.isArray(p.litter) && p.litter.length) return p.litter;
  const father = profile.animals.find((x) => x.id === p.father) ?? mother;
  const { max } = litterRange(profile, mother.species, mother.location);
  const babies = breed(mother, father, day, rng, namesInUse(profile)).slice(0, max);
  for (const baby of babies) baby.location = mother.location;
  mother.pregnant = { ...p, litter: babies, born: 0 }; // (breed() l'enlève : elle attend encore)
  return babies;
}

/** Tous les petits sont là : ils rejoignent la ferme, leur maman se repose un jour. Renvoie les petits. */
export function welcomeLitter(profile, mother, clock) {
  const babies = mother.pregnant?.litter ?? [];
  for (const baby of babies) if (!profile.animals.some((a) => a.id === baby.id)) profile.animals.push(baby);
  delete mother.pregnant;
  mother.restUntil = clock + REST_MINUTES;
  return babies;
}
