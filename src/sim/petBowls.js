// 🥣 Les gamelles à son nom, pour les chiens, les chats et les lapins : trois modèles, cinq couleurs. Règles seules.
// Dans la partie, un champ facultatif : a.bowl = { model, color }. Sans lui, il mange dans la gamelle de la maison.

import { canAfford, isSandbox, spend } from './profile.js';

export const BOWL_SPECIES = ['dog', 'cat', 'rabbit'];
export const BOWL_MODELS = {
  steel: { price: 8, emoji: '🥣' },
  ceramic: { price: 14, emoji: '🍲' },
  duo: { price: 24, emoji: '🍽️' }, // (deux bols dans un petit meuble de bois)
};
export const BOWL_COLORS = { cream: 0xf0e6d2, sky: 0x7fb0cc, rose: 0xe0a0ac, sage: 0x93a888, navy: 0x3a4d6b };

const isModel = (model) => Object.hasOwn(BOWL_MODELS, model);
const isColor = (color) => Object.hasOwn(BOWL_COLORS, color);

/** Sa gamelle, ou null. */
export function bowlOf(a) {
  const { model, color } = a?.bowl ?? {};
  if (!isModel(model)) return null;
  return { model, color: isColor(color) ? color : 'cream' };
}

/** Que fait le bouton ? { kind: 'using' | 'use' | 'buy' | 'short', price, missing }. */
export function bowlAction(profile, a, { model, color }) {
  const now = bowlOf(a);
  const { price } = BOWL_MODELS[model];
  if (now?.model === model) return { kind: now.color === color ? 'using' : 'use', price: 0, missing: 0 };
  if (canAfford(profile, price)) return { kind: 'buy', price: isSandbox(profile) ? 0 : price, missing: 0 };
  return { kind: 'short', price, missing: Math.ceil(price - profile.money) };
}

/** Achète sa gamelle (ou change sa couleur). */
export function buyBowl(profile, a, { model, color }) {
  if (!BOWL_SPECIES.includes(a?.species)) return { ok: false, reason: 'species' };
  if (!isModel(model) || !isColor(color)) return { ok: false, reason: 'unknown' };
  if (bowlOf(a)?.model !== model && !spend(profile, BOWL_MODELS[model].price)) return { ok: false, reason: 'money' };
  a.bowl = { model, color };
  return { ok: true };
}
