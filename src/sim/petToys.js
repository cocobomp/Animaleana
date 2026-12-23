// 🎾 Les jouets des chiens, des chats et des lapins : douze modèles, leur prix, leurs couleurs, la façon d'y jouer, et
// le petit plus qu'ils donnent. Règles seules (ni 3D ni écran) : l'animalerie, la maison et le soin « Jouer » passent
// par ici. Dans la partie, un champ facultatif : profile.petToys = { [jouet]: couleur }, un de chaque pour tous.

import { canAfford, isSandbox, spend } from './profile.js';

/** Couleurs des jouets : franches, mais douces. */
export const TOY_COLORS = {
  red: 0xd0473f, honey: 0xe0a83a, mint: 0x5fb08c, sky: 0x4f9bcb, rose: 0xe08aa0, lilac: 0x9a83c4, natural: 0xcaa678, cream: 0xe9dcc0, grey: 0x8f979d,
};

/**
 * Les jouets. play : comment on y joue ('fetch' : il court et rapporte, 'tug' : il tire et secoue, 'chew' : il mâche
 * couché, 'nudge' : il pousse du nez, 'chase' : il le chasse, 'wand' : il saute après, 'tunnel' : il passe dedans,
 * 'tree' : il grimpe) ; mouth : il le porte dans la gueule.
 */
export const PET_TOYS = {
  squeakyBall: { price: 5, emoji: '🥎', species: ['dog'], play: 'fetch', mouth: true, colors: ['red', 'sky', 'honey', 'mint'] },
  chewBone: { price: 8, emoji: '🦴', species: ['dog'], play: 'chew', mouth: true, colors: ['cream', 'sky', 'mint'] },
  knotRope: { price: 12, emoji: '🎀', species: ['dog'], play: 'tug', mouth: true, colors: ['sky', 'red', 'mint', 'lilac'] },
  frisbee: { price: 15, emoji: '🥏', species: ['dog'], play: 'fetch', mouth: true, colors: ['red', 'sky', 'mint', 'lilac'] },
  plushDuck: { price: 20, emoji: '🦆', species: ['dog'], play: 'fetch', mouth: true, colors: ['honey', 'cream', 'mint'] },
  treatToy: { price: 25, emoji: '🍪', species: ['dog'], play: 'nudge', colors: ['red', 'sky', 'mint'] },
  mouse: { price: 6, emoji: '🐭', species: ['cat'], play: 'chase', mouth: true, colors: ['grey', 'cream', 'rose'] },
  bellBall: { price: 7, emoji: '🔔', species: ['cat'], play: 'chase', colors: ['honey', 'sky', 'rose', 'mint'] },
  featherWand: { price: 12, emoji: '🎣', species: ['cat'], play: 'wand', colors: ['mint', 'rose', 'honey', 'lilac'] },
  tunnel: { price: 30, emoji: '🌀', species: ['cat', 'rabbit'], play: 'tunnel', colors: ['mint', 'sky', 'rose'] },
  catTree: { price: 45, emoji: '🌳', species: ['cat'], play: 'tree', colors: ['cream', 'grey', 'rose'] },
  wickerBall: { price: 8, emoji: '🧶', species: ['rabbit'], play: 'nudge', colors: ['natural'] },
};
export const TOY_SPECIES = ['dog', 'cat', 'rabbit'];

const isToy = (id) => Object.hasOwn(PET_TOYS, id);

/** Les jouets d'une espèce, du moins cher au plus cher. */
export const toysFor = (species) => Object.keys(PET_TOYS).filter((id) => PET_TOYS[id].species.includes(species));

/** Cette couleur existe-t-elle pour ce jouet ? Sinon, la première. */
export const toyColor = (id, color) => (PET_TOYS[id].colors.includes(color) ? color : PET_TOYS[id].colors[0]);

/** Les jouets de la maison : [{ id, color }], dans l'ordre du catalogue (un jouet inconnu est ignoré, pas effacé). */
export function ownedToys(profile) {
  const mine = profile.petToys ?? {};
  return Object.keys(PET_TOYS).filter((id) => Object.hasOwn(mine, id)).map((id) => ({ id, color: toyColor(id, mine[id]) }));
}

export const hasToy = (profile, id) => isToy(id) && Object.hasOwn(profile.petToys ?? {}, id);

/** Que fait le bouton ? { kind: 'using' | 'use' | 'buy' | 'short', price, missing } (changer de couleur est gratuit). */
export function toyAction(profile, id, color) {
  const { price } = PET_TOYS[id];
  if (hasToy(profile, id)) return { kind: toyColor(id, profile.petToys[id]) === color ? 'using' : 'use', price: 0, missing: 0 };
  if (canAfford(profile, price)) return { kind: 'buy', price: isSandbox(profile) ? 0 : price, missing: 0 };
  return { kind: 'short', price, missing: Math.ceil(price - profile.money) };
}

/** Achète le jouet (ou change la couleur de celui qu'on a déjà). */
export function buyToy(profile, id, color) {
  if (!isToy(id) || !PET_TOYS[id].colors.includes(color)) return { ok: false, reason: 'unknown' };
  const isNew = !hasToy(profile, id);
  if (isNew && !spend(profile, PET_TOYS[id].price)) return { ok: false, reason: 'money' };
  profile.petToys = { ...(profile.petToys ?? {}), [id]: color };
  return { ok: true, isNew };
}

// ---------------------------------------------------------------- ce que ça apporte

/** En plus du soin « Jouer » fait avec un vrai jouet ; double avec son préféré. */
const PLAY_BONUS = { affection: 4, bond: 1 };
const FAVOURITE_TIMES = 2;
/** Quand il joue tout seul : un petit plus, une fois toutes les deux heures du jeu. */
const SOLO = { exercise: 5, affection: 3 };
const SOLO_EVERY = 120;

const top = (v) => Math.min(100, v);

/** Le petit plus d'une partie avec ce jouet : son bonheur et votre lien. Renvoie ce qui a été donné. */
export function toyPlayed(a, isFavourite) {
  const k = isFavourite ? FAVOURITE_TIMES : 1;
  a.needs.affection = top(a.needs.affection + PLAY_BONUS.affection * k);
  a.bond = top((a.bond ?? 5) + PLAY_BONUS.bond * k);
  return { affection: PLAY_BONUS.affection * k, bond: PLAY_BONUS.bond * k };
}

/** Il vient de jouer tout seul (clock : minutes du jeu). Vrai si ça lui a fait du bien cette fois. */
export function playedAlone(a, clock) {
  if (clock - (a.soloPlayAt ?? -Infinity) < SOLO_EVERY && clock >= (a.soloPlayAt ?? 0)) return false;
  a.soloPlayAt = clock;
  a.needs.exercise = top(a.needs.exercise + SOLO.exercise);
  a.needs.affection = top(a.needs.affection + SOLO.affection);
  return true;
}
