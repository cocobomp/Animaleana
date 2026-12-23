// Robe d'un croisé : le dessin d'un parent (main) avec des éléments de l'autre (other) — couleur, blanc, taches, yeux —,
// toujours une robe qui existe chez de vrais croisés. Ici : les champs de look (couleurs, motif). Pour les chiens, la
// robe peinte est mélangée plus finement par crossDogCoat.js.
//
// Une règle reçoit { main, other, genes } (deux robes : pattern, coat, secondary…) et rend la nouvelle robe.
import { isWhiteCoat, luminance, mixColors } from './coatColors.js';

const WHITE = 0xf3efe7;

const darker = (r) => (luminance(r.coat) <= luminance(r.secondary) ? r.coat : r.secondary);
const lighter = (r) => (luminance(r.coat) <= luminance(r.secondary) ? r.secondary : r.coat);
/** Couleur qu'un parent peut donner (null : il est blanc). */
const pigment = (r) => (isWhiteCoat(darker(r)) ? null : darker(r));
const naming = (fr, en) => ({ fr, en });
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// ---------------------------------------------------------------- chats

/** Rayures, rosettes ou points de la couleur de l'autre parent : assez foncés pour se lire sur le fond. */
const markColor = (c) => (luminance(c) > 0.3 ? mixColors(c, 0x2a1c14, 0.35) : c);

/** Taches blanches passées à l'autre robe : un grand blanc devient plus petit une fois sur deux. */
function passedWhite(other, luck) {
  if (other.white === 'bicolor' || other.pattern === 'bicolor' || other.pattern === 'tricolor') return luck < 0.5 ? 'bicolor' : 'mitted';
  return other.white ?? null;
}

const catColorOf = (r) => (r.pattern === 'tricolor' ? r.secondary : pigment(r));

function catPoints({ main, other, genes }) {
  // (colourpoint : masque, oreilles, pattes et queue de la couleur de l'autre parent, yeux bleus gardés)
  const [points, mate] = main.pattern === 'points' ? [main, other] : [other, main];
  const color = mate.pattern === 'points' ? null : catColorOf(mate);
  if (color === null) return { ...points };
  return {
    ...points,
    secondary: markColor(color),
    third: markColor(color),
    white: points.white ?? passedWhite(mate, genes.luck),
    colorName: naming(`Colourpoint ${low(mate.colorName.fr)}`, `${mate.colorName.en} point`),
  };
}

function catMarked({ main, other, genes }) {
  // (rosettes, rayures : le dessin de l'un sur la couleur de l'autre)
  const [drawn, mate] = ['rosettes', 'tabby', 'classic', 'ticked'].includes(main.pattern) ? [main, other] : [other, main];
  const color = catColorOf(mate);
  const own = { ...drawn, white: drawn.white ?? passedWhite(mate, genes.luck) };
  if (color === null || mate.pattern === drawn.pattern) return { ...own, coat: mixColors(drawn.coat, mate.coat, 0.4) };
  return { ...own, coat: mixColors(drawn.coat, mixColors(color, WHITE, 0.45), 0.55), secondary: mixColors(drawn.secondary, color, 0.45) };
}

const isMarked = (r) => ['rosettes', 'tabby', 'classic', 'ticked'].includes(r.pattern);

function catRobe({ main, other, genes, eyes }) {
  const pair = [main.pattern, other.pattern];
  let robe;
  // (les points et les dessins l'emportent plus souvent : c'est à eux qu'on reconnaît le parent)
  if (pair.includes('points') && (main.pattern === 'points' || genes.luck < 0.6)) robe = catPoints({ main, other, genes });
  else if (isMarked(main) || (isMarked(other) && genes.luck < 0.6)) robe = catMarked({ main, other, genes });
  else robe = { ...main, white: main.white ?? passedWhite(other, genes.luck) };
  if (robe.pattern === 'bicolor' || robe.pattern === 'tricolor') delete robe.white;
  const eye = robe.pattern === 'points' ? { eye: robe.eye } : { eye: eyes.eye, ...(eyes.eye2 ? { eye2: eyes.eye2 } : {}) };
  delete robe.eye2;
  return { ...robe, ...eye };
}

