// 🧺 Les paniers des chiens et des chats : six modèles, huit couleurs, à petit prix, et la bonne taille pour chacun.
// Règles seules (ni 3D ni écran) : la fiche de l'animal (src/ui/petBed.js) et tout magasin qui en vend passent par ici.
// Dans la partie, deux champs facultatifs : a.bed = { model, color } (son panier) et a.beds = [modèles à lui]. Sans eux :
// le panier d'osier, offert.

import { growthScale } from './animal.js';
import { isCross } from './crossBreed.js';
import { canAfford, isSandbox, spend } from './profile.js';

export const BED_SPECIES = ['dog', 'cat'];

/** Les modèles, du premier prix au plus beau. */
export const BED_MODELS = {
  wicker: { price: 0, emoji: '🧺' },
  cushion: { price: 15, emoji: '🛏️' },
  donut: { price: 25, emoji: '🍩' },
  crate: { price: 30, emoji: '📦' },
  tent: { price: 40, emoji: '⛺' },
  sofa: { price: 50, emoji: '🛋️' },
};

/** Les couleurs, les mêmes pour tous les modèles (en changer est gratuit). */
export const BED_COLORS = {
  linen: 0xdccdb2, grey: 0x8d979e, clay: 0xb27a62, rose: 0xd99aa6, lilac: 0xa592c0, sky: 0x7fa6bf, sage: 0x8fa283, honey: 0xd2a24c,
};
/** Couleurs du panier offert : des tons calmes, un différent pour chacun. */
const FIRST_COLORS = ['linen', 'grey', 'clay', 'sage', 'sky'];

const isModel = (model) => Object.hasOwn(BED_MODELS, model);
const isColor = (color) => Object.hasOwn(BED_COLORS, color);

/** Une couleur tirée de l'identité de l'animal : toujours la même pour lui. */
function firstColor(a) {
  let n = 0;
  for (const c of String(a.id ?? '')) n = (n * 31 + c.charCodeAt(0)) % 9973;
  return FIRST_COLORS[n % FIRST_COLORS.length];
}

/** Son panier : { model, color }. Un modèle ou une couleur inconnus (vieille partie) : ceux du panier offert. */
export function bedOf(a) {
  const { model, color } = a?.bed ?? {};
  return { model: isModel(model) ? model : 'wicker', color: isColor(color) ? color : firstColor(a ?? {}) };
}

/** Ce modèle est-il à lui ? (l'osier est offert) */
export const ownsBed = (a, model) => BED_MODELS[model]?.price === 0 || !!a.beds?.includes(model);

/** Que fait le bouton pour ce choix ? { kind: 'using' | 'use' | 'buy' | 'short', price, missing }. */
export function bedAction(profile, a, { model, color }) {
  const now = bedOf(a);
  const { price } = BED_MODELS[model];
  if (ownsBed(a, model)) return { kind: now.model === model && now.color === color ? 'using' : 'use', price: 0, missing: 0 };
  if (canAfford(profile, price)) return { kind: 'buy', price: isSandbox(profile) ? 0 : price, missing: 0 };
  return { kind: 'short', price, missing: Math.ceil(price - profile.money) };
}

/** Prend ce panier (déjà à lui) dans cette couleur. */
export function usePetBed(a, { model, color }) {
  if (!isModel(model) || !isColor(color)) return { ok: false, reason: 'unknown' };
  if (!ownsBed(a, model)) return { ok: false, reason: 'notOwned' };
  a.bed = { model, color };
  return { ok: true, model, color };
}

/** Achète le modèle s'il n'est pas encore à lui, puis le met en place. */
export function buyPetBed(profile, a, { model, color }) {
  if (!BED_SPECIES.includes(a?.species)) return { ok: false, reason: 'species' };
  if (!isModel(model) || !isColor(color)) return { ok: false, reason: 'unknown' };
  if (!ownsBed(a, model)) {
    if (!spend(profile, BED_MODELS[model].price)) return { ok: false, reason: 'money' };
    a.beds = [...(a.beds ?? []), model];
  }
  return usePetBed(a, { model, color });
}

// ---------------------------------------------------------------- à sa taille

// Place d'un animal couché, à l'échelle 1 (m) : long, large ; bed : la longueur du panier (un chat s'étire parfois).
const LYING = {
  dog: { l: 0.84, w: 0.4, bed: 0.92 },
  cat: { l: 0.3, w: 0.3, bed: 0.48 },
  rabbit: { l: 0.34, w: 0.22, bed: 0.44 },
};
/** Des races plus longues que leur taille ne le dit. */
const LONG_BREEDS = { teckel: 1.42, basset: 1.2, corgi: 1.08, galgo: 1.1, whippet: 1.1 };
const EASE = 0.07; // (m : de quoi se retourner)
const DEPTH = 0.76; // (un panier est plus large que profond)

/** Ce facteur pour lui (un croisé : entre ses deux races). */
function stretch(a) {
  const breeds = isCross(a.look) ? a.look.mix : [a.breed];
  return breeds.reduce((sum, id) => sum + (LONG_BREEDS[id] ?? 1), 0) / breeds.length;
}

/** La place qu'il prend couché : { l, w } en mètres. */
export function lyingSize(a) {
  const s = LYING[a.species] ?? LYING.dog;
  const k = (a.look?.scale ?? 1) * growthScale(a);
  return { l: s.l * k * stretch(a), w: s.w * k };
}

/** L'intérieur de son panier : { w (large), d (profond) } en mètres. */
export function bedSize(a) {
  const s = LYING[a.species] ?? LYING.dog;
  const k = (a.look?.scale ?? 1) * growthScale(a);
  const w = s.bed * k * stretch(a) + EASE;
  return { w, d: Math.max(w * DEPTH, s.w * k + EASE) };
}
