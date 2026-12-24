// Où en est la lecture d'une phrase : les mots importants déjà lus (heads : des endroits et des couleurs), et ce qu'on a dit du
// prochain (next : sa taille, « sur », « et »…). (src/sim/markHeads.js)

import { MARK_ZONES, otherSide } from './ownMarks.js';

/**
 * scope : « enlève » ou « pas », tant qu'il porte ; isTip : on vient de dire « le bout » ; isApart et isZoneApart : une virgule
 * ou un « et » depuis le dernier mot important, depuis le dernier endroit.
 */
export const startReading = (tokens) => ({ tokens, at: 0, heads: [], next: {}, scope: null, isTip: false, isApart: false, isZoneApart: false });

export const isLeg = ({ zone }) => zone === 'leg' || zone === 'paw';
export const hasSides = (head) => isLeg(head) || !!MARK_ZONES[head.zone]?.isPair;

/** Le prochain mot qui n'est pas d'un de ces genres. */
export function upcoming({ tokens, at }, skipped = []) {
  let i = at + 1;
  while (skipped.includes(tokens[i]?.kind)) i++;
  return tokens[i];
}

const zonesOf = (state) => state.heads.filter(({ kind }) => kind === 'zone');
export const lastZone = (state) => zonesOf(state).at(-1);
/** Le dernier mot important, si rien ne le sépare de ce qu'on lit. */
export const lastHead = (state) => (state.isApart ? undefined : state.heads.at(-1));

/** Un mot important de plus, avec tout ce qu'on avait dit de lui avant. */
export function push(state, said) {
  const { scope } = state;
  const head = { ...state.next, ...said, ...(scope ? { isRemoved: true, isNone: scope.isNone } : {}) };
  // « l'autre oreille » : en face de celle déjà nommée.
  if (head.isOther) head.side = otherSide(zonesOf(state).filter(({ zone, side }) => zone === head.zone && side).at(-1)?.side);
  state.heads.push(head);
  state.next = {};
  state.isApart = false;
  if (head.kind === 'zone') state.isZoneApart = false;
  if (scope) scope.isUsed = true;
}

/** Le même endroit, de l'autre côté ou à l'autre bout : « … et la droite », « … avec le bout blanc ». */
export function pushAgain(state, changes) {
  const { zone, end, isAround, isMany } = lastZone(state);
  push(state, { kind: 'zone', zone, end, isAround, isMany: state.next.isMany ?? isMany, ...changes });
}

/** « il est plus clair », « plus petite », « enlève tout » : une demande sans endroit ni couleur. */
export function pushBare(state) {
  const { next, scope, heads } = state;
  const isAll = scope && !scope.isUsed && (next.isWhole || next.hasMarks || (next.hasMark && scope.isShort));
  const place = state.isZoneApart ? undefined : lastZone(state);
  // « le dos sans tache » : ce dos-là, pas tout l'animal.
  if (isAll && place) Object.assign(place, heads.at(-1) === place && { isRemoved: true, isNone: true });
  else if (isAll || next.isCompared) push(state, { kind: 'bare' });
}

/** L'article d'un autre mot (« le bout des… ») ne dit rien de l'endroit qui suit. */
export function forgetArticle(next) {
  Object.assign(next, { isMany: undefined, count: undefined, isNew: undefined });
}

/** « est » dans une vraie phrase, et non dans « … qui est noire ». */
export const isStatement = ({ kind }, i, tokens) => kind === 'is' && !['qui', 'that'].includes(tokens[i - 1]?.typed);

/** « enlève la tache de l'oreille, la queue est noire » : une phrase avec « est » ne dit plus ce qu'on enlève. */
function startsStatement({ tokens, at }) {
  const rest = tokens.slice(at + 1);
  const end = rest.findIndex(({ kind }) => ['stop', 'and', 'but', 'except'].includes(kind));
  return rest.slice(0, end < 0 ? rest.length : end).some(isStatement);
}

/** Une séparation : ce qui suit ne se rapporte plus au mot d'avant. */
export function separate(state, link) {
  pushBare(state);
  if (state.scope?.isUsed && startsStatement(state)) state.scope = null;
  Object.assign(state.next, link);
  state.isApart = true;
  state.isZoneApart = true;
}
