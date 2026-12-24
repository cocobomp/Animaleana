// Les couleurs d'un animal, en mots du jeu (MARK_COLOURS, src/sim/ownMarks.js) : d'abord le fond de sa robe, puis les
// autres, celles de ses marques. Elles viennent de la première réponse : sa robe en quelques mots, et ses deux teintes.

import { colourGap } from '../../../src/sim/coatColors.js';
import { MARK_COLOURS } from '../../../src/sim/ownMarks.js';
import { photoLook, readFinding } from '../../../src/sim/photoPet.js';

const NAMES = Object.keys(MARK_COLOURS);
/** Deux couleurs d'une même famille se confondent sur une photo : elles n'en font qu'une. */
const FAMILY = {
  black: 'dark', darkGrey: 'dark', chocolate: 'dark', brown: 'warm', red: 'warm', tan: 'warm', gold: 'warm',
  white: 'pale', cream: 'pale', lightGrey: 'pale', grey: 'grey',
};
/** Un roux ou un gris change beaucoup d'un animal à l'autre : la marque prend la teinte lue sur la photo, la plus proche. */
const HAS_OWN_SHADE = new Set(['warm', 'grey']);
/** Les mots d'une robe et leurs couleurs. L'ordre compte : « dark brown » avant « brown ». */
const WORDS = [
  [/\btort(oiseshell|ie)/g, ['black', 'red']], [/\bcalico/g, ['white', 'black', 'red']], [/\btri-?colou?r/g, ['black', 'white', 'tan']],
  [/\b(dark brown|chocolate|liver)/g, ['chocolate']], [/\bblack/g, ['black']], [/\bwhite/g, ['white']], [/\b(cream|ivory)/g, ['cream']],
  [/\b(orange|ginger|red|rust|chestnut|copper|mahogany|sorrel)/g, ['red']], [/\b(brown|bay|brindle|sable|cinnamon)/g, ['brown']],
  [/\b(tan|fawn|beige|buff|sand|caramel|apricot|dun)/g, ['tan']], [/\b(gold|yellow|palomino|blond|lemon)/g, ['gold']],
  [/\b(gr[ae]y|silver|blue|lilac|merle)/g, ['grey']],
];
/** Une robe rayée ou marbrée mêle ces familles sur tout le corps : elles n'y font qu'une couleur, jamais des marques. */
const BLENDS = [
  [/\b(tabby|striped?|stripes|striping|tiger|mackerel|brindle|sable|agouti|ticked)\b/, ['dark', 'warm', 'grey']],
  [/\b(merle|dappled?|roan)\b/, ['dark', 'grey']],
];
/** Au-delà, une photo coûterait trop de questions. */
const MAX_COLOURS = 3;
/** Une teinte plus proche du fond que cela ne s'y verrait pas. */
const VISIBLE_GAP = 60;

const readHex = (s) => (/^#[0-9a-f]{6}$/i.test(s ?? '') ? parseInt(s.slice(1), 16) : null);
const closest = (list, colour, toColour) => list.reduce((a, b) => (colourGap(toColour(a), colour) <= colourGap(toColour(b), colour) ? a : b));
const nameOf = (colour) => closest(NAMES, colour, (name) => MARK_COLOURS[name]);
const wordsOf = (who) => String(who.coat ?? '').toLowerCase();

/** Les couleurs dites dans « white with black patches ». */
function namesIn(coat) {
  let rest = coat;
  return WORDS.flatMap(([word, names]) => {
    const next = rest.replace(word, ' ');
    const isSaid = next !== rest;
    rest = next;
    return isSaid ? names : [];
  });
}

const toColour = ({ color }) => color;

/** Les couleurs de l'animal, une par famille : celles que la robe nomme, sinon ses deux teintes. */
function ownColours(who) {
  const shades = [who.main, who.second].map(readHex).filter((c) => c !== null);
  const said = namesIn(wordsOf(who));
  const names = said.length ? said : shades.map(nameOf);
  return names.filter((name, i) => names.findIndex((n) => FAMILY[n] === FAMILY[name]) === i).map((name) => {
    const alike = HAS_OWN_SHADE.has(FAMILY[name]) ? shades.filter((c) => FAMILY[nameOf(c)] === FAMILY[name]) : [];
    return { name, color: alike.length ? closest(alike, MARK_COLOURS[name], (c) => c) : MARK_COLOURS[name] };
  });
}

/** Des teintes mêlées (« grey tabby with black stripes »), on garde celle qui ressemble le plus à la teinte principale. */
function unblend(own, who, main) {
  const blended = BLENDS.flatMap(([word, families]) => (word.test(wordsOf(who)) ? families : []));
  const mixed = own.filter(({ name }) => blended.includes(FAMILY[name]));
  if (mixed.length < 2) return own;
  const kept = closest(mixed, main, toColour);
  return own.filter((colour) => colour === kept || !mixed.includes(colour));
}

/** La couleur de fond de la robe que le jeu va peindre (celle du catalogue, à ses teintes) : les marques iront dessus. */
const groundOf = (found) => photoLook({ ...readFinding({ ...found, breed2: null }), seed: 0, hasSpots: true }).coat;

/**
 * [{ name, color, isMain }, …] : le fond (toujours), puis les autres couleurs (deux au plus) ; une seule par famille.
 * isMain : la couleur principale de l'animal (ce n'est pas toujours le fond de la robe que le jeu lui a trouvée).
 */
export function coatPalette(who, found) {
  const robe = groundOf(found);
  const main = readHex(who.main) ?? robe;
  const own = unblend(ownColours(who), who, main);
  if (!own.length) return [{ name: nameOf(robe), color: robe, isMain: true }];
  const ground = closest(own, robe, toColour);
  const others = own.filter(({ color }) => colourGap(color, ground.color) > VISIBLE_GAP);
  return [ground, ...others].slice(0, MAX_COLOURS).map((colour) => ({ ...colour, isMain: colour === closest(own, main, toColour) }));
}
