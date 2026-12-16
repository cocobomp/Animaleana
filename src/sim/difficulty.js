// 🌱 Facile / 🔥 Hardcore : le mode de jeu choisi au début d'une nouvelle partie (docs/PLAN-REFONTE.md).
//
// - Facile : besoins plus lents, jamais de mort ; très vieux, l'animal devient « doyen à la retraite ».
// - Hardcore (choisi avec un adulte) : besoins plus rapides, santé sans plancher. Un animal délaissé passe par
//   « faible », « critique », puis « dernière chance » ; il ne meurt qu'après au moins MIN_WARNINGS avertissements
//   et LAST_CHANCE_HOURS heures de jeu en dernière chance. Jamais pendant un saut de temps (nuit, voyage, petit
//   boulot : ctx.skipped), jamais un animal de client ni un bébé de moins de 2 jours, au plus une mort par jour.
// - « Passer en Facile » est toujours permis (switchToEasy).
// Ce fichier ne dépend pas de la 3D : tests/difficulty.test.js.

import { NEGLECT_LIMIT, DEFAULT_HEALTH_FLOORS } from './vitalDefaults.js';

export const DIFFICULTIES = ['easy', 'hardcore'];
export const DEFAULT_DIFFICULTY = 'easy';

const NO_FLOORS = { weight: 0, sick: 0, sad: 0 };

export const DIFFICULTY_RULES = {
  easy: {
    id: 'easy',
    needDecay: 0.75,
    neglectLimit: 30,
    healthFloors: DEFAULT_HEALTH_FLOORS,
    canDie: false,
    oldAge: 'retire',
  },
  hardcore: {
    id: 'hardcore',
    needDecay: 1.15,
    neglectLimit: 14,
    healthFloors: NO_FLOORS,
    canDie: true,
    oldAge: 'die',
    starvePerHour: 1.5, // santé perdue par heure, le ventre vide ou sans eau
    weakAt: 40,
    criticalAt: 20,
    lastChanceAt: 5,
    lastChanceHours: 12,
    remindHours: 4, // en dernière chance, l'alerte revient toutes les 4 h de jeu
    minWarnings: 3,
    recoverAt: 55, // santé à retrouver pour que l'alerte s'efface
    babyDays: 2,
  },
};

/** Les anciennes parties (d'avant le choix du mode) gardent leur rythme : besoins ×1, comme avant. */
const LEGACY_EASY = { ...DIFFICULTY_RULES.easy, needDecay: 1, neglectLimit: NEGLECT_LIMIT };

const STAGES = ['ok', 'weak', 'critical', 'lastChance'];
const EMERGENCY_NEEDS = 50;

export const normalizeDifficulty = (v) => (DIFFICULTIES.includes(v) ? v : DEFAULT_DIFFICULTY);

/** Hardcore n'est proposé que sur le site, tant que les questionnaires d'âge des stores ne sont pas refaits. */
export const hardcoreOffered = (app) => !app?.native;

export function rulesFor(profile) {
  const id = normalizeDifficulty(profile?.difficulty);
  if (id === 'easy' && profile?.legacyPace) return LEGACY_EASY;
  return DIFFICULTY_RULES[id];
}

export const isHardcore = (profile) => rulesFor(profile).canDie;

/** Les règles passées à tickAnimal, avec « une mort est-elle encore possible aujourd'hui ? ». */
export function simRules(profile, day) {
  const rules = rulesFor(profile);
  if (!rules.canDie) return rules;
  return { ...rules, perishBlocked: profile.lastDeathDay === day };
}

export function notePerished(profile, day) {
  profile.lastDeathDay = day;
}

export const vitalStage = (a) => a?.vital?.stage ?? 'ok';
export const isCritical = (a) => STAGES.indexOf(vitalStage(a)) >= STAGES.indexOf('critical');
export const criticalAnimals = (profile) => (profile?.animals ?? []).filter(isCritical);

