// Les mots qui disent où : l'endroit du corps, le côté, devant ou derrière, le bout, « l'autre »… Chacun complète l'endroit déjà
// nommé, ou en ajoute un. (src/sim/markHeads.js)

import {
  endNot, face, forgetArticle, hasSides, isHalf, isLeg, lastHead, lastLeg, lastZone, push, pushAgain, pushOther, readNewSentence, upcoming,
} from './markReading.js';
import { otherSide } from './ownMarks.js';

/** « le bout de la queue », « le bout de l'oreille » : un autre endroit que le mot tout seul, ou une petite tache. */
const TIPS = { tail: { zone: 'tailTip' }, leg: { zone: 'paw' }, ear: { isSmallTip: true } };
const BETWEEN = { eye: 'forehead', ear: 'forehead', leg: 'chest' };
/** « une chaussette à la patte droite », « une liste sur le nez » : la marque fait partie d'un endroit plus grand. */
const WITHIN = { paw: ['leg'], blaze: ['muzzle', 'forehead', 'head'], muzzle: ['head'], forehead: ['head'] };

/** « une oreille noire, la droite », « one white foot, the back left » : laquelle, et non une de plus. */
function isPrecision(state) {
  const { next, heads } = state;
  const after = upcoming(state, ['side', 'end', 'article'])?.kind;
  return !next.isAnd && !next.isCut && !heads.at(-1).isAnd && ['stop', 'subject', 'put', 'forgot', undefined].includes(after); // mais « … sauf la droite »
}

/** « oreille gauche », « left ear » ; tout seul, c'est le même endroit de ce côté (« … et la droite »). */
function readSide(state, { side, isEnglish, isHalf: isOneHalf }) {
  const zone = lastZone(state);
  if (isOneHalf && zone && !zone.side) { // « la tête noire d'un côté, blanche de l'autre »
    pushAgain(state, { side, isOneHalf });
    return;
  }
  const isBefore = isEnglish || upcoming(state)?.kind === 'of'; // « left ear », « le côté gauche de la tête »
  const isAhead = isBefore && upcoming(state, ['end', 'size', 'colour', 'article', 'of'])?.kind === 'zone';
  const isItsOwn = zone && (hasSides(zone) || lastHead(state) === zone); // « la fesse gauche » : ce n'est pas le côté de la suite
  const isSame = !!state.scope === !!zone?.isRemoved; // « l'autre oreille, pas la gauche »
  if (isAhead || !isItsOwn) state.next.side = side;
  else if ((state.isZoneApart && !isPrecision(state)) || !isSame || (zone.side && !zone.isGuess)) pushAgain(state, { side });
  else {
    zone.side = side;
    // « une balzane au postérieur droit et une au gauche » : au postérieur gauche
    if (state.tokens[state.at - 1]?.typed === 'au' && isLeg(zone)) zone.end ??= state.heads.filter((head) => head.end && isLeg(head)).at(-1)?.end;
  }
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
  const zone = lastLeg(state);
  const after = upcoming(state, ['side', 'size', 'colour', 'article']);
  if (state.next.isAt) forgetArticle(state.next); // « … et blanches à l'arrière » : les deux pattes
  if (!zone || (after?.isEnglish && isLeg(after))) state.next.end = end;
  else if ((state.isZoneApart && !isPrecision(state) && (!zone.isGuess || state.next.isAnd)) || (zone.end && !zone.isGuess)) pushAgain(state, { end }, zone);
  else {
    if (zone.isGuess && zone.end !== end) zone.side = otherSide(zone.side); // « l'autre patte, celle de derrière » : du même côté
    zone.end = end;
  }
}

/** « le bout de la queue », « tail tip » ; tout seul, celui du dernier endroit (« la queue est blanche au bout »). */
function readTip(state, { isEnglish, isMany }) {
  const { tokens, at } = state;
  const after = upcoming(state, ['article', 'of', 'side', 'size', 'colour', ...(isEnglish ? ['on'] : [])]); // « the tip on his tail »
  const between = tokens.slice(at + 1, tokens.indexOf(after)).map(({ kind }) => kind);
  const named = lastZone(state);
  const tip = TIPS[named?.zone];
  const isOnly = !state.heads.at(-1)?.isRemoved && [at - 2, at - 1].some((i) => tokens[i]?.kind === 'only'); // « … noire, mais juste le bout »
  const isThere = state.next.isOn && lastHead(state)?.kind === 'colour' && state.heads.at(-2) === named && after?.kind !== 'colour'; // « … noire au bout »
  forgetArticle(state.next);
  if (after?.kind === 'zone' && (between.includes('of') || !between.includes('colour'))) state.isTip = true;
  // « ear tips », « sa queue a le bout blanc », « les trois autres, juste le bout »
  else if (tip && (lastHead(state) === named || isOnly || isThere)) {
    if (named.isGuess) state.heads.slice(-2).filter((head) => head.isGuess).forEach((head) => Object.assign(head, tip));
    Object.assign(named, tip, { isMany: named.isMany || isMany });
  }
  else if (tip) pushAgain(state, { side: named.side, ...tip });
}

