// Les repères d'une balade, pays par pays, purs (tests/landmarkLooks.test.js). Les grands (le moulin, le vieux chêne) se
// voient de loin, à dix mètres du chemin ; les petits (le banc et son point de vue, le cairn) sont tout près.

/** Les moulins : de pierre et d'ardoise, blancs, de bois, ou l'éolienne des grandes plaines. */
export const MILLS = {
  stone: { wall: ['stone', 0xb9ad98], roof: ['slate', 0x5d5a58], door: 0x4f6a5a, cap: 'cone', sides: 20, cloth: 0xe6dcc4 },
  granite: { wall: ['stone', 0x9c948a], roof: ['slate', 0x474e58], door: 0x2f5f86, cap: 'cone', sides: 20, cloth: 0xd8cfbc },
  white: { wall: ['plaster', 0xe4dfd2], roof: ['plaster', 0x4a4e52], door: 0x3f5a4a, cap: 'dome', sides: 8, cloth: 0xeae4d6 },
  lime: { wall: ['plaster', 0xece6d8], roof: ['plaster', 0x4c5a68], door: 0x35608a, cap: 'cone', sides: 20, cloth: 0xefe7d6 },
  timber: { wall: ['planks', 0x7d6248], roof: ['slate', 0x55504c], door: 0x5a3a2a, cap: 'cone', sides: 8, cloth: 0xd9cdb4 },
  pump: null,
};
const MILL_OF = {
  maison: 'stone', bretagne: 'granite', angleterre: 'white', andalousie: 'lime', alpes: 'timber', islande: 'timber', japon: 'timber',
  kentucky: 'pump', canada: 'pump', pampa: 'pump', australie: 'pump',
};

/** L'arbre qui ombrage le banc : une essence du pays (essences.js), et sa taille. */
const SHADE_OF = {
  maison: ['birch', 1], bretagne: ['maritime', 0.9], angleterre: ['beech', 0.9], andalousie: ['olive', 1], alpes: ['larch', 0.8], islande: ['dwarfBirch', 1.2],
  japon: ['cherry', 1], kentucky: ['maple', 0.9], canada: ['aspen', 0.95], pampa: ['ombu', 0.75], australie: ['gum', 0.85],
};

/** Le buisson où le vent a accroché le sac. */
const BUSH_OF = {
  maison: 'hazel', bretagne: 'gorse', angleterre: 'hazel', andalousie: 'oleander', alpes: 'mugo', islande: 'willow',
  japon: 'azalea', kentucky: 'holly', canada: 'mugo', pampa: 'hazel', australie: 'saltbush',
};

export const millOf = (place) => MILL_OF[place] ?? 'stone';
export const shadeOf = (place) => SHADE_OF[place] ?? SHADE_OF.maison;
export const bushOf = (place) => BUSH_OF[place] ?? 'hazel';
