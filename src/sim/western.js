// 🤠 Le western : trois épreuves sur son cheval, dans la carrière de la ferme (SHOWGROUND, src/sim/activities.js) : les
// tonneaux, attraper les veaux au lasso, le parcours country. Ici, ce qu'elles partagent : les données du profil, ce
// que l'entraînement donne au cheval, sa façon de tourner serré, les pièces et les trophées. Logique pure
// (tests/western.test.js). Les règles de chaque épreuve : barrelRace.js, lasso.js, calves.js, countryCourse.js.
//
// Dans le profil (absent d'une ancienne partie) : western { barrels, lasso, country }, chacun { stars (record), … }.
// Dans le cheval : a.western { barrels, lasso, country } = épreuves finies (absent : 0).

import { eligibility } from './activities.js';
import { hasFreeHeadgear } from './gear.js';
import { earn } from './profile.js';

export const WESTERN_TYPES = ['barrels', 'lasso', 'country'];
export const MAX_STARS = 3;
/** Les trophées de l'étagère, par nombre d'étoiles. */
export const TIERS = [null, 'bronze', 'silver', 'gold'];

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (v, from, to) => {
  const k = clamp((v - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
};
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Les données d'une épreuve dans le profil, avec leurs valeurs par défaut (rien n'est écrit). */
export const westernRecord = (p, type) => ({ stars: 0, runs: 0, ...(p.western?.[type] ?? {}) });

export const ALL_STARS = 15; // (tonneaux 3, country 3, lasso 3 par niveau)
/** Toutes les étoiles gagnées au western. */
export const westernStars = (p) => ['barrels', 'country'].reduce((n, type) => n + westernRecord(p, type).stars, 0)
  + Object.values(westernRecord(p, 'lasso').levels ?? {}).reduce((n, stars) => n + stars, 0);

function saveRecord(p, type, record) {
  p.western = { ...(p.western ?? {}), [type]: record };
}

export const MIN_ENERGY = 25; // (en dessous, il ne galope plus : src/sim/riding.js)

/** Ce qui empêche ce cheval d'y aller, ou null (un filet libre à la sellerie suffit : on le lui met en montant). */
export function westernBlock(p, a) {
  const why = eligibility(a, 'jumping');
  if (why && !(why === 'needBridle' && hasFreeHeadgear(p))) return why;
  return a.needs.energy < MIN_ENERGY ? 'tired' : null;
}

const RUNS_TO_MASTER = 12; // (épreuves finies pour qu'un cheval connaisse tout le métier)
const SKILL_PART = 0.65;

/** Ce que le cheval sait faire, de 0 (débutant) à 1 (champion) : sa vitesse, son obéissance, et l'habitude de l'épreuve. */
export function training(a, type) {
  const skill = ((a.skills?.speed ?? 10) + (a.skills?.obedience ?? 10)) / 200;
  const habit = Math.min(1, (a.western?.[type] ?? 0) / RUNS_TO_MASTER);
  return clamp(skill * SKILL_PART + habit * (1 - SKILL_PART), 0, 1);
}

/**
 * Tourner serré. Quand le cavalier demande un grand virage, le cheval se rassemble (il ralentit à pace m/s, sous lui) et
 * pivote court ; tout droit, il se relance. from, to : l'écart de cap (rad) où il commence et finit de se rassembler.
 */
export const COLLECT = { from: 0.35, to: 1.15, pace: [3.7, 4.4], turn: [2.7, 3.3], fast: 1.5, gain: 7, ease: 11, aids: [1.25, 1.75] };

/** L'allure (m/s) dans un virage : max, celle demandée ; diff : écart de cap ; train : 0 à 1. */
export function collectedPace(max, diff, { scale = 1, train = 0 } = {}) {
  const tight = Math.min(max, lerp(...COLLECT.pace, train) * scale);
  return lerp(max, tight, smooth(Math.abs(diff), COLLECT.from, COLLECT.to));
}

/** La rotation suivante (rad/s) : très courte une fois rassemblé, large au grand galop. */
export function collectedTurn(turn, diff, { speed, scale = 1, train = 0, dt }) {
  const pace = speed / Math.max(0.3, scale);
  const max = lerp(lerp(...COLLECT.turn, train), COLLECT.fast, smooth(pace, 4.6, 8));
  const want = clamp(diff * COLLECT.gain, -max, max);
  return turn + (want - turn) * (1 - Math.exp(-COLLECT.ease * dt));
}

/** À quel point il répond vite (freiner, repartir). */
export const collectedAids = (train) => lerp(...COLLECT.aids, train);

const STAR_COINS = 20; // (pour chaque étoile jamais gagnée)
const RUN_COINS = 4; // (pour chaque épreuve finie)

/**
 * Une épreuve finie : le record d'étoiles, l'habitude du cheval, les pièces, le trophée (une seule fois par étage).
 * r : { stars, key (niveau du lasso, sinon rien), extra (champs à garder dans le record) }.
 * Renvoie { coins, trophy ('bronze' | 'silver' | 'gold' | null), gained (étoiles nouvelles) }.
 */
export function finishWestern(p, a, type, r) {
  const before = westernRecord(p, type);
  const levels = { ...(before.levels ?? {}) };
  const had = r.key ? levels[r.key] ?? 0 : before.stars;
  const gained = Math.max(0, r.stars - had);
  if (r.key) levels[r.key] = Math.max(had, r.stars);
  const total = r.key ? before.stars : Math.max(before.stars, r.stars);
  const record = { ...before, ...(r.extra ?? {}), runs: before.runs + 1, stars: total, ...(r.key ? { levels } : {}) };
  const tier = r.tier ?? r.stars;
  const trophy = tier > (before.tier ?? 0) ? TIERS[tier] : null;
  if (trophy) record.tier = tier;
  saveRecord(p, type, record);
  a.western = { ...(a.western ?? {}), [type]: (a.western?.[type] ?? 0) + 1 };
  const coins = RUN_COINS + gained * STAR_COINS;
  earn(p, coins);
  return { coins, trophy, gained };
}

const GAINS = {
  barrels: { speed: 2, obedience: 1 },
  lasso: { obedience: 2, speed: 1 },
  country: { obedience: 2, dressage: 1 },
};
const TIRED = { barrels: 12, lasso: 12, country: 8 };
const EXERCISE = 30;
const AFFECTION = 10;

/** Le cheval progresse, se dépense et aime ça. Renvoie les progrès { compétence: points } (vides au maximum). */
export function westernProgress(a, type) {
  const gained = {};
  for (const [k, v] of Object.entries(GAINS[type])) {
    const was = a.skills[k] ?? 10;
    a.skills[k] = Math.min(100, was + v);
    if (a.skills[k] > was) gained[k] = a.skills[k] - was;
  }
  const n = a.needs;
  n.energy = Math.max(0, n.energy - TIRED[type]);
  n.exercise = Math.min(100, n.exercise + EXERCISE);
  n.affection = Math.min(100, n.affection + AFFECTION);
  return gained;
}

/** La phrase d'aide : seulement au premier essai de l'épreuve (ou du niveau). */
export const firstTime = (p, type, key = null) => (key ? !(westernRecord(p, type).levels?.[key] >= 0) : westernRecord(p, type).runs === 0);
