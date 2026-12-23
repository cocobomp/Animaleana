// Croisements : deux races d'une même espèce donnent un vrai mélange des deux. Règles pures, sans 3D.
//
// Un croisé garde breed: 'mix', et son apparence (look) dit comment le refaire, toujours pareil :
//   mix   : [race A, race B] — jamais plus de deux races ;
//   genes : le tirage. head, body, legs, fur : part de la race B (0,35 à 0,65) ; ears, tail, coat, eyes : 0 (comme A)
//           ou 1 (comme B) ; luck (0 à 1) : petites variantes de la robe ;
//   robes : [robe A, robe B], une copie de la robe reçue de chaque côté ;
//   breed : la race qui donne le dessin de la robe (ce qui ignore les croisés la lit comme une race normale).
// Les croisés d'avant n'ont pas look.mix : rien ne change pour eux.
import { getBreed } from './species.js';

/** Part de la race B dans chaque groupe de formes : jamais un parent effacé, jamais une copie de l'autre. */
export const GENE_MIN = 0.35;
export const GENE_MAX = 0.65;
/** Chance que la queue vienne de l'autre parent que les oreilles (les deux se voient alors d'un coup d'œil). */
const TAIL_FROM_OTHER = 0.75;
/** Prix d'un croisé : la moyenne des deux races, un peu moins cher qu'un animal de race. */
const CROSS_PRICE = 0.8;
/** Taille (look.scale) sous laquelle un cheval croisé reste trop petit pour être monté. */
export const TINY_HORSE = 0.56;

const round3 = (x) => Math.round(x * 1000) / 1000;

export const isCross = (look) => Array.isArray(look?.mix) && look.mix.length === 2;

/** Tirage d'un croisé (deux petits de la même portée n'ont pas le même). */
export function drawGenes(rng = Math.random) {
  const share = () => round3(GENE_MIN + rng() * (GENE_MAX - GENE_MIN));
  const side = () => (rng() < 0.5 ? 0 : 1);
  const [head, body, legs, fur] = [share(), share(), share(), share()];
  const ears = side();
  const tail = rng() < TAIL_FROM_OTHER ? 1 - ears : ears;
  return { head, body, legs, fur, ears, tail, coat: side(), eyes: side(), luck: round3(rng()) };
}

/** Les deux fiches de race d'un croisé ([] : pas un croisé, ou une race qui n'existe plus). */
export function crossBreeds(species, look) {
  if (!isCross(look)) return [];
  const pair = look.mix.map((id) => getBreed(species, id));
  return pair.every(Boolean) ? pair : [];
}

/** Moyenne pondérée, et moyenne des tailles (un petit et un grand donnent un moyen, pas un grand). */
export const blend = (a, b, w) => a + (b - a) * w;
export const blendSize = (a, b, w) => a ** (1 - w) * b ** w;

/** Mélange de deux recettes de forme : « berger:0.6 retriever:0.2 » et « courant:1 ». */
export function mixRecipes(a = '', b = '', w = 0.5) {
  const parts = new Map();
  const add = (text, k) => {
    for (const part of text.split(' ').filter(Boolean)) {
      const [name, share] = part.split(':');
      parts.set(name, (parts.get(name) ?? 0) + Number(share ?? 1) * k);
    }
  };
  add(a, 1 - w);
  add(b, w);
  return [...parts].map(([name, share]) => `${name}:${Math.round(share * 100) / 100}`).join(' ');
}

/**
 * Fiche de forme d'un croisé. a, b : fiches des deux races (tous leurs champs) ; groups : { tête: { gene, mix, pick,
 * recipe } } — mix : nombres mélangés au poids du gène ; pick : valeurs de l'un ou de l'autre ; recipe : recettes.
 */
export function mixSheets(a, b, genes, groups) {
  const out = {};
  for (const { gene, mix = [], pick = [], recipe = [] } of groups) {
    const w = genes?.[gene] ?? 0.5;
    const from = w >= 0.5 ? b : a;
    for (const k of mix) out[k] = round3(blend(a[k], b[k], w));
    for (const k of pick) if (from[k] !== undefined) out[k] = from[k];
    for (const k of recipe) out[k] = mixRecipes(a[k], b[k], w);
  }
  return out;
}

/** Signature courte d'un croisé, à mettre dans les clés de cache ('' pour les autres animaux). */
export function crossSig(look) {
  if (!isCross(look)) return '';
  return `${look.mix.join('+')}:${Object.values(look.genes ?? {}).join(',')}`;
}

/**
 * Ligne d'une table par race (longueurs du poil en mèches…) pour un gabarit : celle de sa race, ou, pour un croisé
 * (B.cross : son apparence), les nombres de ses deux races mélangés au poids du gène. rest : ligne d'une race sans la sienne.
 */
export function breedRow(table, B, { rest, gene = 'fur' }) {
  const row = (id) => table[id] ?? rest;
  if (!B.cross) return row(B.breed);
  const [a, b] = B.cross.mix.map(row);
  const w = B.cross.genes?.[gene] ?? 0.5;
  if (typeof a === 'number') return blend(a, b, w);
  return Object.fromEntries(Object.keys(a).map((k) => [k, blend(a[k], b[k], w)]));
}

/** Clé d'une race ou d'un croisé pour ce qu'un gabarit garde en mémoire. */
export const breedKey = (B) => `${B.breed}${crossSig(B.cross)}`;

/** Prix d'un croisé d'après les prix de ses deux races (au même âge). */
export const crossPrice = (priceA, priceB) => Math.round(((priceA + priceB) / 2) * CROSS_PRICE / 5) * 5;

/** Trop petit pour être monté : poney miniature, ou croisé de poney miniature resté tout petit. */
export function isTooSmall({ species, breed, look }) {
  const pair = crossBreeds(species, look);
  if (!pair.length) return !!getBreed(species, breed)?.noRide;
  return pair.every((b) => b.noRide) || (pair.some((b) => b.noRide) && (look.scale ?? 1) < TINY_HORSE);
}
