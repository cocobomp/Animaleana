// 🛍️ La grande animalerie : ses rayons, et un seul chemin pour tout acheter. Chaque article est { kind, id } ; les
// règles de chaque genre restent chez elles (petBeds.js, petToys.js, petBowls.js, gear.js) : ici, on les range.

import { CARE, applyCare } from './animal.js';
import { COLORS, GEAR, buyGear, equip, gearPrice, ownedStock } from './gear.js';
import { BED_COLORS, BED_MODELS, BED_SPECIES, bedAction, bedOf, buyPetBed } from './petBeds.js';
import { BOWL_COLORS, BOWL_MODELS, BOWL_SPECIES, bowlAction, bowlOf, buyBowl } from './petBowls.js';
import { isFavouriteBed, isFavouriteToy } from './petTastes.js';
import { PET_TOYS, TOY_COLORS, buyToy, toyAction, toyColor } from './petToys.js';
import { canAfford, isSandbox, spend } from './profile.js';

/** Les friandises, croquées sur place : la friandise de toujours (soin « treat »), à son goût. */
export const TREATS = {
  biscuit: { emoji: '🦴', species: ['dog'] },
  chicken: { emoji: '🍗', species: ['dog', 'cat'] },
  salmon: { emoji: '🐟', species: ['cat'] },
  sausage: { emoji: '🌭', species: ['dog'] },
  cream: { emoji: '🥛', species: ['cat'] },
};
const NOT_HUNGRY = 98; // (il a assez mangé)

const list = (kind, ids) => ids.map((id) => ({ kind, id }));
const CAT_CORNER = ['catTree', 'tunnel', 'featherWand', 'bellBall', 'mouse'];

/** Les rayons, dans l'ordre où on les rencontre : les paniers d'abord. */
export const SHELVES = {
  beds: { emoji: '🧺', items: list('bed', ['cushion', 'donut', 'crate', 'tent', 'sofa', 'wicker']) },
  toys: { emoji: '🎾', items: list('toy', Object.keys(PET_TOYS).filter((id) => !CAT_CORNER.includes(id))) },
  bowls: { emoji: '🥣', items: list('bowl', Object.keys(BOWL_MODELS)) },
  wear: { emoji: '🧥', items: list('gear', ['collar', 'harness', 'dogCoat', 'leash']) },
  treats: { emoji: '🍪', items: list('treat', Object.keys(TREATS)) },
  cats: { emoji: '🐱', items: list('toy', CAT_CORNER) },
};
export const SHELF_IDS = Object.keys(SHELVES);

const KINDS = {
  bed: {
    species: () => BED_SPECIES,
    colors: () => BED_COLORS,
    now: (p, a, id) => (bedOf(a).model === id ? bedOf(a).color : null),
    action: (p, a, id, color) => bedAction(p, a, { model: id, color }),
    buy: (p, a, id, color) => buyPetBed(p, a, { model: id, color }),
    loves: isFavouriteBed,
    canTry: true,
  },
  toy: {
    species: (id) => PET_TOYS[id].species,
    colors: (id) => Object.fromEntries(PET_TOYS[id].colors.map((c) => [c, TOY_COLORS[c]])),
    now: (p, a, id) => (p.petToys?.[id] ? toyColor(id, p.petToys[id]) : null),
    action: (p, a, id, color) => toyAction(p, id, color),
    buy: (p, a, id, color) => buyToy(p, id, color),
    loves: isFavouriteToy,
    canTry: true,
    shared: true, // (pour toute la maison : pas de « Pour Rosie »)
  },
  bowl: {
    species: () => BOWL_SPECIES,
    colors: () => BOWL_COLORS,
    now: (p, a, id) => (bowlOf(a)?.model === id ? bowlOf(a).color : null),
    action: (p, a, id, color) => bowlAction(p, a, { model: id, color }),
    buy: (p, a, id, color) => buyBowl(p, a, { model: id, color }),
  },
  gear: {
    species: (id) => GEAR[id].species,
    colors: (id) => Object.fromEntries((GEAR[id].colors ?? []).map((c) => [c, COLORS[c]])),
    now: (p, a, id) => wornGear(a, id)?.color ?? null,
    action: gearAction,
    buy: buyForPet,
  },
  treat: {
    species: (id) => TREATS[id].species,
    colors: () => ({}),
    now: () => null,
    action: treatAction,
    buy: giveTreat,
  },
};

