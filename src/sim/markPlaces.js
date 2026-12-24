// Les mots qui disent où : l'endroit du corps, le côté, devant ou derrière, le bout, « l'autre »… Chacun complète l'endroit déjà
// nommé, ou en ajoute un. (src/sim/markHeads.js)

import { endNot, forgetArticle, hasSides, isLeg, lastHead, lastZone, push, pushAgain, pushOther, readNewSentence, upcoming } from './markReading.js';

/** « le bout de la queue », « le bout de l'oreille » : un autre endroit que le mot tout seul, ou une petite tache. */
const TIPS = { tail: { zone: 'tailTip' }, leg: { zone: 'paw' }, ear: { isSmallTip: true } };
const BETWEEN = { eye: 'forehead', ear: 'forehead', leg: 'chest' };
/** « une chaussette à la patte droite », « une liste sur le nez » : la marque fait partie d'un endroit plus grand. */
const WITHIN = { paw: ['leg'], blaze: ['muzzle', 'forehead', 'head'], muzzle: ['head'], forehead: ['head'] };

/** « oreille gauche », « left ear » ; tout seul, c'est le même endroit de ce côté (« … et la droite »). */
function readSide(state, { side, isEnglish }) {
  const zone = lastZone(state);
  const isBefore = isEnglish || upcoming(state)?.kind === 'of'; // « left ear », « le côté gauche de la tête »
  const isAhead = isBefore && upcoming(state, ['end', 'size', 'colour', 'article', 'of'])?.kind === 'zone';
  const isItsOwn = zone && (hasSides(zone) || lastHead(state) === zone); // « la fesse gauche » : ce n'est pas le côté de la suite
  if (isAhead || !isItsOwn) state.next.side = side;
  else if (state.isZoneApart || (zone.side && !zone.isGuess)) pushAgain(state, { side });
  else zone.side = side;
}

/** « l'autre oreille », « une autre tache », ou « l'autre » tout seul. */
function readOther(state, token) {
  const after = upcoming(state, ['article', 'size', 'colour'])?.kind;
  const zone = lastZone(state);
  const isMany = state.next.isMany ?? token.isMany;
  if (['zone', 'end', 'side'].includes(after)) state.next.isOther = true;
  else if (['mark', 'on'].includes(after)) Object.assign(state.next, { hasMark: true, isSame: true });
  else if (zone && hasSides(zone)) pushOther(state, isMany);
}

/** « patte avant », « front leg » ; tout seul, c'est une autre patte (« … et arrière »). */
function readEnd(state, { end }) {
  const zone = lastZone(state);
  const after = upcoming(state, ['side', 'size', 'colour', 'article']);
  if (state.next.isAt) forgetArticle(state.next); // « … et blanches à l'arrière » : les deux pattes
  if (!zone || (after?.isEnglish && isLeg(after))) state.next.end = end;
  else if (state.isZoneApart || (zone.end && !zone.isGuess)) pushAgain(state, { end });
  else zone.end = end;
}

/** « le bout de la queue », « tail tip » ; tout seul, celui du dernier endroit (« la queue est blanche au bout »). */
function readTip(state, { isEnglish, isMany }) {
  const { tokens, at } = state;
  const after = upcoming(state, ['article', 'of', 'side', 'size', 'colour', ...(isEnglish ? ['on'] : [])]); // « the tip on his tail »
  const between = tokens.slice(at + 1, tokens.indexOf(after)).map(({ kind }) => kind);
  const named = lastZone(state);
  const tip = TIPS[named?.zone];
  forgetArticle(state.next);
  if (after?.kind === 'zone' && (between.includes('of') || !between.includes('colour'))) state.isTip = true;
  // « ear tips », « sa queue a le bout blanc »
  else if (tip && lastHead(state) === named) Object.assign(named, tip, { isMany: named.isMany || isMany });
  else if (tip) pushAgain(state, { side: named.side, ...tip });
}

/** « de l'autre côté », « des deux côtés » : les côtés du dernier endroit, et non le flanc. */
function readSideWord(state) {
  const { isOther, isMany } = state.next;
  const zone = lastZone(state);
  if (zone?.side && !hasSides(zone)) return true; // « le côté gauche de la tête est noir et le côté droit… » : toujours la tête
  if (!zone || !hasSides(zone) || (state.isZoneApart && !isOther)) return !!isOther;
  if (isOther) pushAgain(state, { isOther, isMany: false });
  else if (isMany) zone.isMany = true;
  return true;
}

