// Les essences d'arbres et d'arbustes : leur forme (conifers.js, broadTrees.js, shrubs.js), leur taille, leurs couleurs
// par saison ; et les bois de chaque pays (la clé « trees » de src/sim/places.js) : quelles essences, en quelles
// proportions, et lesquelles gardent du vert l'hiver. Teinte null : l'essence perd ses feuilles à cette saison.

const GREENS = { spring: 0x83a548, summer: 0x5c7c38 };
const EVER = (summer, winter = summer, spring = summer) => ({ spring, summer, autumn: summer, winter });

/**
 * form : 'spruce', 'pine', 'cypress', 'bamboo', 'broad', et pour les arbustes et les herbes 'bush', 'heather', 'agave',
 * 'pampas', 'tuft' ; shapes : formes de cette famille ; size : largeur et hauteur à l'échelle 1 ; leaves : case de
 * l'atlas (par saison au besoin) ; bark : écorce de l'atlas (absente : la photo d'écorce des arbres proches) ; full : part
 * des grappes ; tint : couleurs par saison (une liste : au hasard).
 */
export const SPECIES = {
  oak: { form: 'broad', shapes: [0, 1, 2], size: [1, 1], leaves: 'small', tint: { ...GREENS, autumn: [0xb8792e, 0xc98a34, 0x9a8a3a, 0xa8602a], winter: null } },
  beech: { form: 'broad', shapes: [2, 0], size: [0.92, 1.16], leaves: 'small', tint: { spring: 0x94b552, summer: 0x567a36, autumn: [0xd2742a, 0xc95f26, 0xe0a531], winter: null } },
  maple: { form: 'broad', shapes: [2, 0], size: [0.95, 1.05], leaves: 'maple', tint: { spring: 0x88a84c, summer: 0x5d803a, autumn: [0xc8452a, 0xd9682a, 0xe0a531, 0xb8332a], winter: null } },
  apple: { form: 'broad', shapes: [1], size: [0.8, 0.62], leaves: { spring: 'blossom', other: 'small' }, full: 0.8, tint: { spring: 0xf6e2e2, summer: 0x668a42, autumn: [0xb5a03c, 0xc98a34], winter: null } },
  cherry: { form: 'broad', shapes: [1, 0], size: [0.95, 0.78], leaves: { spring: 'blossom', other: 'small' }, tint: { spring: [0xf2b6c8, 0xf6cfd9, 0xeea6bd], summer: 0x62843e, autumn: [0xd0702e, 0xc4502c], winter: null } },
  birch: { form: 'broad', shapes: [2, 0], size: [0.66, 1.05], leaves: 'small', bark: 'birchBark', full: 0.62, tint: { spring: 0x9fbb5e, summer: 0x7a9a4c, autumn: [0xe0b33a, 0xeac24a], winter: null } },
  // (l'Islande : de petits bouleaux tordus par le vent, à peine plus hauts qu'un cheval)
  dwarfBirch: { form: 'broad', shapes: [1, 0], size: [0.62, 0.4], leaves: 'small', bark: 'birchBark', full: 0.8, lean: 0.22, tint: { spring: 0x93b258, summer: 0x6f9544, autumn: [0xd9a236, 0xc9782e], winter: null } },
  aspen: { form: 'broad', shapes: [2], size: [0.6, 1.2], leaves: 'small', bark: 'birchBark', full: 0.66, tint: { spring: 0x9cba5a, summer: 0x74964c, autumn: [0xf0b92c, 0xf4c93e, 0xe8a526], winter: null } },
  redMaple: { form: 'broad', shapes: [1, 2], size: [0.8, 0.62], leaves: 'maple', tint: { spring: [0xa8402e, 0x8fb04a], summer: [0x8e3428, 0x5f8f3e], autumn: [0xd2301e, 0xe0481f, 0xc4231c], winter: null } },
  olive: { form: 'broad', shapes: [2, 1], size: [1.2, 0.68], leaves: 'narrow', full: 0.9, tint: EVER(0x767e66, 0x707860) },
  gum: { form: 'broad', shapes: [2, 0], size: [0.86, 1.45], leaves: 'hanging', bark: 'paleBark', full: 0.55, hang: true, tint: EVER(0x74896a, 0x74896a, 0x7c9068) },
  wattle: { form: 'broad', shapes: [1, 0], size: [0.8, 0.68], leaves: { spring: 'mimosa', winter: 'mimosa', other: 'narrow' }, full: 0.85, tint: { spring: 0xffffff, summer: 0x76905c, autumn: 0x76905c, winter: 0xffffff } },
  ombu: { form: 'broad', shapes: [0], size: [1.7, 1.12], leaves: 'broad', full: 1.25, tint: EVER(0x527638, 0x5d7a40) },
  spruce: { form: 'spruce', shapes: [0, 1], size: [1, 1], tint: EVER(0x4d6c3e, 0x486545, 0x587c46) },
  slimSpruce: { form: 'spruce', shapes: [2, 1], size: [1, 1.12], tint: EVER(0x496947, 0x45614a) },
  larch: { form: 'spruce', shapes: [1, 0], size: [0.95, 1.05], tint: { spring: 0x86b250, summer: 0x5c8a40, autumn: [0xe0a02a, 0xd9912a, 0xe8b23c], winter: 0x7d6c55 } },
  scots: { form: 'pine', shapes: [0, 1], size: [1, 1], tint: EVER(0x55713c, 0x4d6a3e) },
  // (la côte bretonne : tous penchés du même côté, par le vent du large)
  maritime: { form: 'pine', shapes: [2, 0], size: [1, 0.92], facing: 2.6, tint: EVER(0x56733a, 0x506c3c) },
  cypress: { form: 'cypress', shapes: [0, 1], size: [1, 1], tint: EVER(0x46633a, 0x435e3c) },
  bamboo: { form: 'bamboo', shapes: [0, 1], size: [1.1, 0.95], tint: EVER(0x76964a, 0x6f8c4c) },
  // Arbustes : ceux des haies, puis ceux de chaque pays (blanc : l'atlas les montre à leurs vraies couleurs)
  hazel: { form: 'bush', shapes: [0, 2], size: [1, 1], leaves: 'small', tint: { spring: 0x88a850, summer: 0x5a7a3c, autumn: [0xc9a23a, 0xb8862e, 0x8f9a3e], winter: null } },
  holly: { form: 'bush', shapes: [1], size: [0.92, 1.02], leaves: 'broad', tint: EVER(0x46683e, 0x41603c) },
  gorse: { form: 'bush', shapes: [0, 1], size: [1.05, 0.85], leaves: 'gorse', tint: EVER(0xffffff) },
  heather: { form: 'heather', shapes: [0, 1], size: [1.5, 1], tint: EVER(0xffffff) },
  oleander: { form: 'bush', shapes: [0, 2], size: [1.05, 1.25], leaves: { spring: 'oleander', summer: 'oleander', other: 'narrow' }, tint: { spring: 0xffffff, summer: 0xffffff, autumn: 0x5d7a50, winter: 0x5d7a50 } },
  agave: { form: 'agave', shapes: [0, 1], size: [1.5, 1.4], tint: EVER(0x86a598) },
  pampasGrass: { form: 'pampas', shapes: [0, 1], size: [1, 1], tint: EVER(0xffffff) },
  spinifex: { form: 'tuft', shapes: [0, 1], size: [1.3, 0.9], leaves: 'grass', tint: EVER(0xd9bd6c) },
  saltbush: { form: 'bush', shapes: [0, 1], size: [1, 0.7], leaves: 'narrow', tint: EVER(0x94a08c) },
  mugo: { form: 'bush', shapes: [0, 1], size: [1.1, 0.72], leaves: 'pine', tint: EVER(0x4f6e42, 0x4a6644) },
  alpenrose: { form: 'bush', shapes: [1, 2], size: [0.9, 0.55], leaves: { summer: 'oleander', other: 'small' }, tint: { spring: 0x5a7c42, summer: 0xffffff, autumn: 0x5a7440, winter: 0x4d6a42 } },
  azalea: { form: 'bush', shapes: [0, 1], size: [0.95, 0.7], leaves: { spring: 'blossom', other: 'small' }, tint: { spring: [0xe58ab0, 0xf0c0d4, 0xd9507e], summer: 0x52753a, autumn: 0x6a7038, winter: 0x4b6638 } },
  willow: { form: 'bush', shapes: [0, 2], size: [1, 0.55], leaves: 'narrow', tint: { spring: 0x9db07c, summer: 0x889c74, autumn: 0xc9a040, winter: null } },
  // Herbes hautes (la couleur du pré du lieu) et fleurs des champs
  tallGrass: { form: 'tuft', shapes: [0], size: [1, 1], leaves: 'grass', tint: EVER(0xa8a860) },
  daisies: { form: 'tuft', shapes: [0], size: [1, 0.8], leaves: 'daisies', tint: EVER(0xffffff) },
  poppies: { form: 'tuft', shapes: [1], size: [1, 0.95], leaves: 'poppies', tint: EVER(0xffffff) },
};