/** Protégé : animal de client ou de passage, chien du refuge, ou bébé tout juste né. Sa santé ne descend pas sous « critique ». */
const isProtected = (a, rules) => !!a.client || !!a.guest || !!a.foster || (a.ageDays ?? 0) < rules.babyDays;

function stageFromHealth(health, rules) {
  if (health <= rules.lastChanceAt) return 'lastChance';
  if (health < rules.criticalAt) return 'critical';
  if (health < rules.weakAt) return 'weak';
  return null; // (entre « faible » et la guérison : on garde l'état d'avant)
}

function starve(a, hours, rules) {
  if (a.needs.hunger > 0 && a.needs.thirst > 0) return;
  a.health = Math.max(0, a.health - rules.starvePerHour * hours);
}

function holdHealth(a, rules, ctx) {
  if (isProtected(a, rules)) a.health = Math.max(a.health, rules.criticalAt);
  else if (ctx.skipped) a.health = Math.max(a.health, rules.lastChanceAt);
}

/** Le nouvel état ; un avertissement (événement) quand il s'aggrave. */
function updateStage(v, a, rules) {
  if (a.health >= rules.recoverAt) {
    Object.assign(v, { stage: 'ok', warnings: 0, lastChanceHours: 0, remindIn: 0 });
    return [];
  }
  // (entre « faible » et la guérison, un état « critique » ou « dernière chance » redescend à « faible »)
  const next = stageFromHealth(a.health, rules) ?? (STAGES.indexOf(v.stage) > STAGES.indexOf('weak') ? 'weak' : null);
  if (!next) return [];
  const worse = STAGES.indexOf(next) > STAGES.indexOf(v.stage);
  if (next !== 'lastChance') v.lastChanceHours = 0;
  v.stage = next;
  if (!worse) return [];
  v.warnings += 1;
  v.remindIn = rules.remindHours;
  return [next];
}

/** En dernière chance, pendant le jeu : l'alerte revient, puis, au bout du compte, l'animal s'éteint. */
function lastChance(v, hours, rules, ctx) {
  v.lastChanceHours += hours;
  v.remindIn -= hours;
  const events = [];
  if (v.remindIn <= 0) {
    v.warnings += 1;
    v.remindIn = rules.remindHours;
    events.push('lastChance');
  }
  const due = v.lastChanceHours >= rules.lastChanceHours && v.warnings >= rules.minWarnings;
  if (due && !rules.perishBlocked && !ctx.skipped) {
    v.gone = true;
    events.push('perished');
  }
  return events;
}

/**
 * La santé vitale en Hardcore (appelée par tickAnimal avec ctx.rules). Renvoie les événements :
 * 'weak', 'critical', 'lastChance' (avertissements) et 'perished' (l'animal s'éteint).
 */
export function vitalTick(a, hours, rules, ctx = {}) {
  if (!rules?.canDie || hours <= 0 || a.vital?.gone) return [];
  starve(a, hours, rules);
  holdHealth(a, rules, ctx);
  a.vital = a.vital ?? { stage: 'ok', warnings: 0, lastChanceHours: 0, remindIn: 0 };
  const events = updateStage(a.vital, a, rules);
  const live = !ctx.skipped && !isProtected(a, rules);
  if (a.vital.stage === 'lastChance' && live && !events.length) events.push(...lastChance(a.vital, hours, rules, ctx));
  if (a.vital.stage === 'ok') delete a.vital;
  return events;
}

/** Le vétérinaire d'urgence (gratuit) : il le remet sur pied, lui donne à manger et à boire. */
export function emergencyCare(a) {
  a.health = Math.max(a.health, DIFFICULTY_RULES.hardcore.recoverAt);
  a.needs.hunger = Math.max(a.needs.hunger, EMERGENCY_NEEDS);
  a.needs.thirst = Math.max(a.needs.thirst, EMERGENCY_NEEDS);
  delete a.vital;
}

/** « Passer en Facile » : toujours permis, les alertes s'effacent. */
export function switchToEasy(profile) {
  profile.difficulty = 'easy';
  delete profile.legacyPace;
  for (const a of profile.animals ?? []) delete a.vital;
  return true;
}