const priced = (profile, price) => (canAfford(profile, price)
  ? { kind: 'buy', price: isSandbox(profile) ? 0 : price, missing: 0 }
  : { kind: 'short', price, missing: Math.ceil(price - profile.money) });

/** Un exemplaire libre pour lui ? (ceux que portent tous ses animaux, ici et à la ferme, sont pris) */
function spareGear(profile, id) {
  const worn = profile.animals.filter((a) => Object.values(a.gear ?? {}).some((g) => !g.own && g.item === id)).length;
  return ownedStock(profile, id) - worn > 0;
}

/** Celui qu'il porte, s'il est à lui (le collier prêté pour la ville sera rendu : lendLead, town.js). */
function wornGear(a, id) {
  const worn = a.gear?.[GEAR[id].slot];
  return worn?.item === id && !worn.lent ? worn : null;
}

function gearAction(profile, a, id, color) {
  const worn = wornGear(a, id);
  if (worn) return { kind: !color || worn.color === color ? 'using' : 'use', price: 0, missing: 0 };
  return spareGear(profile, id) ? { kind: 'use', price: 0, missing: 0 } : priced(profile, gearPrice(id));
}

function buyForPet(profile, a, id, color) {
  if (gearAction(profile, a, id, color).kind !== 'use') {
    const bought = buyGear(profile, id);
    if (!bought.ok) return bought;
  }
  return equip(profile, a, id, color, { exact: true });
}

function treatAction(profile, a) {
  if ((a.needs?.hunger ?? 0) >= NOT_HUNGRY) return { kind: 'full', price: 0, missing: 0 };
  return priced(profile, CARE.treat.cost);
}

function giveTreat(profile, a) {
  if (treatAction(profile, a).kind === 'full') return { ok: false, reason: 'full' };
  if (!spend(profile, CARE.treat.cost)) return { ok: false, reason: 'money' };
  return applyCare(a, 'treat', 1);
}

// ---------------------------------------------------------------- un seul chemin pour tous

/** Pour qui ? Les animaux à qui l'article va. */
export const fitsPet = (item, a) => !!a && KINDS[item.kind].species(item.id).includes(a.species);
/** À un seul animal (« Pour Rosie »), ou à toute la maison ? */
export const isShared = (item) => !!KINDS[item.kind].shared;
export const canTry = (item) => !!KINDS[item.kind].canTry;
/** L'adore-t-il ? (seulement ce qui s'essaie) */
export const isLoved = (item, a) => !!KINDS[item.kind].loves?.(a, item.id);

/** Ses couleurs : { clé: hexadécimal } (vide : une seule façon). */
export const itemColors = (item) => KINDS[item.kind].colors(item.id);

/** La couleur montrée d'abord : la sienne s'il l'a déjà, sinon une couleur du rayon. */
export function shownColor(profile, item, a) {
  const keys = Object.keys(itemColors(item));
  const mine = a ? KINDS[item.kind].now(profile, a, item.id) : null;
  if (mine && keys.includes(mine)) return mine;
  return keys[item.id.length % Math.max(1, keys.length)] ?? null;
}

/** Que fait le bouton ? { kind: 'using' | 'use' | 'buy' | 'short' | 'full', price, missing }. */
export const marketAction = (profile, item, { a = null, color = null } = {}) => KINDS[item.kind].action(profile, a, item.id, color);

/** Le prix affiché (0 : offert). */
export function marketPrice(item) {
  const { kind, id } = item;
  if (kind === 'bed') return BED_MODELS[id].price;
  if (kind === 'toy') return PET_TOYS[id].price;
  if (kind === 'bowl') return BOWL_MODELS[id].price;
  return kind === 'gear' ? gearPrice(id) : CARE.treat.cost;
}

/** Achète (ou met, ou change la couleur). Renvoie { ok, reason }. */
export const marketBuy = (profile, item, { a = null, color = null } = {}) => KINDS[item.kind].buy(profile, a, item.id, color);

export const itemEmoji = ({ kind, id }) => ({ bed: BED_MODELS, toy: PET_TOYS, bowl: BOWL_MODELS, gear: GEAR, treat: TREATS })[kind][id].emoji;