/** La peau rose ou grise d'un chat nu n'est pas une couleur de poil : crème ou gris bleu sous le duvet. */
export function furFromSkin(robe) {
  const cloth = (c) => (luminance(c) > 0.7 ? 0xefe2cf : mixColors(c, 0x8a8f98, 0.6));
  return { ...robe, coat: cloth(robe.coat), secondary: cloth(robe.secondary), third: cloth(robe.third ?? robe.secondary) };
}

// ---------------------------------------------------------------- lapins

/** Dessins sur fond blanc (rabbitDrawings.js) qui passent aux petits. */
const RABBIT_DRAWN = ['patches', 'dutch', 'butterfly', 'points'];
/** Couleur que donne un lapin (null : blanc, comme le Hotot aux yeux cerclés). */
const rabbitColor = (r) => (r.pattern === 'rings' ? null : pigment(r));
const BROWN_EYE = 0x2a1a10;

function rabbitRobe({ main, other }) {
  const [a, b] = [rabbitColor(main), rabbitColor(other)];
  const drawn = [main, other].find((r) => RABBIT_DRAWN.includes(r.pattern));
  if (drawn) {
    // (le dessin de l'un, de la couleur de l'autre s'il en a une)
    const given = drawn === main ? b : a;
    const color = given ?? pigment(drawn);
    return { ...drawn, coat: lighter(drawn), secondary: color, third: color, eye: given === null ? drawn.eye : BROWN_EYE };
  }
  if (a === null && b === null) return { ...main };
  if (a === null || b === null) {
    // (blanc × coloré : un lapin de couleur, taché de blanc)
    const color = a ?? b;
    return { ...(a === null ? other : main), pattern: 'patches', coat: WHITE, secondary: color, third: color, eye: BROWN_EYE };
  }
  return { ...main, coat: mixColors(main.coat, other.coat, 0.3), secondary: mixColors(main.secondary, other.secondary, 0.5) };
}

// ---------------------------------------------------------------- chevaux

const isWhiteHorse = (r) => luminance(r.coat) > 0.6 && r.pattern !== 'spots' && r.pattern !== 'patches';
/** Couleur du corps d'un cheval (sous les taches d'un appaloosa « léopard » : celle des taches). */
const horseColor = (r) => (r.pattern === 'spots' ? darker(r) : r.coat);
const COLOR_FLAGS = ['dun', 'points', 'roan', 'grey', 'dapple', 'mealy', 'maneCore', 'flea'];
const flagsOf = (r) => Object.fromEntries(COLOR_FLAGS.filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));

function horseRobe({ main, other, genes }) {
  const isDrawn = (r) => r.pattern === 'patches' || r.pattern === 'spots';
  // (taches du second parent : trois petits sur quatre)
  const drawn = [main, genes.luck < 0.75 ? other : null].find((r) => r && isDrawn(r));
  const mate = drawn === main ? other : main;
  if (drawn && drawn.pattern !== mate.pattern) {
    // (pie ou tacheté : le dessin de l'un, la couleur et les crins de l'autre)
    if (isWhiteHorse(mate)) return { ...drawn };
    const color = horseColor(mate);
    const name = mate.colorName;
    if (drawn.pattern === 'patches') {
      return { ...drawn, coat: color, mane: mate.mane, ...flagsOf(mate), colorName: naming(`Pie ${low(name.fr)}`, `${name.en} pinto`) };
    }
    const isBlanket = luminance(drawn.coat) < luminance(drawn.secondary);
    const colors = isBlanket ? { coat: color } : { secondary: color, third: color };
    const drawing = isBlanket ? naming('Couverture', 'blanket') : naming('Léopard', 'leopard');
    return { ...drawn, ...colors, mane: mate.mane, colorName: naming(`${drawing.fr} ${low(name.fr)}`, `${name.en} ${drawing.en}`) };
  }
  // (sinon la robe de l'un, avec les balzanes de l'autre, ou ses crins clairs)
  const socks = main.pattern === 'solid' && other.pattern === 'socks' && !isWhiteHorse(main) && genes.luck < 0.7;
  const robe = { ...main, ...(socks ? { pattern: 'socks', secondary: other.secondary } : {}) };
  const flaxen = other.mane !== undefined && luminance(other.mane) > 0.6 && !isWhiteHorse(other);
  if (flaxen && luminance(main.coat) > 0.13 && luminance(main.coat) < 0.6) robe.mane = mixColors(main.mane, other.mane, 0.7);
  return robe;
}