/**
 * Les bois d'un pays. mix : poids des essences ; besides : d'autres arbres semés plus loin, leur part du compte (share ;
 * winter : l'hiver, quand les feuillus sont nus et que la campagne a besoin de vert) ; far : la lisière à l'horizon ;
 * shrubs : les buissons ; leafFall : feuilles mortes au sol l'automne ; like : l'ancien nom, pour les décors dessinés
 * sans l'atlas (nature.js).
 */
export const WOODS = {
  deciduous: { mix: { oak: 4, beech: 2, maple: 1 }, far: { oak: 3, beech: 2, spruce: 2 }, shrubs: { hazel: 3, holly: 2 }, leafFall: 0.65, like: 'deciduous' },
  pine: { mix: { spruce: 1 }, far: { spruce: 1 }, shrubs: { mugo: 1, holly: 1 }, leafFall: 0.15, like: 'pine' },
  cherry: { mix: { cherry: 1 }, far: { oak: 1 }, shrubs: { hazel: 1 }, leafFall: 0.5, like: 'cherry' },
  // Normandie : bocage, chênes et hêtres, pommiers des vergers
  bocage: { mix: { oak: 5, beech: 3, apple: 2 }, besides: { mix: { spruce: 1 }, share: 0.15, winter: 0.4 }, far: { oak: 4, beech: 3, spruce: 3 }, shrubs: { hazel: 3, holly: 2 }, leafFall: 0.65, like: 'deciduous' },
  downs: { mix: { oak: 5, beech: 4, maple: 1 }, besides: { mix: { scots: 2, spruce: 1 }, share: 0.15, winter: 0.3 }, far: { oak: 4, beech: 4, scots: 1 }, shrubs: { hazel: 3, holly: 2 }, leafFall: 0.65, like: 'deciduous' },
  coast: { mix: { maritime: 5, oak: 1 }, far: { maritime: 3, oak: 2 }, shrubs: { gorse: 4, heather: 3, hazel: 1 }, leafFall: 0.1, like: 'pine' },
  alpine: { mix: { spruce: 3, larch: 2 }, far: { spruce: 4, larch: 1 }, shrubs: { mugo: 3, alpenrose: 3, hazel: 1 }, leafFall: 0.1, like: 'pine' },
  tundra: { mix: { dwarfBirch: 1 }, far: { dwarfBirch: 1 }, shrubs: { willow: 3, heather: 2 }, leafFall: 0.35, like: 'birch' },
  boreal: { mix: { slimSpruce: 5, aspen: 3 }, far: { slimSpruce: 5, aspen: 1 }, shrubs: { mugo: 2, hazel: 2 }, leafFall: 0.25, like: 'pine' },
  sakura: { mix: { cherry: 6, redMaple: 2, bamboo: 2 }, besides: { mix: { scots: 1, bamboo: 1 }, share: 0.2, winter: 0.3 }, far: { redMaple: 2, scots: 3, bamboo: 1, oak: 2 }, shrubs: { azalea: 4, holly: 2 }, leafFall: 0.5, like: 'cherry' },
  groves: { mix: { olive: 6, cypress: 2 }, far: { olive: 5, cypress: 1, scots: 1 }, shrubs: { oleander: 3, agave: 3, heather: 1 }, leafFall: 0, like: 'pine' },
  bluegrass: { mix: { oak: 4, maple: 4 }, far: { oak: 3, maple: 3 }, shrubs: { hazel: 3, holly: 1 }, leafFall: 0.7, like: 'maple' },
  pampas: { mix: { gum: 3, ombu: 1 }, far: { gum: 2, ombu: 1 }, shrubs: { pampasGrass: 6, hazel: 1 }, leafFall: 0.05, like: 'deciduous' },
  bush: { mix: { gum: 5, wattle: 2 }, far: { gum: 3, wattle: 1 }, shrubs: { spinifex: 4, saltbush: 3, hazel: 1 }, leafFall: 0.05, like: 'birch' },
};

