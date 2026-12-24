// Ce qui manquait au rayon classique : bonnet, tapis à galon et à paillettes, bandes de polo, colliers, sangle en
// mouton, étriers de couleur, licols, polaire, filet à cristaux. Étalé dans GEAR et COLORS par gear.js (ce fichier ne
// l'importe pas). Les modèles 3D : src/game/models/*Extra*.js, breastplates.js. Les textes : src/ui/tackMoreTexts.js.

const ALL = ['pony', 'horse', 'draft'];
const LEATHER = ['brown', 'black', 'havana'];
const HORSE = { species: ['horse'], sizes: ALL };
/** Les teintes assorties : le même vert sauge pour le tapis, le bonnet, les bandes et le licol. */
const SOFT = ['burgundy', 'sage', 'lilac', 'cream'];

export const CLASSIC_COLORS = { burgundy: 0x6e1f2e, sage: 0x8ba083, lilac: 0xb39bcb, cream: 0xe6d8bd };

export const CLASSIC_GEAR = {
  bridleShine: { ...HORSE, emoji: '💎', price: 95, slot: 'bridle', type: 'bridle', discipline: 'show', colors: ['black', 'brown', 'havana'], fx: { tricks: 0.02 } },
  padShaped: { ...HORSE, emoji: '🟩', price: 35, slot: 'pad', type: 'pad', discipline: 'comfort', colors: [...SOFT, 'navy', 'black'], fx: { comfort: 3 } },
  padGlitter: { ...HORSE, emoji: '✨', price: 50, slot: 'pad', type: 'pad', discipline: 'party', colors: ['pink', 'purple', 'sky', 'silver'], fx: { comfort: 3 } },
  // --- Ce qui s'attache à la selle (il se voit avec elle)
  breastHunt: { ...HORSE, emoji: '🦊', price: 60, slot: 'chest', type: 'breastplate', discipline: 'jumping', colors: LEATHER, fx: { jump: 0.02 } },
  breastFleece: { ...HORSE, emoji: '🐑', price: 45, slot: 'chest', type: 'breastplate', discipline: 'comfort', colors: LEATHER, fx: { comfort: 2 } },
  girthSheep: { ...HORSE, emoji: '🐏', price: 40, slot: 'girth', type: 'girth', discipline: 'comfort', colors: LEATHER, fx: { comfort: 3 } },
  stirrupsColor: { emoji: '🌈', price: 45, species: ['horse'], slot: 'stirrups', type: 'stirrups', discipline: 'party', colors: ['pink', 'turquoise', 'purple', 'blue', 'red', 'gold'], fx: { comfort: 1 } },
  // --- Aux jambes, à la tête, sur le dos
  poloWraps: { ...HORSE, emoji: '🧵', price: 30, slot: 'legs', type: 'wraps', discipline: 'protection', colors: ['white', ...SOFT, 'navy', 'pink', 'sky'], fx: { comfort: 1 } },
  earNet: { ...HORSE, emoji: '🧢', price: 25, slot: 'head', type: 'earNet', discipline: 'jumping', colors: ['navy', 'white', 'black', ...SOFT], fx: { tricks: 0.01 } },
  blanketFleece: { ...HORSE, emoji: '🧸', price: 50, slot: 'blanket', type: 'blanket', discipline: 'weather', colors: ['burgundy', 'navy', 'sage', 'grey'], fx: { comfort: 3 }, weather: { hotAt: 20 } },
  halterPlush: { ...HORSE, emoji: '☁️', price: 35, slot: 'halter', type: 'halter', discipline: 'gentle', colors: [...SOFT, 'navy'], fx: { comfort: 2 } },
  halterGlitter: { ...HORSE, emoji: '🌟', price: 45, slot: 'halter', type: 'halter', discipline: 'show', colors: ['pink', 'purple', 'sky', 'silver'], fx: { tricks: 0.01 } },
};

export const CLASSIC_ORDER = {
  bridle: ['bridleShine'],
  pad: ['padShaped', 'padGlitter'],
  straps: ['breastHunt', 'breastFleece', 'girthSheep', 'stirrupsColor'],
  legs: ['poloWraps'],
  blanket: ['blanketFleece', 'earNet'],
  halter: ['halterPlush', 'halterGlitter'],
};
