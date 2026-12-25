// Coupe une phrase en mots connus, avant de la comprendre (src/sim/markWords.js).

import { joinWords } from './markExpressions.js';
import { findWord } from './markSpelling.js';

const MAX_LENGTH = 300;
const MAX_WORDS = 80;
/** Une page web ou du code, pas la phrase d'un enfant (mais « <3 » en est une). */
const CODE = /<[a-z!/?]|[{}]|\(\)|==|=["']|:\/\//i;
const WORDS_AND_SIGNS = /\^?[a-z0-9]+|=?>|[.,;:!?\n&+=]/g;
/** Une majuscule au milieu d'une phrase, peut-être un prénom : marquée d'un « ^ » avant de passer en minuscules. */
const CAPITALS = /([^\s.!?] ?)(\p{Lu}\p{Ll})/gu;
const SIGNS = {
  ',': { kind: 'stop' }, '&': { kind: 'and' }, '+': { kind: 'and' }, ':': { kind: 'is' }, '=': { kind: 'is' }, '>': { kind: 'is', isArrow: true },
};
const END_OF_SENTENCE = { kind: 'stop', isHard: true };
/** Les petits mots écrits au son, dont les règles ont besoin tels quels. */
const SHORT_WORDS = {
  ke: 'que', ki: 'qui', kil: 'qu il', quil: 'qu il', kel: 'qu elle', kelle: 'qu elle', koi: 'quoi', alor: 'alors', mintenan: 'maintenant', mtn: 'maintenant',
  pk: 'pourquoi', pq: 'pourquoi', pkoi: 'pourquoi', pourkoi: 'pourquoi', san: 'sans', fair: 'faire', fer: 'faire', ossi: 'aussi', oci: 'aussi', osi: 'aussi', teh: 'the', th: 'the', da: 'the',
};
/** Les mots dont la dernière lettre dit s'il y en a plusieurs. */
const NOUNS = ['zone', 'mark', 'other', 'tip'];

/** Sans accents ni majuscules ; mais « à » n'est pas « a », « lé » veut dire « les », « cé » « c'est », et « don't » « do not ». */
function plain(text) {
  return text.replaceAll('^', ' ').replace(CAPITALS, '$1^$2').toLowerCase()
    .replace(/(^|\s)à(?=\s)/g, '$1au')
    .replace(/(^|\s)(?:cé|sé(?=\s+(?:l[ae]?|l?[ao]u?tre|une?|pas?|sur|mon|trop?|plus?|d|tout?)(?![a-zà-ÿ])))(?=\s)/g, '$1c est')
    .replace(/(^|\s)[cs](?:été|etait)(?=\s)/g, '$1c etait')
    .replace(/^m[ée](?=\s+(?:l|du|des|un|tou))/, 'mets').replace(/(^|\s)(?:mé|me(?=\s+pas?\s))(?=\s)/g, '$1mais')
    .replace(/(^|\s)f[éè](?=\s)/g, '$1fait').replace(/(^|\s)h[éè](?=\s)/g, ' ')
    .replace(/(^|\s)([dls])[éè](?=\s)/g, '$1$2es')
    .replace(/n['’]t\b/g, ' not').replace(/['’]/g, ' ')
    .replace(/œ/g, 'oe').replace(/[→⇒]/g, '>')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const spellOut = (text) => text.replace(/\b[a-z]{2,8}\b/g, (word) => (Object.hasOwn(SHORT_WORDS, word) ? SHORT_WORDS[word] : word));

function toToken(text) {
  if (!/[a-z0-9]/.test(text)) return SIGNS[text.at(-1)] ?? END_OF_SENTENCE;
  const typed = text.replace('^', '');
  const token = { ...(findWord(typed) ?? { kind: 'unknown' }), typed, isCapital: typed !== text };
  return NOUNS.includes(token.kind) ? { ...token, isMany: token.isMany ?? (typed !== token.word && /[sxz]$/.test(typed)) } : token;
}

/** « orange », « face » : du français, sauf dans une phrase où il y a plus d'anglais ; et « foto » n'est pas « foot » mal écrit. */
function settleLanguage(tokens) {
  const count = (isIt) => tokens.filter(isIt).length;
  const isEnglish = count((token) => token.isEnglish) > count((token) => token.word && !token.isEnglish && !token.isShared);
  return tokens.map((token) => {
    if (token.isShared) return isEnglish ? { ...token, isEnglish } : { ...token, isEnglish, end: undefined, isPart: undefined }; // « le front » : pas « devant »
    if (token.typed === 'on' && !isEnglish) return { kind: 'unknown', typed: 'on' }; // « on voit que… »
    return token.isGuess && !!token.isEnglish !== isEnglish ? { kind: 'unknown', typed: token.typed } : token;
  });
}

const NO = ['non', 'nan', 'nn', 'no', 'nope'];
const STATEMENTS = ['is', 'has', 'put', 'not', 'remove', 'forgot', 'colour', 'tone', 'size', 'mark'];
/** « et la tache est trop grande » : « et » ne fait que commencer la phrase ; mais « et la droite », c'est la droite aussi. */
function dropStarter(words) {
  const isStarter = words[0]?.kind === 'and' || words[0]?.typed === 'also';
  const isStatement = words.some(({ kind, isFix, isMarking }) => isFix || isMarking || STATEMENTS.includes(kind));
  return isStarter && isStatement ? dropStarter(words.slice(1)) : words;
}

const SAYING = ['colour', 'tone', 'mark', 'zone', 'side', 'tip', 'coat', 'same', 'other', 'forgot', 'remove'];
/** « c'est bien mais… », « pardon mais… » : la demande vient après ; mais « non mais l'autre », c'est non. */
function dropCompliment(words) {
  const but = words.findIndex(({ kind }) => kind === 'but');
  const isPolite = but > 0 && !words.slice(0, but).some(({ kind }) => SAYING.includes(kind));
  return isPolite ? words.filter(({ typed }, i) => i > but || (i < but && NO.includes(typed))) : words;
}

/** Les mots d'une phrase, avec ce qu'ils veulent dire ; aucun si ce n'en est pas une. */
export function readTokens(text) {
  const start = String(text).slice(0, MAX_LENGTH);
  if (CODE.test(start)) return [];
  const words = (joinWords(spellOut(plain(start))).match(WORDS_AND_SIGNS) ?? []).slice(0, MAX_WORDS).map(toToken).filter(({ kind }) => kind !== 'silent');
  const said = words.map(({ kind }) => kind !== 'stop');
  return settleLanguage(dropStarter(dropCompliment(words.slice(Math.max(said.indexOf(true), 0), said.lastIndexOf(true) + 1)))); // « annule !!! »
}
