// 🤝 Vendre un de ses animaux : son prix (espèce, race, âge, santé, dressage), quand c'est permis, et la vente.
// L'animal part chez un acheteur gentil ; un souvenir 🤝 reste dans la liste « Ils sont partis ».
// Ce fichier ne dépend pas de la 3D : tests/sale.test.js. La mise en scène : src/game/sale.js, src/ui/sellAnimal.js.

import { shopPrice } from './adoption.js';
import { lifeStage, ageYears } from './animal.js';
import { earn, addStat } from './profile.js';
import { competitionData } from './competitions.js';
import { memorialEntry } from './pedigree.js';

export const SALE = {
  resale: 0.7, // un animal se revend moins cher qu'il ne s'achète en animalerie
  healthMin: 0.4, // en très mauvaise santé, il vaut 40 % du prix
  sick: 0.7,
  trainingMax: 0.6, // très bien dressé : jusqu'à +60 %
  trickBonus: 0.05, // +5 % par tour appris…
  tricksMax: 0.3, // … jusqu'à +30 %
  senior: 0.6,
  retired: 0.4,
  minPrice: 5,
  roundTo: 5,
};

const TRICK_LEARNED = 100;
const PERCENT = 100;
const SHOP_STAGE = { baby: 'baby', young: 'young', adult: 'adult', senior: 'adult' };

/** Pas à nous : animal de client, de passage, ou chien du refuge en attente d'une famille (src/sim/openDay.js). */
export const notOurs = (a) => !!a.client || !!a.guest || !!a.foster;

/** Les animaux qui sont à nous (ni client, ni de passage, ni chien du refuge). */
export const ownAnimals = (p) => (p.animals ?? []).filter((a) => !notOurs(a));

/** Recueilli gratuitement (refuge, animal perdu) : il part chez une famille, sans argent (sinon, adopter puis vendre rapporterait sans fin). */
export const adoptedFree = (a) => a.paid === 0;

function trainingFactor(a) {
  const skills = Object.values(a.skills ?? {});
  const avg = skills.length ? skills.reduce((s, v) => s + v, 0) / skills.length : 0;
  const learned = Object.values(a.tricks ?? {}).filter((v) => v >= TRICK_LEARNED).length;
  return 1 + (avg / PERCENT) * SALE.trainingMax + Math.min(SALE.tricksMax, learned * SALE.trickBonus);
}

function ageFactor(a) {
  if (a.retired || ageYears(a) >= a.lifespanYears) return SALE.retired;
  return lifeStage(a) === 'senior' ? SALE.senior : 1;
}

function healthFactor(a) {
  const health = SALE.healthMin + (1 - SALE.healthMin) * ((a.health ?? PERCENT) / PERCENT);
  return a.sick ? health * SALE.sick : health;
}

/** Ce qui fait son prix (pour l'écran de confirmation) : prix de base de l'espèce et de la race, puis les facteurs. */
export function saleFactors(a) {
  return {
    base: shopPrice(a.species, a.breed, SHOP_STAGE[lifeStage(a)]),
    resale: SALE.resale,
    health: healthFactor(a),
    training: trainingFactor(a),
    age: ageFactor(a),
  };
}

/** Le prix de vente, en pièces : un multiple de 5, jamais sous SALE.minPrice ; 0 pour un animal recueilli gratuitement. */
export function salePrice(a) {
  if (adoptedFree(a)) return 0;
  const f = saleFactors(a);
  const raw = f.base * f.resale * f.health * f.training * f.age;
  return Math.max(SALE.minPrice, Math.round(raw / SALE.roundTo) * SALE.roundTo);
}

/** Pourquoi on ne peut pas le vendre (null : c'est possible). 'client', 'away' (pas à la maison), 'last'. */
export function saleBlock(p, a) {
  if (notOurs(a)) return 'client';
  if (p.place !== p.home || a.location !== p.home) return 'away';
  if (ownAnimals(p).length <= 1) return 'last';
  return null;
}

/** Il n'est plus là : les aides ne s'en occupent plus en priorité, ses inscriptions aux concours à venir partent. */
export function forgetAnimal(p, id) {
  for (const h of p.helpers ?? []) if (h.priority === id) delete h.priority;
  const d = competitionData(p);
  for (const e of d.entries) if (!e.done && !e.missed) e.animalIds = e.animalIds.filter((x) => x !== id);
  d.entries = d.entries.filter((e) => e.done || e.missed || e.animalIds.length);
}

/**
 * Vend l'animal : il quitte la ferme, l'argent arrive (pas en bac à sable), un souvenir 🤝 reste.
 * Renvoie { ok: true, price, record } ou { ok: false, reason } (rien ne change).
 */
export function sellAnimal(p, a, { day, buyer = null } = {}) {
  const reason = saleBlock(p, a);
  if (reason) return { ok: false, reason };
  const price = salePrice(a);
  p.animals = p.animals.filter((x) => x.id !== a.id);
  forgetAnimal(p, a.id);
  earn(p, price);
  addStat(p, 'animalsSold');
  // (avec sa fiche de famille : il reste dans l'arbre de ses parents et de ses petits, src/sim/pedigree.js)
  const record = { ...memorialEntry(a, day, Math.floor(ageYears(a))), cause: 'sold', buyer, price };
  p.memorial.push(record);
  return { ok: true, price, record };
}
