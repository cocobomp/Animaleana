// Des réponses du modèle à questions fermées (des probabilités) aux marques et aux yeux de l'animal. Un modèle se trompe
// souvent de gauche et de droite : celui-ci dit seulement où il voit la tache sur l'image, et où va la tête ; le côté de
// l'animal (son côté à lui) est calculé ici.

import { MARK_COLOURS, addMark, otherSide } from '../../../src/sim/ownMarks.js';
import { SPOTS, SPOT_COLOURS, TOPICS } from './mark-topics.js';

/** Le jeu en reçoit huit au plus : les plus sûres. */
const MAX_FOUND = 8;
/** Une marque fausse gêne plus qu'une marque oubliée : en dessous, on se tait. */
const SURE = 0.7;
/** Une liste passe tout près des yeux : elle ne fait pas une tache autour. Un œil de sa couleur demande d'être plus sûr. */
const SURE_BY_BLAZE = 0.85;
/** Les deux oreilles vont d'habitude ensemble : quand l'une est sûre, il suffit que l'autre soit probable. */
const LIKELY_TWIN = 0.4;
/** Un endroit n'a qu'une couleur. Si une autre la suit de plus près que cela, on ne sait pas laquelle : on se tait. */
const CLEAR_LEAD = 0.15;
/** Un pied au moins est marqué, sans savoir si c'est un ou deux : une chaussette va d'habitude par deux. */
const SURE_FEET = 0.9;
/** Tête vraiment de profil : un seul côté se voit, celui où va le nez. */
const PROFILE = 0.7;
const HALF = 0.5;
/** De la plus grande à la plus petite : la dernière est peinte par-dessus les autres. */
const ORDER = [
  'head', 'neck', 'chest', 'back', 'rump', 'side', 'shoulder', 'tail', 'hindleg', 'foreleg',
  'ear', 'eye', 'forehead', 'blaze', 'muzzle', 'hindpaw', 'forepaw', 'tailTip',
];
/** Parties du flanc : on ne voit que celui du côté de la tête. Sa couleur principale, elle, va des deux côtés. */
const ON_FLANK = new Set(['side', 'shoulder']);
/** Une marque qui en couvre une autre de la même couleur. */
const COVERS = { head: ['ear', 'eye', 'forehead', 'blaze', 'muzzle'], foreleg: ['forepaw'], hindleg: ['hindpaw'], tail: ['tailTip'] };
const EYE_COLOURS = ['blue', 'green', 'yellow', 'orange', 'brown'];
/** Couleurs possibles d'une petite tache sur un animal clair (les mêmes que dans la question). */
const SPOT_KEYS = Object.keys(SPOT_COLOURS);

const chance = (answer, option) => {
  const p = answer?.probabilities?.[option];
  return Number.isFinite(p) ? p : 0;
};
const bigger = (answer) => (chance(answer, 'left') >= chance(answer, 'right') ? 'left' : 'right');

/** Pour une couleur : { place : { p, size } }. Les réponses qui disent la même partie s'ajoutent ; la plus sûre dit la taille. */
function tally(answers, name, topics) {
  const found = {};
  for (const [id, { options }] of Object.entries(topics)) {
    for (const [key, [, places]] of Object.entries(options)) {
      const p = chance(answers[`${id}.${name}`], key);
      for (const [place, size] of Object.entries(places)) {
        const { p: before = 0, best = 0, size: old = size } = found[place] ?? {};
        found[place] = { p: before + p, best: Math.max(best, p), size: p > best ? size : old };
      }
    }
  }
  return found;
}

/** À chaque endroit, il ne reste que la couleur la plus sûre, si elle devance nettement les autres. */
function settle(tallies) {
  const bestRival = (place, own) => Math.max(0, ...tallies.filter((found) => found !== own).map((found) => found[place].p));
  return tallies.map((found) => Object.fromEntries(
    Object.entries(found).map(([place, mark]) => [place, mark.p - bestRival(place, found) >= CLEAR_LEAD ? mark : { ...mark, p: 0 }]),
  ));
}

const isProfile = (faces) => chance(faces, bigger(faces)) >= PROFILE;

/** Le côté de l'animal d'une oreille ou d'un œil vu à cette place de l'image. De face, la gauche de l'image est sa droite. */
function headSide(place, faces) {
  if (isProfile(faces)) return bigger(faces);
  return chance(faces, 'away') > HALF ? place : otherSide(place);
}

/** Le côté du corps qu'on voit : celui où est la tête. null : il est face à nous (ou de dos), on ne sait pas. */
function bodySide({ headAt }) {
  const side = bigger(headAt);
  return chance(headAt, side) >= HALF ? side : null;
}

