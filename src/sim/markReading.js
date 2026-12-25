// Où en est la lecture d'une phrase : les mots importants déjà lus (heads : des endroits et des couleurs), et ce qu'on a dit du
// prochain (next : sa taille, « sur », « et »…). (src/sim/markHeads.js)

import { MARK_ZONES, otherSide } from './ownMarks.js';

/**
 * scope : « enlève » ou « pas », tant qu'il porte (isUsed : sur un mot déjà lu ; isPassed : par-dessus une virgule) ; isTip : on vient de dire « le bout » ; isApart et isZoneApart : une virgule
 * ou un « et » depuis le dernier mot important, depuis le dernier endroit ; isSentence : un point ; skippedAt : la dernière couleur laissée de côté.
 */
export const startReading = (tokens) => ({
  tokens, at: 0, heads: [], next: {}, scope: null, isTip: false, isApart: true, isZoneApart: false, isSentence: false, skippedAt: null,
});

/** Quatre pattes, sauf une. */
const ALL_BUT_ONE = 3;

export const isLeg = ({ zone }) => zone === 'leg' || zone === 'paw';
/** « le côté gauche de la tête » : une moitié, comme une joue. */
export const isHalf = ({ zone, side }) => zone === 'head' && !!side;
export const hasSides = (head) => isLeg(head) || isHalf(head) || !!MARK_ZONES[head.zone]?.isPair;

/** Le prochain mot qui n'est pas d'un de ces genres. */
export function upcoming({ tokens, at }, skipped = []) {
  let i = at + 1;
  while (skipped.includes(tokens[i]?.kind)) i++;
  return tokens[i];
}

/** (« l'autre », « à droite », « la tache noire est à droite » : il s'agit de l'endroit de la dernière tache, isReminder.) */
function zonesOf({ heads }) {
  const isAlone = heads.every(({ isReminder, isKnownMark, kind }) => isReminder || (kind === 'colour' && isKnownMark));
  return heads.filter(({ kind, isReminder }) => kind === 'zone' && (!isReminder || isAlone));
}
export const lastZone = (state) => zonesOf(state).at(-1);
/** « des chaussettes et une liste, celle de devant… » : devant, c'est une patte. */
export const lastLeg = (state) => zonesOf(state).filter(isLeg).at(-1) ?? lastZone(state);
/** Le dernier mot important, si rien ne le sépare de ce qu'on lit. */
export const lastHead = (state) => (state.isApart ? undefined : state.heads.at(-1));

/** « l'autre oreille », « on the wrong foot » : en face de celle déjà nommée ; isGuess : la suite peut le préciser. */
export function face({ heads }, head) {
  const isAlike = (place) => place !== head && place.kind === 'zone' && (place.zone === head.zone || (isLeg(place) && isLeg(head)));
  const facing = heads.filter(isAlike).at(-1);
  head.isGuess = !head.side;
  head.side ??= otherSide(facing?.side);
  if (isLeg(head)) head.end ??= facing?.end;
}

/** Un mot important de plus, avec tout ce qu'on avait dit de lui avant. */
export function push(state, said) {
  const { scope } = state;
  const head = { ...state.next, isApart: state.isApart, isSentence: state.isSentence, ...said, ...(scope ? { isRemoved: true, isNone: scope.isNone } : {}) };
  if (head.isOther) face(state, head);
  state.heads.push(head);
  state.next = {};
  Object.assign(state, { isApart: false, isSentence: false });
  if (head.kind === 'zone') state.isZoneApart = false;
  if (scope) scope.isUsed = true;
}

/** Le même endroit, de l'autre côté ou à l'autre bout : « … et la droite », « … avec le bout blanc ». */
export function pushAgain(state, changes, place = lastZone(state)) {
  const { zone, end, isAround, isMany, isNone, usual } = place; // (isNone : « pas de balzane devant, seulement derrière »)
  push(state, { kind: 'zone', zone, end, isAround, usual, isAgain: true, isMany: state.next.isMany ?? (isNone || isMany), ...changes });
}

/** « toutes les pattes sont blanches sauf une » : trois. */
function leaveOne(zone) {
  if (zone && isLeg(zone) && zone.isMany && !zone.end) zone.count ??= ALL_BUT_ONE;
}

/**
 * « … et une blanche », « … et l'autre », « … et les autres » : en face, ou les pattes qui restent (celles de devant d'abord).
 * isGuess : si la phrase dit ensuite lesquelles, c'est elle qui a raison.
 */
export function pushOther(state, isMany) {
  const zone = lastZone(state);
  const isPairDone = isLeg(zone) && zone.isMany; // « deux pattes blanches et deux noires »
  if (!isMany) leaveOne(zone);
  if (!isPairDone) pushAgain(state, { isOther: true, isMany: false, isGuess: true });
  if (!isLeg(zone) || !(isPairDone || isMany)) return;
  const end = zone.end === 'hind' ? 'fore' : 'hind';
  const done = state.heads.find((head) => isLeg(head) && head.end === end && head.side); // « l'avant droite et l'arrière gauche blanches, les autres… »
  pushAgain(state, { end, side: otherSide(done?.side), isMany, isAnd: true, isGuess: true });
}

