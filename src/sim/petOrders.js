// Appliquer à l'apparence d'un animal ce que l'enfant demande (« tu as oublié une tache noire sur l'oreille », « plus
// foncé », « un œil bleu ») : règles pures, sans 3D. Les ordres viennent de ses mots (src/sim/markWords.js), de ses
// boutons ou de son doigt (src/ui/petMaker.js). Rien n'est modifié sur place : une nouvelle apparence à chaque fois.

import { colourGap, isWhiteCoat, luminance, mixColors } from './coatColors.js';
import { eyeColours } from './eyeColours.js';
import { colourKey } from './markNames.js';
import { MARK_COLOURS, MARK_ZONES, addMark, isSamePlace, otherSide, removeMarks } from './ownMarks.js';

/** Une couleur nommée prend la nuance qu'il porte déjà, de même nom et à moins que cela (son noir à lui, son roux à lui). */
const OWN_SHADE = 60;
/** Deux nuances d'une même couleur, pour l'enfant qui la nomme. */
const SAME_NAME = 95;
/** Tache presque de la couleur du poil : elle est foncée d'autant pour se voir. */
const TOO_CLOSE = 45;
const DEEPER = 0.4;
/** « Plus clair », « plus foncé » : un pas vers une crème pâle ou un brun presque noir. */
const SHADE_STEP = 0.18;
const PALEST = 0xf0e6d6;
const DARKEST = 0x17110d;
/** Dessins faits d'une nuance de la robe (rayures, rosettes) : ils suivent la couleur qu'on lui donne. */
const TONE_ON_TONE = new Set(['tabby', 'classic', 'ticked', 'rosettes']);
const STRIPE_DEPTH = 0.45;

const isNear = (a, b, gap) => colourGap(a, b) < gap && isWhiteCoat(a) === isWhiteCoat(b);
const toColour = (color) => MARK_COLOURS[color] ?? color;
const isPlain = (look) => look.secondary === look.coat || look.pattern === 'solid';

/** La couleur nommée, dans la nuance de cet animal ; assez loin de son poil pour se voir s'il est uni. */
function paintFor(look, wanted) {
  const isIt = (c) => Number.isInteger(c) && isNear(c, wanted, OWN_SHADE) && colourKey(c) === colourKey(wanted);
  const own = [look.coat, look.secondary, look.third].filter(isIt);
  if (own.length && !isPlain(look)) return own.reduce((best, c) => (colourGap(c, wanted) < colourGap(best, wanted) ? c : best));
  return colourGap(wanted, look.coat) < TOO_CLOSE ? mixColors(wanted, DARKEST, DEEPER) : wanted;
}

const withMarks = (look, marks) => ({ ...look, marks, isOwnCoat: true });

function add(look, { zone, side, color, size, at, isOver }) {
  const before = look.marks ?? [];
  const mark = { zone, side, color: Number.isInteger(color) ? color : paintFor(look, MARK_COLOURS[color]), size, at };
  const marks = addMark(before, mark, { isOver });
  return JSON.stringify(marks) === JSON.stringify(before) ? null : withMarks(look, marks);
}

/** Sans marque à lui à cet endroit : la tache est dans le dessin de sa race, on la couvre de son autre couleur. */
function cover(look, { zone, side, color }) {
  if (color === null && isPlain(look)) return null;
  const isCoatGone = color !== null && isNear(look.coat, toColour(color), SAME_NAME);
  return add(look, { zone, side, color: isCoatGone ? look.secondary : look.coat, size: 'l' });
}

/** « Enlève toutes les taches », « enlève le blanc » : c'est le dessin de sa race qui s'en va, ou cette couleur-là. */
function plain(look, color) {
  const { coat } = look;
  if (color === null) return isPlain(look) ? null : { ...look, pattern: 'solid', secondary: coat, third: coat, white: undefined, isOwnCoat: true };
  const swap = (c) => (Number.isInteger(c) && c !== coat && isNear(c, toColour(color), SAME_NAME) ? coat : c);
  const [secondary, third] = [swap(look.secondary), swap(look.third)];
  return secondary === look.secondary && third === look.third ? null : { ...look, secondary, third, isOwnCoat: true };
}

function remove(look, { zone = null, side = 'both', color = null }) {
  const before = look.marks ?? [];
  const isWanted = (m) => color === null || isNear(m.color, toColour(color), SAME_NAME);
  const colours = [...new Set(before.filter(isWanted).map((m) => m.color))];
  const marks = colours.reduce((list, c) => removeMarks(list, { zone, side, color: c }), before);
  if (marks.length !== before.length || marks.some((m) => !before.includes(m))) return withMarks(look, marks);
  return zone === null ? plain(look, color) : cover(look, { zone, side, color });
}