/** Les bois d'une clé (inconnue : les feuillus d'Europe). */
export const woodsOf = (key) => WOODS[key] ?? WOODS.deciduous;

/** Une clé d'une table de poids, choisie par x (0 à 1). */
export function pickByWeight(mix, x) {
  const list = Object.entries(mix);
  let left = x * list.reduce((sum, [, w]) => sum + w, 0);
  for (const [key, w] of list) {
    left -= w;
    if (left <= 0) return key;
  }
  return list[list.length - 1][0];
}

const frac = (x) => x - Math.floor(x);

/** Une essence qui perd ses feuilles à cette saison ? */
export const isBare = (species, season) => SPECIES[species].tint[season] === null;

/** Case de feuilles d'une essence à cette saison (null : nue, ou conifère). */
export function leavesOf(species, season) {
  const { leaves } = SPECIES[species];
  if (!leaves || isBare(species, season)) return null;
  return typeof leaves === 'string' ? leaves : leaves[season] ?? leaves.other;
}

/** La teinte (hexadécimal) d'un arbre de cette essence, x (0 à 1) choisissant parmi celles de la saison ; blanc s'il est nu. */
export function tintOf(species, season, x) {
  const tint = SPECIES[species].tint[season];
  if (tint === null || tint === undefined) return 0xffffff;
  return Array.isArray(tint) ? tint[Math.floor(frac(x) * tint.length)] : tint;
}