/** « il est plus clair », « plus petite », « enlève tout » : une demande sans endroit ni couleur. */
export function pushBare(state) {
  const { next, scope } = state;
  const isAll = scope && (next.isWhole || next.hasMarks || (next.hasMark && scope.isShort));
  const place = state.isZoneApart ? undefined : lastZone(state);
  const before = lastZone(state);
  if (next.isExcept && next.isNew) leaveOne(before);
  const isMany = next.count === 2; // « les deux » ; « pas toutes, juste une »
  if ((before?.isReminder || before?.isRemoved) && (isMany || (next.isOnly && next.isNew)) && hasSides(before)) pushAgain(state, { side: undefined, isMany });
  else if (isAll && place) Object.assign(place, { isRemoved: true, isNone: true }); // « le dos sans tache » : ce dos-là, pas tout l'animal
  else if (isAll || next.isCompared) push(state, { kind: 'bare' });
}

/** L'article d'un autre mot (« le bout des… ») ne dit rien de l'endroit qui suit. */
export function forgetArticle(next) {
  Object.assign(next, { isMany: undefined, count: undefined, isNew: undefined });
}

/** « est » dans une vraie phrase, et non dans « … qui est noire ». */
export const isStatement = ({ kind }, i, tokens) => kind === 'is' && !['qui', 'that'].includes(tokens[i - 1]?.typed);

/** « enlève la tache de l'oreille, la queue est noire » : une phrase avec « est » ne dit plus ce qu'on enlève. */
function startsStatement({ tokens, at }, ends = ['stop', 'and', 'but', 'except']) {
  const rest = tokens.slice(at + 1);
  const end = rest.findIndex(({ kind }) => ends.includes(kind));
  return rest.slice(0, end < 0 ? rest.length : end).some(isStatement);
}

/** « enlève la tache du ventre le dos est noir », « pas de noir sur le menton l'oreille blanche », sans virgule : une autre phrase. */
export function readNewSentence(state) {
  const { next, scope } = state;
  const isLoose = next.hasArticle && !next.isOn && !next.isOf && !next.isAnd;
  if (!scope?.isUsed || !isLoose) return;
  const isDescribed = upcoming(state, ['side', 'end', 'tone'])?.kind === 'colour';
  if (isDescribed || startsStatement(state, ['remove', 'not', 'but', 'except'])) state.scope = null;
}

/** « pas l'oreille gauche, l'oreille droite » : « pas » ne va pas plus loin que ce qu'il vient de dire. */
export function endNot(state) {
  if (state.scope?.isShort && state.scope.isUsed) state.scope = null;
}

/** « la tache de l'oreille, enlève-la », « enlève cette tache, elle… » : « enlève », sans rien après, parle de ce qui précède. */
export function endRemove(state) {
  const { scope, heads, tokens, at } = state;
  const last = heads.at(-1);
  const said = tokens.slice(0, at);
  const removed = said.slice(said.map(({ kind }) => kind).lastIndexOf('remove'));
  const isThing = ({ kind }, i) => kind === 'unknown' && removed[i - 1]?.kind === 'article'; // « enlève sa laisse »
  const isElse = last?.isReminder && removed.some(isThing) && !removed.some(({ kind }) => kind === 'mark');
  if (last && !isElse && scope && !scope.isShort) {
    Object.assign(last, { isRemoved: true, isNone: true });
    state.next = {};
  }
  state.scope = null;
}

/** Où et combien, dits à moitié (« blanche jusqu'en haut, et… », « the left one, … ») : cela ne compte plus. */
const unsaid = (keys) => Object.fromEntries(keys.map((key) => [key, undefined]));
export const NOWHERE = unsaid(['isOn', 'isOf', 'isAt', 'isNear', 'isUpTo', 'isAround', 'isBetween']);
const NOTHING_SAID = { ...NOWHERE, ...unsaid(['isWhole', 'hasMarks', 'isMany', 'count', 'isNew']) };

/** « … elle a », « … il manque », « … mets » : une autre phrase commence, même sans virgule. */
export function startClause(state) {
  pushBare(state);
  state.next.isClause = true;
  state.isZoneApart = true;
}

/** Une séparation : ce qui suit ne se rapporte plus au mot d'avant. */
export function separate(state, link) {
  pushBare(state);
  if (state.scope) state.scope.isPassed = true;
  Object.assign(state.next, NOTHING_SAID);
  if (startsStatement(state)) state.scope = null;
  Object.assign(state.next, link);
  state.isApart = true;
  state.isZoneApart = true;
}