/** « de l'autre côté », « des deux côtés » : les côtés du dernier endroit, et non le flanc. */
function readSideWord(state) {
  const { isOther, isMany, side } = state.next;
  const zone = lastZone(state);
  if (zone?.isReminder && hasSides(zone) && !isOther && !state.tokens.some(({ kind }) => kind === 'colour')) {
    pushAgain(state, { side, isMany }); // « swap it to the right side »
    return true;
  }
  if (zone?.side && (isHalf(zone) || !hasSides(zone))) { // « le côté gauche de la tête est noir et le côté droit… » : toujours la tête
    if (side && isHalf(zone)) pushAgain(state, { side });
    return true;
  }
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
  if (named.isMarking && token.isMarking && next.isNew && named.zone !== token.zone) return false; // « une étoile prolongée d'une liste » : les deux
  const since = heads.slice(heads.indexOf(named) + 1); // au plus sa couleur, et pas une autre tache
  const isApart = ({ hasMark, isClause, isRemoved }) => hasMark || isClause || !!isRemoved !== !!named.isRemoved;
  if (since.length > 1 || since.some(isApart)) return false;
  const isInner = isInside(named, token);
  const isEnd = next.isAt && !!token.end; // « des pattes blanches à l'arrière »
  // « une balzane patte avant droite » ; mais « liste blanche, museau noir »
  const isShort = named.isMarking && isInner && !next.hasArticle && upcoming(state, ['side', 'end', 'tone'])?.kind !== 'colour';
  const isLinked = next.isOn || next.isOf || next.isAround || isShort;
  const isPlaced = !named.isOn && isLinked && (isEnd || isInner || named.isMarking);
  const isNext = !since.length && !next.hasArticle && !next.isAnd && isInside(token, named); // « postérieur gauche balzané »
  const isOwned = token.isMarking && !named.isMarking && (isNext || (since[0] ?? next).isHas);
  if (!isPlaced && !isOwned) return false;
  const isKept = isInner || ((isEnd || isOwned) && !isInside(token, named)); // « sa joue a une étoile »
  Object.assign(named, {
    zone: isKept ? named.zone : token.zone,
    end: named.end ?? token.end ?? next.end,
    side: named.side ?? next.side,
    size: named.size ?? next.size ?? token.size,
    isMany: named.isMany || next.isMany || token.isMany, // « une chaussette à chaque patte »
    usual: named.usual ?? token.usual,
    isMarking: named.isMarking || token.isMarking,
    isOnly: named.isOnly || next.isOnly, // « ses chaussettes sont seulement derrière »
    isSettled: !since.length,
  });
  if (next.isOther) face(state, named); // « the sock is on the wrong foot »
  if (isPlaced) { // « avec une étoile blanche sur le front » se lit comme « avec une tache blanche sur le front »
    const { isAnd, isWith, isCut, isBut } = named;
    since.forEach((colour) => Object.assign(colour, { hasMark: true, isAnd, isWith, isCut, isBut }));
    if (since.length) Object.assign(named, { isAnd: false, isWith: false, isCut: false, isBut: false });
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
  named.isPlaced = true; // « une liste jusqu'au nez » : c'est bien sa liste
  Object.assign(state, { next: {}, isTip: false });
  return true;
}

/** « deux pattes blanches et deux pattes noires », « une oreille noire et une oreille blanche » : d'autres, pas les mêmes. */
function readSecondOnes(state, token) {
  const { next, isTip } = state;
  const isMany = next.isMany ?? token.isMany;
  const isCounted = next.count || next.isNew || (next.isOther && isMany); // « les autres pattes »
  const isExact = isTip || token.end || next.end || upcoming(state, ['of'])?.kind === 'end'; // « … et une patte arrière noire »
  const before = lastZone(state);
  if (!isCounted || isExact || next.isBetween || state.scope?.isShort || before?.isReminder || before?.zone !== token.zone) return false;
  pushOther(state, isMany);
  return true;
}

/** Du menton au ventre, de la tête à la queue : ce qu'une longue tache traverse. */
const LONG_WAYS = [['chin', 'chest', 'belly'], ['neck', 'chest', 'belly'], ['head', 'neck', 'back', 'tail']];

/** « du menton jusqu'au ventre » : le poitrail aussi. */
function fillBetween({ heads }) {
  const [from, to] = heads.slice(-2);
  if (from.kind !== 'zone' || !(to.isUpTo || (from.isOf && to.isAt))) return; // « de la tête à la queue »
  const way = LONG_WAYS.find((zones) => zones.includes(from.zone) && zones.includes(to.zone)) ?? [];
  const [first, last] = [from, to].map(({ zone }) => way.indexOf(zone)).sort((a, b) => a - b);
  heads.splice(-1, 0, ...way.slice(first + 1, last).map((zone) => ({ kind: 'zone', zone, isAnd: true })));
}

/** « une balzane jusqu'au genou », « elle monte jusqu'au jarret » : sa hauteur, et non une autre patte. */
function readHeight(state, { isJoint }) {
  const paw = lastZone(state);
  const isToo = state.isHeight && state.next.isAnd; // « jusqu'aux genoux et aux jarrets »
  const isTold = (paw?.isReminder || isLeg({ ...paw })) && !state.heads.slice(state.heads.indexOf(paw) + 1).some(({ isApart }) => isApart);
  const isBelow = state.next.isNear || state.tokens.slice(0, state.at).some(({ typed }) => typed === 'from'); // « brown from the knee down », « sous le genou »
  if (!isJoint || !(state.next.isUpTo || isBelow || isToo) || !isTold) return false;
  const isHigher = paw.hasArticle && !paw.isNew && !paw.isMany; // « la balzane » : celle qu'il a déjà
  if (paw.isReminder) push(state, { kind: 'bare', size: 'l', isCompared: true });
  else if (paw.zone === 'paw') Object.assign(paw, { size: 'l', isCompared: isHigher });
  Object.assign(state, { next: {}, isTip: false, isHeight: true });
  return true;
}

/** « la patte droite juste au sabot » : la patte droite, au bout. */
function narrowLeg(state, { zone, isMarking }) {
  const named = lastHead(state);
  if (zone !== 'paw' || isMarking || !state.next.isOnly || named?.zone !== 'leg') return false;
  named.zone = zone;
  state.next = {};
  return true;
}

function readZone(state, token) {
  if (readHeight(state, token) || narrowLeg(state, token) || skipNearby(state) || (token.isSideWord && readSideWord(state)) || placeMarking(state, token) || readSecondOnes(state, token)) return;
  readNewSentence(state);
  const { next, scope } = state;
  const previous = state.heads.at(-1);
  if (previous?.kind === 'zone' && !scope?.isNone && !next.isAnd) endNot(state); // « pas l'oreille gauche l'oreille droite »
  const isTip = state.isTip || (next.isOf && !next.hasMark && previous?.isTip); // « le bout des pattes et de la queue »
  const zone = (next.isBetween && BETWEEN[token.zone]) || token.zone;
  const { end = next.end, isAround = next.isAround, isMarking, isEnglish, usual, isEveryday } = token;
  const isMany = next.isMany ?? token.isMany;
  const before = lastHead(state);
  const side = next.side ?? token.side ?? (before?.kind === 'colour' ? before.side : undefined); // « left black ear »
  const isWhole = !isMany && next.isWhole; // « all the paws » : chacune, pas une patte tout entière
  if (usual && next.isOf) next.hasMark = undefined; // « une trace de balzane »
  push(state, {
    kind: 'zone', zone, end, side, isTip, isAround, isMarking, isEnglish, usual, isEveryday, isMany, isWhole,
    isOn: next.isOn || (token.isBehind && !next.hasArticle), // « noir dessus, blanc dessous »
    size: next.size ?? token.size, isReminder: token.isReminder, ...(isTip ? TIPS[zone] : {}),
  });
  if (state.heads.length > 1) fillBetween(state);
  state.isTip = false;
}

/** « … une tache blanche au même endroit » : à celui de la dernière. */
function readAgain(state) {
  const zone = state.heads.filter(({ kind }) => kind === 'zone').at(-1);
  if (zone) pushAgain(state, { side: zone.side, isOn: true }, zone);
}

/** Ce qu'on fait de chaque genre de mot qui dit où. */
export const PLACE_READERS = { side: readSide, other: readOther, end: readEnd, tip: readTip, zone: readZone, again: readAgain };
