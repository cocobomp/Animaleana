// Les mots qui disent où : l'endroit du corps, le côté, devant ou derrière, le bout, « l'autre »… Chacun complète l'endroit déjà
// nommé, ou en ajoute un. (src/sim/markHeads.js)

import { forgetArticle, hasSides, isLeg, lastZone, push, pushAgain, upcoming } from './markReading.js';

/** « le bout de la queue », « entre les yeux » : un autre endroit que le mot tout seul. */
const TIPS = { tail: 'tailTip', leg: 'paw' };
const BETWEEN = { eye: 'forehead', ear: 'forehead', leg: 'chest' };
/** Un bout qui n'a pas de zone à lui : une petite tache. */
const TIP_SIZES = { ear: 's' };
/** « une chaussette à la patte droite », « une liste sur le nez » : la marque fait partie d'un endroit plus grand. */
const WITHIN = { paw: ['leg'], blaze: ['muzzle', 'forehead', 'head'], muzzle: ['head'], forehead: ['head'] };

/** « oreille gauche », « left ear » ; tout seul, c'est le même endroit de ce côté (« … et la droite »). */
function readSide(state, { side, isEnglish }) {
  const zone = lastZone(state);
  const isBefore = isEnglish || upcoming(state)?.kind === 'of'; // « left ear », « le côté gauche de la tête »
  const isAhead = isBefore && upcoming(state, ['end', 'size', 'colour', 'article', 'of'])?.kind === 'zone';
  if (isAhead || !zone || !hasSides(zone)) state.next.side = side;
  else if (state.isZoneApart || zone.side) pushAgain(state, { side });
  else zone.side = side;
}

/** « une patte blanche et les autres noires » : celle d'en face, et les deux de l'autre bout. */
function pushOtherLegs(state) {
  const { end = 'fore', isMany, side } = lastZone(state);
  if (!isMany || side) pushAgain(state, { end, isOther: true, isMany: false });
  pushAgain(state, { end: end === 'fore' ? 'hind' : 'fore', isMany: true, isAnd: true });
}

/** « l'autre oreille », « une autre tache », ou « l'autre » tout seul. */
function readOther(state, token) {
  const after = upcoming(state, ['article', 'size', 'colour'])?.kind;
  const zone = lastZone(state);
  const isMany = state.next.isMany ?? token.isMany;
  if (['zone', 'end', 'side'].includes(after)) state.next.isOther = true;
  else if (['mark', 'on'].includes(after)) Object.assign(state.next, { hasMark: true, isSame: true });
  else if (zone && isLeg(zone) && isMany) pushOtherLegs(state);
  else if (zone && hasSides(zone)) pushAgain(state, { isOther: true, isMany: false });
}

/** « patte avant », « front leg » ; tout seul, c'est une autre patte (« … et arrière »). */
function readEnd(state, { end }) {
  const zone = lastZone(state);
  const after = upcoming(state, ['side', 'size', 'colour', 'article']);
  if (after?.isEnglish && isLeg(after)) state.next.end = end;
  else if (zone && isLeg(zone) && (zone.end || state.isZoneApart)) pushAgain(state, { end });
  else if (zone && isLeg(zone)) zone.end = end;
}

/** « le bout de la queue », « tail tip » ; tout seul, celui du dernier endroit (« la queue est blanche au bout »). */
function readTip(state, { isEnglish }) {
  const { tokens, at } = state;
  const after = upcoming(state, ['article', 'of', 'side', 'size', 'colour', ...(isEnglish ? ['on'] : [])]); // « the tip on his tail »
  const between = tokens.slice(at + 1, tokens.indexOf(after)).map(({ kind }) => kind);
  const zone = lastZone(state);
  forgetArticle(state.next);
  if (after?.kind === 'zone' && (between.includes('of') || !between.includes('colour'))) state.isTip = true;
  else if (zone && TIPS[zone.zone] && tokens[at - 1].kind === 'zone') zone.zone = TIPS[zone.zone];
  else if (zone && TIPS[zone.zone]) pushAgain(state, { zone: TIPS[zone.zone] });
}

/** « de l'autre côté », « des deux côtés » : les côtés du dernier endroit, et non le flanc. */
function readSideWord(state) {
  const zone = lastZone(state);
  const { isOther, isMany } = state.next;
  if (!zone || !hasSides(zone) || (state.isZoneApart && !isOther)) return false;
  if (isOther) pushAgain(state, { isOther, isMany: false });
  else if (isMany) zone.isMany = true;
  return true;
}

/** « une balzane à la patte droite », « les doigts des pattes », « une étoile sur la joue » : l'endroit déjà nommé se précise. */
function placeMarking(state, token) {
  const { heads, next, isTip, isZoneApart } = state;
  const named = lastZone(state);
  if (!named || named.isOn || isTip || isZoneApart || next.hasMark || !(next.isOn || next.isOf || next.isAround)) return false;
  const since = heads.slice(heads.indexOf(named) + 1); // au plus sa couleur, et pas une autre tache
  if (since.length > 1 || since.some(({ hasMark, isNew }) => hasMark || isNew)) return false;
  const isInside = named.zone === token.zone || !!WITHIN[named.zone]?.includes(token.zone);
  if (!isInside && !named.isMarking) return false;
  Object.assign(named, {
    zone: isInside ? named.zone : token.zone,
    end: named.end ?? token.end ?? next.end,
    side: named.side ?? next.side,
    isMany: named.isMany || (next.isMany ?? token.isMany),
  });
  state.next = {};
  return true;
}

function readZone(state, token) {
  if ((token.isSideWord && readSideWord(state)) || placeMarking(state, token)) return;
  const { next, isTip } = state;
  const zone = (next.isBetween && BETWEEN[token.zone]) || (isTip && TIPS[token.zone]) || token.zone;
  const { end = next.end, isAround = next.isAround, isMarking, isEnglish } = token;
  const size = (isTip && TIP_SIZES[token.zone]) || next.size;
  const isMany = next.isMany ?? token.isMany;
  // « all the paws » : chacune, pas une patte tout entière.
  push(state, { kind: 'zone', zone, end, isAround, isMarking, isEnglish, size, isMany, isWhole: !isMany && next.isWhole });
  state.isTip = false;
}

/** Ce qu'on fait de chaque genre de mot qui dit où. */
export const PLACE_READERS = { side: readSide, other: readOther, end: readEnd, tip: readTip, zone: readZone };