const isInside = (inner, outer) => !!WITHIN[inner.zone]?.includes(outer.zone);

/** « une balzane à la patte droite », « une étoile sur la joue », « sa patte a une balzane » : un seul endroit, le plus précis. */
function placeMarking(state, token) {
  const { heads, next, isZoneApart } = state;
  const named = lastZone(state);
  if (!named || isZoneApart || (next.hasMark && !named.isMarking)) return false; // « … une tache sur la tête » : une autre
  const since = heads.slice(heads.indexOf(named) + 1); // au plus sa couleur, et pas une autre tache
  const isApart = ({ hasMark, isClause, isRemoved }) => hasMark || isClause || !!isRemoved !== !!named.isRemoved;
  if (since.length > 1 || since.some(isApart)) return false;
  const isInner = isInside(named, token);
  const isEnd = next.isAt && !!token.end; // « des pattes blanches à l'arrière »
  // « une balzane patte avant droite » ; mais « liste blanche, museau noir »
  const isShort = named.isMarking && isInner && !next.hasArticle && upcoming(state, ['side', 'end', 'tone'])?.kind !== 'colour';
  const isLinked = next.isOn || next.isOf || next.isAround || isShort;
  const isPlaced = !named.isOn && isLinked && (isEnd || isInner || named.isMarking);
  const isOwned = token.isMarking && (since[0] ?? next).isHas;
  if (!isPlaced && !isOwned) return false;
  const isKept = isInner || ((isEnd || isOwned) && !isInside(token, named)); // « sa joue a une étoile »
  Object.assign(named, {
    zone: isKept ? named.zone : token.zone,
    end: named.end ?? token.end ?? next.end,
    side: named.side ?? next.side,
    isMany: named.isMany || token.isMany,
  });
  if (isPlaced) { // « une étoile blanche sur le front » se lit comme « une tache blanche sur le front »
    since.forEach((colour) => { colour.hasMark = true; });
    named.isOn = true;
    heads.push(...heads.splice(heads.indexOf(named), 1));
  }
  Object.assign(state, { next: {}, isTip: false });
  return true;
}

/** « sur la joue près de l'œil », « sur la tête entre les oreilles » : la même tache, déjà placée. */
function skipNearby(state) {
  const { next, isZoneApart } = state;
  const named = lastZone(state);
  const isFurther = next.isUpTo && (named?.isOn || named?.isOf); // « du dos jusqu'à la queue » : les deux
  if (isZoneApart || !named || isFurther || !(next.isNear || next.isBetween)) return false;
  Object.assign(state, { next: {}, isTip: false });
  return true;
}

/** « deux pattes blanches et deux pattes noires », « une oreille noire et une oreille blanche » : d'autres, pas les mêmes. */
function readSecondOnes(state, token) {
  const { next, isTip } = state;
  const isCounted = next.count || next.isNew;
  const isExact = isTip || token.end || next.end || upcoming(state, ['of'])?.kind === 'end'; // « … et une patte arrière noire »
  if (!isCounted || isExact || lastZone(state)?.zone !== token.zone) return false;
  pushOther(state, next.isMany ?? token.isMany);
  return true;
}

function readZone(state, token) {
  if (skipNearby(state) || (token.isSideWord && readSideWord(state)) || placeMarking(state, token) || readSecondOnes(state, token)) return;
  readNewSentence(state);
  const { next, scope } = state;
  const previous = state.heads.at(-1);
  if (previous?.kind === 'zone' && !scope?.isNone && !next.isAnd) endNot(state); // « pas l'oreille gauche l'oreille droite »
  const isTip = state.isTip || (next.isOf && !next.hasMark && previous?.isTip); // « le bout des pattes et de la queue »
  const zone = (next.isBetween && BETWEEN[token.zone]) || token.zone;
  const { end = next.end, isAround = next.isAround, isMarking, isEnglish } = token;
  const isMany = next.isMany ?? token.isMany;
  const before = lastHead(state);
  const side = next.side ?? (before?.kind === 'colour' ? before.side : undefined); // « left black ear »
  const isWhole = !isMany && next.isWhole; // « all the paws » : chacune, pas une patte tout entière
  push(state, { kind: 'zone', zone, end, side, isTip, isAround, isMarking, isEnglish, isMany, isWhole, ...(isTip ? TIPS[zone] : {}) });
  state.isTip = false;
}

/** Ce qu'on fait de chaque genre de mot qui dit où. */
export const PLACE_READERS = { side: readSide, other: readOther, end: readEnd, tip: readTip, zone: readZone };
