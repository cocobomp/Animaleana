// Fiche de forme d'un croisé, calculée à partir des fiches de ses deux races (DOG_BUILDS, CAT_BUILDS…) : les nombres se
// mélangent par groupes qui vont ensemble (tête, corps, pattes, poil), les oreilles et la queue viennent de l'un ou de
// l'autre. Les gabarits (dogLook.js, catLook.js…) lisent cette fiche à la place de celle d'une race.
import { crossDogSheet } from './crossDogSheet.js';
import { isCross, mixSheets } from './crossBreed.js';

const CAT_GROUPS = [
  { gene: 'head', mix: ['head', 'headW', 'snout', 'muzzleW', 'flat', 'eyeSize'] },
  { gene: 'body', mix: ['back', 'girth', 'belly', 'neck'] },
  { gene: 'legs', mix: ['legs', 'legW'] },
  { gene: 'fur', mix: ['fur', 'ruff', 'breeches', 'tailFur', 'plush', 'furnish', 'shells', 'wrinkles', 'hairless', 'curly'] },
  { gene: 'ears', pick: ['ears', 'earSize', 'earW', 'earOut', 'earRound', 'tufts'] },
  { gene: 'tail', pick: ['tailLen', 'tailThick', 'stub'] },
];
const RABBIT_GROUPS = [
  { gene: 'head', mix: ['head', 'headW', 'snout', 'muzzleW', 'eyes'] },
  { gene: 'body', mix: ['back', 'girth', 'neck', 'tail'] },
  { gene: 'legs', mix: ['legs', 'legW'] },
  { gene: 'fur', mix: ['fur', 'mane', 'skirt', 'cards', 'cardLen', 'maneCards', 'tassels', 'velvet', 'plush'] },
  { gene: 'ears', pick: ['earLen', 'earW', 'earOut', 'earDrop'] },
];
const HORSE_GROUPS = [
  { gene: 'head', mix: ['head', 'ears'], pick: ['profile'] },
  { gene: 'body', mix: ['girth', 'depth', 'back', 'croup', 'neck', 'neckW', 'crest'] },
  { gene: 'legs', mix: ['legs', 'bone', 'feathers'] },
  { gene: 'fur', mix: ['mane', 'maneN', 'tail'] },
  { gene: 'tail', pick: ['tailSet', 'maneStyle'] },
  { gene: 'coat', pick: ['sheen', 'type'] },
];
// (pattes des moutons et des chèvres : celles de l'un ou de l'autre — la géométrie de chaque longueur est gardée)
const SHEEP_GROUPS = [
  { gene: 'body', mix: ['size'] },
  { gene: 'legs', pick: ['legs'] },
  { gene: 'fur', mix: ['fleece', 'curl', 'long', 'legWool', 'puff', 'lumps', 'lumpFreq', 'folds', 'clump', 'clumpFreq'] },
  { gene: 'head', mix: ['head'], pick: ['headWool', 'forelock'] },
  { gene: 'ears', pick: ['ears', 'earUp'] },
  { gene: 'tail', pick: ['horns', 'hornK', 'hornColor'] },
  { gene: 'coat', pick: ['face', 'leg', 'hoof', 'knees'] },
];
const GOAT_GROUPS = [
  { gene: 'body', mix: ['size'] },
  { gene: 'legs', pick: ['legs'] },
  { gene: 'fur', mix: ['long', 'beard'] },
  { gene: 'head', mix: ['head'] },
  { gene: 'ears', pick: ['ears', 'earUp', 'earFwd'] },
  { gene: 'tail', pick: ['horns', 'hornK', 'horn'] },
  { gene: 'coat', pick: ['pattern', 'hoof'] },
];
const COW_GROUPS = [
  { gene: 'body', mix: ['size', 'girth', 'depth', 'udder'] },
  { gene: 'legs', mix: ['legs'] },
  { gene: 'fur', mix: ['hair', 'fringe'] },
  { gene: 'head', mix: ['head'] },
  { gene: 'ears', pick: ['ears', 'earUp'] },
  { gene: 'tail', pick: ['horns', 'hornK', 'hornLift', 'hornFwd', 'hornReach', 'horn', 'hornTip', 'bullHorn', 'bullHair', 'cowHorn'] },
  { gene: 'coat', pick: ['pattern', 'pie', 'bullPie', 'lunettes', 'brindle', 'whiteLegs', 'muzzleRing', 'nose', 'hoof'] },
];

