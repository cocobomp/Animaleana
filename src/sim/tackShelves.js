// Rangement de la boutique de la sellerie : sept grands rayons, évidents pour une ado (Western, Classique…).
// Un rayon est une règle sur les objets du catalogue (src/sim/gear.js) : un objet neuf y trouve sa place tout seul,
// d'après sa discipline et son emplacement (tout ce qui a discipline: 'groundwork' va au travail à pied). Un objet
// peut être dans deux rayons : le chapeau de cow-boy, au western et chez la cavalière. L'écran : src/ui/tackShop.js.

import { GEAR, TACK_CATEGORIES } from './gear.js';

const west = (d) => d.discipline === 'western';
const forHorse = (d) => d.species.includes('horse');
const forRider = (d) => d.species.includes('rider');
/** Au rayon classique : pour monter, mais pas en western. */
const classic = (...slots) => (d) => forHorse(d) && !west(d) && slots.includes(d.slot);
const protect = (...types) => (d) => forHorse(d) && types.includes(d.type);
const western = (...slots) => (d) => west(d) && slots.includes(d.slot);

/** Les rayons, dans l'ordre de l'accueil. sections : des petits groupes, dans l'ordre (vides : pas montrés). */
export const TACK_SHELVES = [
  {
    id: 'western', emoji: '🤠', sections: [
      { id: 'saddles', is: western('saddle') },
      { id: 'bridles', is: western('bridle') },
      { id: 'pads', is: western('pad') },
      { id: 'chest', is: western('chest') },
      { id: 'legs', is: western('legs', 'bells') },
      { id: 'hats', is: (d) => west(d) && forRider(d) },
    ],
  },
  {
    id: 'classic', emoji: '🏇', sections: [
      { id: 'saddles', is: classic('saddle') },
      { id: 'bridles', is: classic('bridle') },
      { id: 'pads', is: (d) => classic('pad')(d) && d.discipline !== 'vaulting' },
      { id: 'straps', is: classic('chest', 'girth', 'stirrups') },
      { id: 'vaulting', is: (d) => d.discipline === 'vaulting' },
    ],
  },
  { id: 'halters', emoji: '🔗', sections: [{ id: 'halters', is: (d) => ['halter', 'neckRope'].includes(d.slot) }] },
  { id: 'groundwork', emoji: '🐴', sections: [{ id: 'groundwork', is: (d) => d.discipline === 'groundwork' }] },
  {
    id: 'protect', emoji: '🧣', sections: [
      { id: 'blankets', is: protect('blanket') },
      { id: 'legs', is: protect('boots', 'bells', 'wraps') },
      { id: 'masks', is: protect('flyMask', 'earNet') },
    ],
  },
  { id: 'rider', emoji: '⛑️', sections: [{ id: 'hats', is: forRider }] },
  { id: 'pets', emoji: '🐶', sections: [{ id: 'pets', is: (d) => !forHorse(d) && !forRider(d) }] },
];

/** Les anciens onglets (raccourcis du jeu : openTackShop(ui, { tab })) : le rayon, et le groupe où descendre. */
const OLD_TABS = {
  saddle: ['classic', 'saddles'],
  bridle: ['classic', 'bridles'],
  pad: ['classic', 'pads'],
  vaulting: ['classic', 'vaulting'],
  legs: ['protect', 'legs'],
  blanket: ['protect', 'blankets'],
  halter: ['halters', null],
  helmet: ['rider', null],
};

/** Les pages sans rayon : les outils de la ferme et « mes affaires ». */
export const TACK_PAGES = ['tools', 'mine'];

/** Tous les objets, dans l'ordre du catalogue. */
const ORDER = TACK_CATEGORIES.flatMap((c) => c.items);

export const shelfById = (id) => TACK_SHELVES.find((s) => s.id === id) ?? null;

/** Les groupes d'un rayon : [{ id, items: ['saddleWestern', …] }], sans les vides. */
export function shelfSections(id) {
  return (shelfById(id)?.sections ?? [])
    .map((s) => ({ id: s.id, items: ORDER.filter((item) => s.is(GEAR[item])) }))
    .filter((s) => s.items.length > 0);
}

/** Le rayon d'un objet (le premier de l'accueil où il se trouve). */
export const shelfOf = (item) => TACK_SHELVES.find((s) => shelfSections(s.id).some((x) => x.items.includes(item)))?.id ?? null;

/** Où mène un raccourci du jeu : { page: 'home' | 'shelf' | 'tools' | 'mine', shelf, section }. */
export function openTab(tab) {
  if (TACK_PAGES.includes(tab)) return { page: tab, shelf: null, section: null };
  const [shelf, section] = OLD_TABS[tab] ?? [tab, null];
  return shelfById(shelf) ? { page: 'shelf', shelf, section } : { page: 'home', shelf: null, section: null };
}

/**
 * L'objet mis en avant en haut d'un rayon : le premier qu'on n'a pas encore et qui se vend, sinon le premier.
 * has(item) : l'a-t-on déjà ?
 */
export function featured(id, has) {
  const items = shelfSections(id).flatMap((s) => s.items);
  return items.find((item) => !GEAR[item].reward && !has(item)) ?? items[0] ?? null;
}
