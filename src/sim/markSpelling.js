// Retrouve un mot du vocabulaire malgré les fautes d'un enfant : écrit comme il s'entend (« keu », « vantre »), avec une
// lettre oubliée, en trop, changée ou inversée (« blache », « nior »), ou collé à son article (« loreille »).

import { WORDS } from './markVocabulary.js';

/** Ce qui s'écrit de plusieurs façons et s'entend pareil (à remplacer dans cet ordre). */
const SOUNDS = [
  [/ch|sh/g, 'C'], [/ph/g, 'f'], [/h/g, ''], [/(.)\1/g, '$1'],
  [/eau|au/g, 'o'], [/oi|oa/g, 'wa'], [/eil/g, 'ey'], [/ail/g, 'ay'], [/oe/g, 'e'], [/[ae]i/g, 'e'],
  [/qu|q/g, 'k'], [/c(?=[eiy])/g, 's'], [/c/g, 'k'], [/g(?=[eiy])/g, 'j'], [/z/g, 's'],
  [/[ae](?:n(?=[^aeiouy]|$)|m(?=[bp]))/g, 'A'], [/[iu](?:n(?=[^aeiouy]|$)|m(?=[bp]))/g, 'I'],
  [/(.)\1/g, '$1'], [/e$/, ''],
];
/** L'anglais se prononce autrement : « tayl », « noze », « whyte », « blacc ». */
const ENGLISH_SOUNDS = [[/wh/g, 'w'], [/ck|c(?![eiyh])/g, 'k'], [/[cz]/g, 's'], [/y/g, 'i'], [/([^aeiou])\1+/g, '$1'], [/s$/, ''], [/e$/, '']];
/** « blanc », « front », « foncer » : la dernière consonne ne s'entend pas, un enfant l'oublie ou l'ajoute. */
const SILENT_ENDINGS = [[/[tdpcxz]$/, ''], [/er$/, 'e']];
const GLUED_ARTICLE = /^[ldzn](?=[aeiouyh])/; // « loreille », « lé zoreil », « son neuil »
/** Les seuls mots qu'on corrige : les autres (« pas », « est », « le »…) doivent être écrits juste. */
const FIXABLE = new Set(['zone', 'colour', 'tone', 'side', 'size', 'end', 'tip', 'mark', 'remove', 'other']);
// Plus un mot est court, plus il ressemble à de vrais mots : il doit alors être mieux écrit.
const MIN_SOUND = 3;
const MIN_SWAP = 4;
const MIN_MISSING = 5;
const MIN_CHANGED = 7;
const MIN_VERB = 6;

const singular = (word) => word.replace(/s$/, '');

const replaceAll = (text, rules) => rules.reduce((changed, [from, to]) => changed.replace(from, to), text);

/** Les façons d'entendre un mot : en français, avec et sans sa dernière consonne ; en anglais. */
function soundsOf(word, isEnglish) {
  const one = singular(word);
  const sounds = isEnglish ? [replaceAll(word, ENGLISH_SOUNDS)] : [one, replaceAll(one, SILENT_ENDINGS)].map((text) => replaceAll(text, SOUNDS));
  return sounds.filter((sound) => sound.length >= MIN_SOUND).map((sound) => (isEnglish ? `${sound} (en)` : sound));
}

const BY_SOUND = new Map();
const BY_LETTER = new Map();
for (const [word, { kind, isEnglish, isCopy, isFix, isSwap }] of WORDS) {
  const isLongVerb = (isCopy || isFix || isSwap) && !isEnglish && word.length >= MIN_VERB; // « desan », « dékal »
  if (isLongVerb) soundsOf(word).forEach((sound) => BY_SOUND.set(sound, word));
  if (!FIXABLE.has(kind)) continue;
  for (const sound of soundsOf(word, isEnglish)) if (!BY_SOUND.has(sound)) BY_SOUND.set(sound, word);
  BY_LETTER.set(word[0], [...(BY_LETTER.get(word[0]) ?? []), word]);
}

/** Une seule faute entre les deux : deux lettres inversées, ou une lettre oubliée, en trop ou changée. */
function isOneSlip(typed, word) {
  let i = 0;
  while (i < typed.length && typed[i] === word[i]) i++;
  const [typedEnd, wordEnd] = [typed.slice(i + 1), word.slice(i + 1)];
  if (typed.length === word.length) {
    const isSwapped = typed[i] === word[i + 1] && typed[i + 1] === word[i] && typed.slice(i + 2) === word.slice(i + 2);
    return isSwapped || (word.length >= MIN_CHANGED && typedEnd === wordEnd);
  }
  return word.length >= MIN_MISSING && (typed.slice(i) === wordEnd || typedEnd === word.slice(i));
}

function nearWord(typed) {
  if (typed.length < MIN_SWAP) return undefined;
  return BY_LETTER.get(typed[0])?.find((word) => isOneSlip(typed, word));
}

const soundAlike = (typed) => [...soundsOf(typed), ...soundsOf(typed, true)].map((sound) => BY_SOUND.get(sound)).find(Boolean);

const guess = (word) => word && { ...WORDS.get(word), isGuess: true };

/** Un mot bien écrit, au pluriel ou non, ou écrit comme il s'entend. */
const sameWord = (typed) => WORDS.get(typed) ?? WORDS.get(singular(typed)) ?? guess(soundAlike(typed));

const sameOrNearWord = (typed) => sameWord(typed) ?? guess(nearWord(singular(typed)));

/** L'endroit du corps collé à son article (« loreille ») ; « zoreille » : ses deux oreilles. */
function gluedPlace(typed) {
  const found = sameOrNearWord(typed.replace(GLUED_ARTICLE, ''));
  if (found?.kind !== 'zone') return undefined;
  return typed[0] === 'z' ? { ...found, isMany: true } : found;
}

/** Ce que veut dire un mot tapé ou dicté (sans accent ni majuscule), ou undefined si le jeu ne le connaît pas ; isGuess : mal écrit. */
export const findWord = (typed) => sameWord(typed) ?? gluedPlace(typed) ?? sameOrNearWord(typed);
