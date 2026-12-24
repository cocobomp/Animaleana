// Coupe une phrase en mots connus, avant de la comprendre (src/sim/markWords.js).

import { findWord } from './markSpelling.js';

const MAX_LENGTH = 300;
/** Une page web ou du code, pas la phrase d'un enfant (mais « <3 » en est une). */
const CODE = /<[a-z!/?]|[{}]|\(\)|=>|==|=["']|:\/\//i;
const WORDS_AND_SIGNS = /[a-z0-9]+|[.,;:!?\n&+=]/g;
const SIGNS = {
  ',': { kind: 'stop' }, '&': { kind: 'and' }, '+': { kind: 'and' }, ':': { kind: 'is' }, '=': { kind: 'is' },
};
const END_OF_SENTENCE = { kind: 'stop', isHard: true };
/** Les mots dont la dernière lettre dit s'il y en a plusieurs. */
const NOUNS = ['zone', 'mark', 'other', 'tip'];

/** Sans accents ni majuscules ; mais « à » n'est pas « a », « lé » veut dire « les », et « don't » devient « do not ». */
function plain(text) {
  return text.toLowerCase()
    .replace(/(^|\s)à(?=\s)/g, '$1au')
    .replace(/(^|\s)([dls])é(?=\s)/g, '$1$2es')
    .replace(/n['’]t\b/g, ' not')
    .replace(/œ/g, 'oe')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function toToken(typed) {
  if (!/[a-z0-9]/.test(typed)) return SIGNS[typed] ?? END_OF_SENTENCE;
  const found = findWord(typed) ?? { kind: 'unknown' };
  return NOUNS.includes(found.kind) ? { ...found, typed, isMany: found.isMany ?? /[sx]$/.test(typed) } : { ...found, typed };
}

/** Les mots d'une phrase, avec ce qu'ils veulent dire ; aucun si ce n'en est pas une. */
export function readTokens(text) {
  const start = String(text).slice(0, MAX_LENGTH);
  return CODE.test(start) ? [] : (plain(start).match(WORDS_AND_SIGNS) ?? []).map(toToken);
}