/** La marque qu'il désigne (de deux l'une sur l'autre, celle du dessus), ou la dernière posée. */
function resize(look, { zone = null, side = 'both', size }) {
  const before = look.marks ?? [];
  const meant = before.filter((m) => isSamePlace(m, { zone, side }));
  const chosen = zone === null ? before.slice(-1) : meant.filter((m, i) => !meant.slice(i + 1).some((over) => isSamePlace(m, over)));
  if (!chosen.some((m) => m.size !== size)) return null;
  return withMarks(look, before.map((m) => (chosen.includes(m) ? { ...m, size } : m)));
}

function coat(look, { color }) {
  const main = toColour(color);
  if (main === look.coat) return null;
  const follow = (c) => (c === look.coat ? main : c);
  const stripes = TONE_ON_TONE.has(look.pattern) ? mixColors(main, DARKEST, STRIPE_DEPTH) : follow(look.secondary);
  return { ...look, coat: main, secondary: stripes, third: look.third === look.secondary ? stripes : follow(look.third), mane: follow(look.mane), isOwnCoat: true };
}

/** Tout le poil d'un pas plus clair ou plus foncé (le blanc reste blanc). */
function shade(look, { by }) {
  const goal = by > 0 ? PALEST : DARKEST;
  const step = (c) => (!Number.isInteger(c) || isWhiteCoat(c) ? c : mixColors(c, goal, SHADE_STEP));
  const next = { ...look, coat: step(look.coat), secondary: step(look.secondary), third: step(look.third), mane: step(look.mane), isOwnCoat: true };
  const isSeen = Math.abs(luminance(next.coat) - luminance(look.coat)) > 0 || next.secondary !== look.secondary;
  return isSeen ? next : null;
}

/** look.eye : l'œil gauche ; look.eye2 : le droit, s'il est d'une autre couleur. */
function eyes(look, { side, color }, species) {
  const wanted = eyeColours(species)?.[color];
  if (wanted === undefined) return null;
  const left = side === 'right' ? look.eye : wanted;
  const right = side === 'left' ? look.eye2 ?? look.eye : wanted;
  if (left === look.eye && right === (look.eye2 ?? look.eye)) return null;
  const next = { ...look, eye: left, isOwnCoat: true };
  delete next.eye2;
  return right === left ? next : { ...next, eye2: right };
}

const DO = { add, remove, resize, coat, shade, eyes };

/** Un doigt posé là : une tache à cet endroit ; une oreille, un œil, un bout de patte se colorent en entier. */
export function touchOrder({ zone, side, at }, { color, size }) {
  const isWhole = MARK_ZONES[zone].isWhole && size !== 's';
  return { do: 'add', zone, side, color, size, ...(isWhole ? {} : { at }) };
}

/** « une oreille » : celle qu'on voit ; « … et une oreille blanche » : la deuxième est celle qui reste. */
function whichSide({ side }, seenSide, usedSides) {
  if (side !== 'one') return side;
  const other = otherSide(seenSide);
  return usedSides.includes(seenSide) && !usedSides.includes(other) ? other : seenSide;
}

/**
 * Applique les ordres d'une phrase, l'un après l'autre. « une oreille » sans dire laquelle (side 'one') : celle qu'on voit
 * (seenSide). Renvoie { look, done, missed } : la nouvelle apparence, les ordres suivis (side dit lequel ; isGuess :
 * l'autre côté était possible ; isBody : c'est le poil ou les yeux qui ont changé, pas ses taches) et ceux qui n'ont rien
 * changé.
 */
export function applyOrders(look, orders, { species, seenSide = 'left' }) {
  const result = { look, done: [], missed: [] };
  const said = [];
  for (const raw of orders) {
    const isGuess = raw.side === 'one';
    const alike = said.filter((o) => o.do === raw.do && o.zone === raw.zone);
    const order = isGuess ? { ...raw, side: whichSide(raw, seenSide, alike.map((o) => o.side)) } : raw;
    const next = DO[order.do]?.(result.look, { ...order, isOver: alike.length > 0 }, species) ?? null;
    said.push(order);
    if (next) {
      result.done.push({ ...order, isGuess, isBody: next.marks === result.look.marks });
      result.look = next;
    } else result.missed.push(order);
  }
  return result;
}