/** Tronc des vaches croisées : par pas de 0,02 (chaque gabarit différent garde sa géométrie en mémoire). */
const COW_STEP = 0.02;
const stepped = (x, step) => Math.round(Math.round(x / step) * step * 1000) / 1000;

/** Poil d'un chat croisé avec une race nue ou frisée : jamais à moitié nu ; le frisé se voit toujours. */
function settleCatFur(S, a, b) {
  if (a.hairless !== b.hairless) {
    // (nu × poilu : un duvet ras, quelques plis, la grande carrure du sphynx)
    Object.assign(S, { hairless: 0, wrinkles: 0.35, fur: Math.min(S.fur, 0), ruff: 0, breeches: 0, shells: 0, tailFur: 1 });
  }
  S.curly = a.curly || b.curly ? 1 : 0;
  S.shells = Math.round(S.shells);
  // (queue courte en pompon : le pompon reste touffu)
  if (S.stub) S.tailFur = Math.max(S.tailFur, 2);
}

/** Poil d'un lapin croisé : assez de mèches pour se voir, ou aucune ; velouté seulement s'il est ras. */
function settleRabbitFur(S) {
  S.cards = S.cards > 0.2 ? Math.max(0.55, S.cards) : 0;
  S.maneCards = S.maneCards > 0.2 ? Math.max(0.6, S.maneCards) : 0;
  if (!S.cards) S.tassels = 0;
  if (S.fur > 0.004 || S.mane > 0.004) S.velvet = 0;
}

function settleHorse(S, a, b) {
  // (crinière du Fjord en brosse : seulement s'il la donne ; longue ou épaisse : dès qu'un parent l'a, avec assez de crins)
  if (S.maneStyle === 'brush') S.mane = Math.min(S.mane, 1.1);
  const long = [a, b].find((x) => ['long', 'thick'].includes(x.maneStyle));
  if (S.maneStyle === 'normal' && long && S.mane > 1.25) S.maneStyle = long.maneStyle;
  S.feathers = S.feathers < 0.12 ? 0 : S.feathers;
}

function settleCow(S) {
  for (const k of ['girth', 'depth', 'legs']) S[k] = stepped(S[k], COW_STEP);
  // (poil : long, mi-long ou ras, pas une poignée de mèches)
  if (S.hair < 0.03) Object.assign(S, { hair: 0, fringe: 0 });
}

const RULES = {
  cat: { groups: CAT_GROUPS, settle: settleCatFur },
  rabbit: { groups: RABBIT_GROUPS, settle: settleRabbitFur },
  horse: { groups: HORSE_GROUPS, settle: settleHorse },
  sheep: { groups: SHEEP_GROUPS },
  goat: { groups: GOAT_GROUPS },
  cow: { groups: COW_GROUPS, settle: settleCow },
};

/**
 * Fiche de forme d'un croisé, ou null (animal de race, vieux croisé, race inconnue) : l'appelant garde alors la sienne.
 * table : fiches des races de l'espèce ; one : valeurs par défaut ; sheetOf : lit la fiche d'une race autrement (chevaux).
 */
export function crossSheet(species, look, { table = {}, one = {}, sheetOf = null } = {}) {
  if (!isCross(look)) return null;
  const read = sheetOf ?? ((id) => (table[id] ? { ...one, ...table[id] } : null));
  if (species === 'dog') return crossDogSheet(look, table, one);
  const [a, b] = look.mix.map(read);
  if (!a || !b) return null;
  const rules = RULES[species];
  const sheet = mixSheets(a, b, look.genes, rules.groups);
  rules.settle?.(sheet, a, b);
  return sheet;
}