// ---------------------------------------------------------------- moutons, chèvres, vaches

const DARK_WOOL = 0.35;

/** Tête et pattes de l'un, laine de l'autre (la tête foncée se voit toujours). */
function sheepRobe({ main, other, genes }) {
  if (main.pattern === 'points') return { ...main, coat: other.coat };
  if (other.pattern === 'points') return { ...other, coat: main.coat };
  const [dark, pale] = luminance(main.coat) <= luminance(other.coat) ? [main, other] : [other, main];
  if (luminance(dark.coat) > DARK_WOOL || luminance(pale.coat) <= DARK_WOOL) return { ...main };
  // (mouton noir × mouton blanc : tête foncée, laine blanche ou grise)
  const isGrey = genes.luck >= 0.6;
  return {
    ...dark,
    coat: isGrey ? mixColors(dark.coat, pale.coat, 0.45) : pale.coat,
    colorName: isGrey ? naming('Gris', 'Grey') : naming('Blanc, tête foncée', 'White, dark face'),
  };
}

/** Motif de la chèvre : celui de sa race (goatLook.js) ; ses couleurs tirent vers l'autre. */
function goatRobe({ main, other }) {
  // (col noir : l'avant reste noir, l'arrière prend la couleur claire de l'autre)
  if (main.pattern === 'points') return { ...main, coat: mixColors(main.coat, lighter(other), 0.7) };
  if (main.pattern === 'solid') return { ...main, coat: mixColors(main.coat, other.pattern === 'points' ? other.secondary : other.coat, 0.22) };
  return { ...main, coat: mixColors(main.coat, lighter(other), 0.28) };
}

const PALE_COW = 0.62; // (charolaise : blanc crème)
const isPaleCow = (r) => r.pattern === 'solid' && luminance(r.coat) > PALE_COW;

function cowRobe({ main, other }) {
  const isDiluted = isPaleCow(other);
  if (main.pattern === 'solid') {
    // (une robe unie s'éclaircit avec une race blanche : gris fumé, fauve clair)
    const [base, tint, t] = isPaleCow(main) ? [darker(other), main.coat, 0.5] : [main.coat, isDiluted ? other.coat : darker(other), isDiluted ? 0.42 : 0.2];
    const coat = mixColors(base, tint, t);
    return { ...main, coat, secondary: coat, third: coat };
  }
  // (pie ou tête blanche : taches de la couleur de l'autre)
  const tint = isDiluted ? mixColors(darker(main), other.coat, 0.35) : darker(other);
  return luminance(main.coat) < luminance(main.secondary) ? { ...main, coat: tint } : { ...main, secondary: tint };
}

const RULES = { cat: catRobe, rabbit: rabbitRobe, horse: horseRobe, sheep: sheepRobe, goat: goatRobe, cow: cowRobe };

/** Robe d'un croisé (champs de look) : robes [A, B], genes (drawGenes) ; side : le parent qui donne le dessin. */
export function crossRobe(species, robes, genes, side) {
  const main = robes[side];
  const other = robes[1 - side];
  const rule = RULES[species];
  if (!rule) return { ...main, eye: robes[genes.eyes].eye };
  return rule({ main, other, genes, eyes: robes[genes.eyes] });
}

/** Motifs qu'on voit toujours chez leurs petits (tête blanche de la Hereford). */
const DOMINANT = { cow: ['bicolor'] };

/** Le parent qui donne le dessin de la robe : le tirage, sauf motif dominant ou chat nu (sa peau n'est pas une robe). */
export function coatSide(species, robes, genes, bald = []) {
  const strong = robes.findIndex((r) => DOMINANT[species]?.includes(r.pattern));
  if (strong >= 0) return strong;
  if (bald[0] !== bald[1]) return bald[0] ? 1 : 0;
  return genes.coat;
}
