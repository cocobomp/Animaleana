// Gabarit des lapins réalistes (src/game/models/rabbitReal.js) : quel modèle 3D prend chaque lapin et ses proportions.
//
// Un seul modèle sert aux 10 races (src/sim/species.js, SPECIES.rabbit) : le lapin gris de Dakota.Hinkle (CC-BY 4.0,
// oreilles dressées). Chaque race est obtenue en le déformant par ses os (pattes,
// dos, tronc, encolure, tête, museau, oreilles, queue) et en poussant la peau pour le poil (angora, crinière du tête de
// lion) ; des cartes de poils frangent la silhouette (poil long de l'angora, crinière et jupe du tête de lion, pinceaux
// des oreilles de l'angora) et le shader de la robe fait le reste (poil ras velouté du rex). Valeurs relatives au modèle
// d'origine (1 : comme lui ; le lapin de Dakota est un lapin commun rond à poil court). Rien ici ne dépend de three.js
// (tests en node).

import { crossSheet } from './crossSheets.js';
import { SPECIES } from './species.js';

/**
 * Champs (absents = valeur de ONE) :
 * legs, legW : longueur et épaisseur des pattes ; back : longueur du dos ; girth : largeur du tronc ; head, headW :
 * taille et largeur du crâne ; snout, muzzleW : longueur et largeur du museau ; neck : encolure ; eyes : taille des yeux ;
 * earLen, earW : longueur et largeur des oreilles ; earOut : oreilles plus écartées (rad) ; earDrop : 1, oreilles
 * tombantes (rabbitEars.js) ; tail : taille du pompon ;
 * fur : poil long (m, lapin de taille 1, poussé le long de la peau) ; mane : crinière (cou, nuque, joues, poitrail) ;
 * skirt : jupe (bas des flancs) ; cards : cartes de poils sur tout le corps (0 à 1, angora) ; cardLen : leur longueur
 * (m) ; maneCards : cartes de la crinière (0 à 1) ; tassels : pinceaux au bout des oreilles (angora) ;
 * velvet : poil ras velouté (rex : grain effacé, reflet doux) ; plush : poil dense.
 */
export const ONE = {
  legs: 1, legW: 1, back: 1, girth: 1, head: 1, headW: 1, snout: 1, muzzleW: 1, neck: 1, eyes: 1,
  earLen: 1, earW: 1, earOut: 0, earDrop: 0, tail: 1,
  fur: 0, mane: 0, skirt: 0, cards: 0, cardLen: 0, maneCards: 0, tassels: 0, velvet: 0, plush: 0,
};

// Proportions par race (relatives au lapin de Dakota).
export const RABBIT_BUILDS = {
  // Nain (néerlandais) : tout rond, grosse tête ronde et courte, petites oreilles étroites (larges, elles en faisaient
  // une souris), pattes courtes, yeux à la taille d'un lapin (la tête les a déjà grossis).
  nain: { legs: 0.8, back: 0.76, girth: 1.14, head: 1.28, headW: 1.2, snout: 0.56, muzzleW: 1.04, neck: 0.62, eyes: 0.8, earLen: 0.56, earW: 0.66, earOut: 0.05, tail: 0.85 },
  // Bélier : longues oreilles tombantes, tête large et forte au museau court, corps trapu.
  belier: { legs: 0.84, back: 0.74, girth: 1.36, head: 1.32, headW: 1.16, snout: 0.58, muzzleW: 0.94, neck: 0.5, eyes: 0.86, earLen: 1.19, earW: 0.66, earDrop: 1 },
  // Angora : une boule de poils longs (corps, pattes, joues), pinceaux au bout des oreilles.
  angora: { girth: 1.04, head: 1.1, headW: 1.1, snout: 0.86, neck: 0.88, earLen: 0.94, fur: 0.03, cards: 1, cardLen: 0.045, tassels: 1, plush: 0.5 },
  // Rex : poil ras et velouté (comme une peluche rase), oreilles épaisses, corps bien rond.
  rex: { girth: 1.08, back: 0.95, head: 1.12, headW: 1.1, snout: 0.86, muzzleW: 1.06, neck: 0.85, tail: 1.2, earLen: 0.92, earW: 1.12, fur: -0.002, velvet: 1 },
  // Géant des Flandres (taille de la race : 1,6) : long dos, grosses pattes, grandes oreilles larges.
  geant_flandres: { legs: 1.05, legW: 1.14, back: 1.24, girth: 1.08, head: 1.08, headW: 1.1, snout: 0.96, muzzleW: 1.06, neck: 0.92, tail: 1.2, earLen: 1.2, earW: 1.18 },
  // Tête de lion : petit et rond, crinière autour de la tête et du cou, jupe sur les flancs, oreilles courtes.
  tete_de_lion: { back: 0.9, girth: 1.06, head: 1.12, headW: 1.06, snout: 0.85, neck: 0.78, eyes: 0.98, earLen: 0.6, earW: 0.95, mane: 0.024, maneCards: 1, cardLen: 0.045, skirt: 0.45, fur: 0.004 },
  // Hollandais : petit, court et rond, oreilles courtes, joues pleines.
  hollandais: { back: 0.88, girth: 1.1, head: 1.18, headW: 1.12, snout: 0.82, neck: 0.76, earLen: 0.76, earW: 1.02 },
  // Papillon anglais : élancé, haut sur pattes, dos arqué, grandes oreilles.
  papillon_anglais: { legs: 1.06, back: 1.08, girth: 0.97, head: 1.04, headW: 1.02, snout: 0.94, neck: 0.95, earLen: 1.02 },
  // Californien : rond et musclé, grosses pattes, oreilles moyennes.
  californien: { legW: 1.1, back: 1.0, girth: 1.17, head: 1.1, headW: 1.1, snout: 0.86, muzzleW: 1.06, neck: 0.78, tail: 1.15, earLen: 0.92, earW: 1.1 },
  // Blanc de Hotot : compact et arrondi, tête large, oreilles assez courtes.
  hotot: { back: 0.94, girth: 1.15, head: 1.14, headW: 1.12, snout: 0.84, muzzleW: 1.02, neck: 0.8, earLen: 0.84, earW: 1.06 },
};

