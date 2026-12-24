// 💛 Les goûts des chiens, des chats et des lapins : le panier et le jouet préférés de chacun, d'après son caractère et
// sa taille. Règle pure et stable : le même animal préfère toujours la même chose.

import { BED_MODELS, bedSize } from './petBeds.js';
import { PET_TOYS, toysFor } from './petToys.js';

// Deux paniers par caractère ; l'animal en préfère un des deux. (l'osier, offert à tous, n'est la surprise de personne)
const BED_TASTE = {
  playful: ['cushion', 'crate'],
  shy: ['tent', 'crate'],
  cuddly: ['donut', 'sofa'],
  stubborn: ['sofa', 'crate'],
  curious: ['tent', 'donut'],
  calm: ['sofa', 'cushion'],
};
// Un grand chien veut s'étaler : ni tente ni caisse.
const BIG_BED = 0.95; // (largeur de son panier, m)
const BIG_TASTE = ['sofa', 'cushion', 'donut'];

const TOY_TASTE = {
  dog: {
    playful: ['squeakyBall', 'frisbee'],
    shy: ['plushDuck', 'chewBone'],
    cuddly: ['plushDuck', 'knotRope'],
    stubborn: ['knotRope', 'chewBone'],
    curious: ['treatToy', 'squeakyBall'],
    calm: ['chewBone', 'treatToy'],
  },
  cat: {
    playful: ['featherWand', 'bellBall'],
    shy: ['tunnel', 'mouse'],
    cuddly: ['mouse', 'catTree'],
    stubborn: ['catTree', 'bellBall'],
    curious: ['tunnel', 'featherWand'],
    calm: ['catTree', 'mouse'],
  },
};

/** Un nombre tiré de son identité, toujours le même. */
function seedOf(a, salt) {
  let n = salt;
  for (const c of String(a.id ?? a.name ?? '')) n = (n * 31 + c.charCodeAt(0)) % 9973;
  return n;
}
const pick = (list, a, salt) => list[seedOf(a, salt) % list.length];

/** Son panier préféré (un modèle de BED_MODELS). Un chiot aura les goûts de sa taille d'adulte. */
export function favouriteBed(a) {
  const liked = BED_TASTE[a.personality] ?? BED_TASTE.calm;
  const isBig = bedSize({ ...a, ageDays: Infinity, look: a.look }).w > BIG_BED;
  const list = isBig ? liked.filter((m) => BIG_TASTE.includes(m)) : liked;
  return pick(list.length ? list : BIG_TASTE, a, 7);
}
export const isFavouriteBed = (a, model) => Object.hasOwn(BED_MODELS, model) && favouriteBed(a) === model;

/** Son jouet préféré (null : une espèce qui ne joue pas avec). */
export function favouriteToy(a) {
  const list = TOY_TASTE[a.species]?.[a.personality] ?? toysFor(a.species);
  return list.length ? pick(list, a, 13) : null;
}
export const isFavouriteToy = (a, id) => Object.hasOwn(PET_TOYS, id) && favouriteToy(a) === id;
