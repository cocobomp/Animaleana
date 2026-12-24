// Le western du catalogue de la sellerie : deux selles de plus (barrel, spectacle), les brides, le tapis tissé, le
// collier, les protections, les chapeaux et le casque. Étalé dans GEAR et COLORS par gear.js (ce fichier ne l'importe
// pas). Les modèles 3D : src/game/models/western*.js. Les textes : src/ui/tackMoreTexts.js.

const ALL = ['pony', 'horse', 'draft'];
const HORSE = { species: ['horse'], discipline: 'western' };
const RIDER = { species: ['rider'], discipline: 'western', slot: 'helmet', type: 'helmet' };

/** Les cinq dessins tissés : la clé est à la fois le dessin et ses trois couleurs (src/game/models/wovenPattern.js). */
export const WOVEN = ['wovenSunset', 'wovenForest', 'wovenNight', 'wovenDesert', 'wovenBerry'];

/** Première couleur : le fond du tissage, le cuir de la selle. */
export const WESTERN_COLORS = {
  natural: 0xb57a3f, // cuir naturel, doré
  chestnut: 0x6b2a17, // cuir acajou
  tanTurquoise: 0x8e5627,
  blackPink: 0x1e1b19,
  brownCream: 0x5a3418,
  sand: 0xc9b48f, // feutre sable
  straw: 0xe0c078,
  wovenSunset: 0xb5472c,
  wovenForest: 0x2f5d4a,
  wovenNight: 0x25324f,
  wovenDesert: 0xcbb38c,
  wovenBerry: 0x7d2a50,
};
/** Deuxième couleur : le siège en daim d'une selle, le motif d'un tissage. */
export const WESTERN_SECOND = {
  tanTurquoise: 0x2a9d9a,
  blackPink: 0xe07aa5,
  brownCream: 0xe8dcc2,
  wovenSunset: 0xe5a84c,
  wovenForest: 0xddcda6,
  wovenNight: 0x74b6c6,
  wovenDesert: 0x2a8c88,
  wovenBerry: 0xe8a9bb,
};
/** Troisième couleur, dans les tissages seulement. */
export const WESTERN_THIRD = {
  wovenSunset: 0x2b2f4a,
  wovenForest: 0x8a4326,
  wovenNight: 0xeae3d2,
  wovenDesert: 0xa8452f,
  wovenBerry: 0xf1e7d5,
};

export const WESTERN_GEAR = {
  // Barrel (la course autour des tonneaux) : légère, petites jupes rondes, pommeau et corne hauts, siège de couleur.
  saddleBarrel: { ...HORSE, emoji: '🛢️', price: 260, slot: 'saddle', type: 'saddle', sizes: ['pony', 'horse'], colors: ['tanTurquoise', 'blackPink', 'brownCream'], fx: { speed: 1.05, trailFatigue: 0.95 } },
  // Spectacle : cuir sculpté de fleurs, coins et rosaces argentés.
  saddleShow: { ...HORSE, emoji: '🌟', price: 380, slot: 'saddle', type: 'saddle', sizes: ALL, colors: ['natural', 'chestnut', 'black'], fx: { tricks: 0.04, comfort: 2 } },
  bridleWestern: { ...HORSE, emoji: '🐴', price: 75, slot: 'bridle', type: 'bridle', sizes: ALL, colors: ['tan', 'brown', 'black', 'chestnut'], fx: { comfort: 2 }, oneHand: true },
  bridleOneEar: { ...HORSE, emoji: '👂', price: 90, slot: 'bridle', type: 'bridle', sizes: ALL, colors: ['natural', 'chestnut', 'black'], fx: { tricks: 0.02, comfort: 1 }, oneHand: true },
  padWestern: { ...HORSE, emoji: '🧶', price: 45, slot: 'pad', type: 'pad', sizes: ALL, colors: WOVEN, fx: { comfort: 4, trailFatigue: 0.9 } },
  breastWestern: { ...HORSE, emoji: '🏵️', price: 55, slot: 'chest', type: 'breastplate', sizes: ALL, colors: ['tan', 'natural', 'brown', 'chestnut', 'black'], fx: { comfort: 1 } },
  bootsWestern: { ...HORSE, emoji: '🧦', price: 55, slot: 'legs', type: 'boots', sizes: ALL, colors: [...WOVEN, 'black'], fx: {} },
  bellsWestern: { ...HORSE, emoji: '🔔', price: 35, slot: 'bells', type: 'bells', sizes: ALL, colors: [...WOVEN, 'black'], fx: { jump: 0.03 } },
  // (hat : un chapeau, sans jugulaire ; pour sauter ou courir, un vrai casque : src/sim/safeHelmet.js)
  hatFelt: { ...RIDER, emoji: '🤠', price: 45, colors: ['sand', 'brown', 'black', 'white', 'burgundy'], fx: {}, hat: true },
  hatStraw: { ...RIDER, emoji: '👒', price: 30, colors: ['straw', 'white'], fx: {}, hat: true },
  helmetWestern: { ...RIDER, emoji: '⛑️', price: 85, colors: ['tan', 'brown', 'black'], fx: {} },
};

/** Où ranger ces objets dans TACK_CATEGORIES (l'ordre d'affichage de la sellerie). */
export const WESTERN_ORDER = {
  saddle: ['saddleBarrel', 'saddleShow'],
  bridle: ['bridleWestern', 'bridleOneEar'],
  pad: ['padWestern'],
  straps: ['breastWestern'],
  legs: ['bootsWestern', 'bellsWestern'],
  helmet: ['hatFelt', 'hatStraw', 'helmetWestern'],
};