const breedById = (id) => SPECIES.rabbit.breeds.find((b) => b.id === id) ?? null;

/**
 * Race d'un lapin d'après sa robe (anciennes sauvegardes sans look.breed ni a.breed) : oreilles tombantes = bélier, sinon
 * la race dont une robe correspond (couleurs et nom), et à défaut le rex (la race « moyenne » du jeu).
 */
export function rabbitBreedGuess(look = {}) {
  if (look.earType === 'lop') return breedById('belier');
  let best = null;
  let bestScore = Infinity;
  for (const b of SPECIES.rabbit.breeds) {
    if (b.earType === 'lop') continue;
    if (!b.colors.some((c) => c.coat === look.coat && c.secondary === look.secondary
      && (!look.colorName || c.name?.fr === look.colorName.fr))) continue;
    const score = Math.abs((b.fluff ?? 1) - (look.fluff ?? 1)) + Math.abs((b.scale ?? 1) - (look.scale ?? 1));
    if (score < bestScore) {
      best = b;
      bestScore = score;
    }
  }
  return best ?? breedById('rex');
}

/**
 * Apparence d'un lapin avec sa race (look.breed) : celle du look, sinon la race de l'animal (anciennes sauvegardes
 * d'avant look.breed ; jamais « mix », celle d'un lapereau de parents de races différentes), et seulement à défaut la
 * race devinée par la robe.
 */
export function rabbitLookWithBreed(look = {}, breedOfAnimal = null) {
  if (look.breed && RABBIT_BUILDS[look.breed]) return look;
  const own = breedOfAnimal && breedOfAnimal !== 'mix' && RABBIT_BUILDS[breedOfAnimal] ? breedOfAnimal : null;
  return { ...look, breed: own ?? rabbitBreedGuess(look)?.id ?? 'rex' };
}

/**
 * Gabarit d'un lapin : { model, ...ONE, key }. look : son apparence (avec
 * look.breed, voir rabbitLookWithBreed ; look.earType 'lop' choisit le bélier, même pour un lapereau croisé) ; stage :
 * 'baby' (lapereau : grosse tête, pattes et oreilles courtes, corps ramassé, poil encore court), 'young' ou 'adult'.
 */
export function rabbitBuild(look = {}, stage = 'adult') {
  const lop = look.earType === 'lop' || (look.breed === 'belier' && look.earType !== 'rabbit');
  const id = look.breed && RABBIT_BUILDS[look.breed] ? look.breed : 'rex';
  // (lapereau croisé : un bélier né d'un parent aux oreilles dressées garde son look ; il a les proportions de sa race,
  // oreilles tombantes ou dressées selon son look)
  const builds = lop && id !== 'belier' ? { ...RABBIT_BUILDS[id], earLen: 1, earW: 1.1, earOut: 0, earDrop: 1 } : !lop && id === 'belier' ? {} : RABBIT_BUILDS[id];
  const crossed = crossSheet('rabbit', look, { table: RABBIT_BUILDS, one: ONE });
  const B = { ...ONE, model: 'up', ...(crossed ?? builds) };
  // Poil plus long ou plus court que la race (look.fluff : lapereau d'un angora et d'un rex…).
  const fluff = look.fluff ?? breedById(id)?.fluff ?? 1;
  const own = breedById(id)?.fluff ?? 1;
  if (!crossed && Math.abs(fluff - own) > 0.05 && !(B.cards > 0)) {
    const k = Math.max(0, fluff - 1) / 0.45;
    B.fur = Math.max(B.fur, 0.03 * k);
    if (k > 0.5) Object.assign(B, { cards: Math.min(1, k), cardLen: 0.05 * k });
  }
  B.kit = stage === 'baby';
  if (stage === 'baby') {
    const soft = (k, f) => { B[k] = 1 + (B[k] - 1) * f; };
    for (const k of ['legW', 'girth', 'headW', 'muzzleW', 'earW']) soft(k, 0.6);
    // (bornés : sur la grosse tête ronde et le museau court du nain, le lapereau avait une tête de masque, aux yeux
    // exorbités et à la bouche écrasée)
    B.head = Math.min(1.58, B.head * 1.28);
    B.legs *= 0.85;
    B.back *= 0.86;
    B.snout = Math.max(0.6, B.snout * 0.76);
    B.neck *= 0.85;
    B.eyes = Math.min(1.05, B.eyes * 1.03);
    B.earLen *= B.earDrop ? 0.86 : 0.72;
    B.fur *= 0.5;
    B.mane *= 0.4;
    B.skirt *= 0.3;
    // (duvet court : quelques mèches éparses se lisaient en écailles)
    Object.assign(B, { cards: 0, maneCards: 0, cardLen: 0, tassels: 0 });
  } else if (stage === 'young') {
    B.head *= 1.1;
    B.legs *= 0.95;
    B.earLen *= 0.9;
    B.fur *= 0.8;
    B.mane *= 0.75;
    B.cardLen *= 0.8;
  }
  const r = (x) => Math.round(x * 1000) / 1000;
  B.key = [B.model, ...Object.keys(ONE).map((k) => r(B[k])), B.kit ? 1 : 0].join('|');
  return B;
}
