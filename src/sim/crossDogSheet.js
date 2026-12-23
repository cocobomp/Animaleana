// Fiche de forme d'un chien croisé. Les fiches des petites races sont écrites pour le modèle du jack russell, celles
// des autres pour le shiba (dogLook.js) : avant de les mélanger, on les traduit pour le modèle que prend le croisé.
import { mixSheets } from './crossBreed.js';
import { NATIVE, dogModelFor } from './dogModels.js';
import { getBreed } from './species.js';

const GROUPS = [
  {
    gene: 'head', recipe: ['forme'],
    mix: ['head', 'headW', 'snout', 'muzzleW', 'cheek', 'mouth', 'flews', 'jowl', 'skullFlat', 'stop', 'square', 'eyeOpen', 'eyeBig', 'underbite', 'wrinkle', 'pear'],
  },
  { gene: 'body', recipe: ['corps'], mix: ['back', 'girth', 'tuck', 'chest', 'slope', 'neck', 'neckSlim'] },
  { gene: 'legs', mix: ['legs', 'legW'] },
  { gene: 'fur', mix: ['fur', 'ruff', 'mane', 'feather', 'silky', 'fluffy', 'beard', 'tailFur'] },
  { gene: 'ears', pick: ['ears', 'earSize', 'earLen', 'earW', 'earSet', 'earTilt'] },
  { gene: 'tail', pick: ['tail', 'tailLen', 'tailThick', 'tailAction'] },
];

// Queues et poils propres à une coupe ou à un standard, rendus naturels chez un croisé (queue non coupée, sans pompons).
const NATURAL = {
  caniche: { tail: 'sickle', tailLen: 0.9, tailThick: 0.9, tailFur: 1.3, fur: 0.022, beard: 0.5 },
  lagotto: { fur: 0.024 },
  boxer: { tail: 'sabre', tailLen: 1, tailThick: 0.5 },
  cocker: { tail: 'flag', tailLen: 0.8, tailThick: 0.7 },
  yorkshire: { tailLen: 0.8, tailThick: 0.7, tailFur: 0.6, forme: 'berger:0.4 retriever:0.4' },
};
/** Longueur d'une queue écourtée dont la fiche ne dit rien (comme dogBuild). */
const STUB_LEN = 0.28;

/** Poil du shiba : déjà épais ; un poil ras de petit chien (0) y devient un poil raccourci, une encolure lisse. */
const SHORT_ON_SHIBA = -0.014;
const LONG_FUR = 0.01;
/** Poil du jack russell, déjà ras : le double poil d'un grand chien y ajoute un peu d'épaisseur. */
const DOUBLE_ON_JACK = 0.008;

const FACE_ON_SHIBA = {
  // (têtes que le modèle du shiba n'a pas : museau court et carré comme celui du boxer, petite tête ronde)
  bouledogue: { forme: 'retriever:0.4 courant:0.35', square: 0.8, underbite: 0.5, flews: 0.3, muzzleW: 1.2, snoutK: 0.6 },
  chihuahua: { forme: 'berger:0.45', eyeOpen: 0.6, snoutK: 0.85 },
};

function toShiba(S) {
  const short = Math.max(0, 1 - S.fur / LONG_FUR);
  const face = FACE_ON_SHIBA[Object.keys(FACE_ON_SHIBA).find((k) => S.forme.startsWith(k))] ?? {};
  const { snoutK = 1, ...faceFields } = face;
  return {
    ...S,
    // (sans forme écrite, la petite race a la tête du jack russell : un museau de chien courant, pas de renard)
    forme: S.forme || 'retriever:0.5 courant:0.3',
    ...faceFields,
    snout: S.snout * snoutK,
    fur: S.fur + SHORT_ON_SHIBA * short,
    neckSlim: Math.max(S.neckSlim, short),
    tailThick: S.tailThick * (1 - 0.45 * short),
  };
}

function toJack(S) {
  const isShort = S.fur < -0.004;
  return {
    ...S,
    forme: S.forme || 'berger:0.6',
    fur: isShort ? 0 : S.fur + DOUBLE_ON_JACK,
    tailThick: isShort ? Math.min(1.1, S.tailThick * 1.8) : S.tailThick,
    neckSlim: 0,
  };
}

/** Fiche complète d'une race, dans le repère du modèle voulu. */
function sheetFor(id, model, table, one) {
  const own = dogModelFor(getBreed('dog', id)?.scale ?? 1);
  const S = { ...one, ...NATIVE[own], ...table[id], ...NATURAL[id] };
  if (S.tail === 'stub' && !(table[id].tailLen || NATURAL[id]?.tailLen)) S.tailLen = STUB_LEN;
  if (own === model) return S;
  return model === 'shiba' ? toShiba(S) : toJack(S);
}

/** Part du parent frisé à partir de laquelle le petit frise ; en dessous : poil en bataille, barbe et sourcils. */
const CURLY_FROM = 0.44;

/** Poil frisé (caniche, lagotto) : il se voit toujours, en boucles ou en bataille. */
function settleCurls(S, a, b, w) {
  if (!a.curly && !b.curly) return;
  const both = a.curly && b.curly;
  const share = a.curly ? 1 - w : w;
  S.curly = both || share >= CURLY_FROM ? 1 : 0;
  S.ringlets = both ? Math.min(a.ringlets, b.ringlets) : 0;
  S.fur = Math.max(S.fur, S.curly ? 0.021 : 0.013);
  S.beard = Math.max(S.beard, 0.4);
  if (!S.curly) Object.assign(S, { fluffy: Math.max(S.fluffy, 0.5), feather: Math.max(S.feather, 0.8) });
}

/** Poil soyeux en rideau (yorkshire) : celui du parent dominant, jamais à demi ; sinon un poil un peu long, en franges. */
function settleSilk(S) {
  if (!S.silky || S.silky >= 0.5) return;
  Object.assign(S, { silky: 0, feather: Math.max(S.feather, 0.8), fluffy: Math.max(S.fluffy, 0.4) });
}

/** Fiche d'un chien croisé : table et one sont DOG_BUILDS et ONE (dogLook.js). */
export function crossDogSheet(look, table, one) {
  if (!look.mix.every((id) => table[id])) return null;
  const model = dogModelFor(look.scale ?? 1);
  const [a, b] = look.mix.map((id) => sheetFor(id, model, table, one));
  const S = mixSheets(a, b, look.genes, GROUPS);
  settleCurls(S, a, b, look.genes?.fur ?? 0.5);
  settleSilk(S);
  return S;
}