/** Une oreille, un œil : les deux, ou celui dont on est sûr. De profil, une liste touche l'œil : elle n'en fait pas une tache. */
function onHead(zone, found, { faces }) {
  const isByBlaze = zone === 'eye' && found.blaze?.p >= SURE;
  if (isByBlaze && isProfile(faces)) return null;
  const least = isByBlaze ? SURE_BY_BLAZE : SURE;
  const [left, right] = [found[`${zone}.left`], found[`${zone}.right`]];
  const [low, high] = left.p <= right.p ? [left, right] : [right, left];
  if (high.p < least) return null;
  const isBoth = low.p >= (zone === 'ear' ? LIKELY_TWIN : least);
  return { ...high, side: isBoth ? 'both' : headSide(high === left ? 'left' : 'right', faces) };
}

/** Une chaussette : aux deux pieds, ou à un seul (celui du côté qu'on voit) si on en est sûr. */
function onFeet(zone, found, answers) {
  const [both, one] = [found[zone], found[`${zone}.one`]];
  if (one.p >= SURE) return { ...one, side: bodySide(answers) };
  return both.p >= SURE || both.p + one.p >= SURE_FEET ? { ...both, p: both.p + one.p, side: 'both' } : null;
}

/** { side, p, size } d'une partie du corps marquée, ou null si on n'en est pas sûr. side null : on ne sait pas de quel côté. */
function seenOn(zone, { found, isMain }, answers) {
  if (found[`${zone}.left`]) return onHead(zone, found, answers);
  if (found[`${zone}.one`]) return onFeet(zone, found, answers);
  const mark = found[zone];
  if (!mark || mark.p < SURE) return null;
  return { ...mark, side: ON_FLANK.has(zone) && !isMain ? bodySide(answers) : 'both' };
}

/** Une petite tache vue à la fois sur le dos et sur le flanc : c'est la même, on garde l'endroit le plus sûr. */
function onlyOnce(list) {
  const [first, twin] = list.filter(({ mark }) => mark.size === 's' && ['back', 'side'].includes(mark.zone)).sort((a, b) => b.p - a.p);
  return first && twin ? list.filter((m) => m !== twin) : list;
}

/** Les marques d'une couleur, les plus grandes d'abord : [{ p, mark }]. found : où elle est (tally). */
function marksOf({ color, isMain }, found, answers) {
  const list = ORDER.flatMap((zone) => {
    const seen = seenOn(zone, { found, isMain }, answers);
    return seen?.side ? [{ p: seen.p, mark: { zone, side: seen.side, color, size: seen.size } }] : [];
  });
  const covered = new Set(list.flatMap(({ mark }) => COVERS[mark.zone] ?? []));
  return onlyOnce(list.filter(({ mark }) => !covered.has(mark.zone)));
}

/** La couleur de la petite tache d'un animal uni : sombre ou orange s'il est clair, blanche s'il est foncé. */
function spotColour({ spotColour: answer }) {
  const seen = SPOT_KEYS.reduce((a, b) => (chance(answer, a) >= chance(answer, b) ? a : b));
  return { name: 'spot', color: MARK_COLOURS[answer ? seen : 'white'] };
}

/** Les marques trouvées : 0 à 8 { zone, side, color, size }. palette : le fond de la robe, puis les couleurs des marques. */
export function readMarks(answers, palette) {
  const isPlain = palette.length === 1;
  const colours = isPlain ? [spotColour(answers)] : palette.slice(1);
  const tallies = settle(colours.map(({ name }) => tally(answers, name, isPlain ? SPOTS : TOPICS)));
  const all = colours.flatMap((colour, i) => marksOf(colour, tallies[i], answers));
  const best = new Set([...all].sort((a, b) => b.p - a.p).slice(0, MAX_FOUND));
  const rank = ({ mark }) => ORDER.indexOf(mark.zone);
  return all.filter((m) => best.has(m)).sort((a, b) => rank(a) - rank(b)).reduce((marks, { mark }) => addMark(marks, mark), []);
}

/**
 * La couleur d'un œil, ou null si on ne le voit pas nettement. La lumière mélange le vert, le jaune, l'orange et le brun :
 * p dit seulement s'il est bleu, ou de l'une de ces couleurs.
 */
function irisAt(answer) {
  const key = EYE_COLOURS.reduce((a, b) => (chance(answer, a) >= chance(answer, b) ? a : b));
  const alike = key === 'blue' ? ['blue'] : EYE_COLOURS.filter((colour) => colour !== 'blue');
  const p = alike.reduce((sum, colour) => sum + chance(answer, colour), 0);
  return p >= HALF ? { key, p, best: chance(answer, key) } : null;
}

/**
 * Les yeux : { left, right } (ses côtés à lui), ou null si on ne les voit pas nettement. Deux couleurs seulement si l'un
 * est bleu et pas l'autre (des yeux vairons) ; sinon, la mieux vue pour les deux.
 */
export function readEyes(answers) {
  const [onLeft, onRight] = ['left', 'right'].map((place) => irisAt(answers[`iris.${place}`]));
  const seen = [onLeft, onRight].filter(Boolean).sort((a, b) => b.best - a.best);
  if (!seen.length) return null;
  const isOdd = seen.length === 2 && seen.filter((eye) => eye.key === 'blue').length === 1;
  return isOdd ? { left: onRight.key, right: onLeft.key } : { left: seen[0].key, right: seen[0].key };
}
