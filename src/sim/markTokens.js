// Coupe une phrase en mots connus, avant de la comprendre (src/sim/markWords.js).

import { findWord } from './markSpelling.js';

const MAX_LENGTH = 300;
/** Une page web ou du code, pas la phrase d'un enfant (mais « <3 » en est une). */
const CODE = /<[a-z!/?]|[{}]|\(\)|==|=["']|:\/\//i;
const WORDS_AND_SIGNS = /\^?[a-z0-9]+|=?>|[.,;:!?\n&+=]/g;
/** Une majuscule au milieu d'une phrase, peut-être un prénom : marquée d'un « ^ » avant de passer en minuscules. */
const CAPITALS = /([^\s.!?] ?)(\p{Lu}\p{Ll})/gu;
const SIGNS = {
  ',': { kind: 'stop' }, '&': { kind: 'and' }, '+': { kind: 'and' }, ':': { kind: 'is' }, '=': { kind: 'is' }, '>': { kind: 'is', isArrow: true },
};
const END_OF_SENTENCE = { kind: 'stop', isHard: true };
/** Des mots qui n'en font qu'un (« belle face »), et « + foncé », « - grand ». */
const EXPRESSIONS = [
  // Ce qui n'ajoute rien : « s'il te plaît », « je crois que », « tu sais », « sur la photo », « … et c'est tout ».
  [/\bs ?['’]?il (?:te|vous) pl[a-z]+/g, ' '], [/\bje (?:crois|pense)(?: que?\b)?|\bj(?:crois|pense)(?: que?\b)?/g, ' '],
  [/\btu (?:sais|vois)\b(?! (?:pas?|que?|quoi|plus)\b)/g, ' '], [/\bi (?:think|guess)\b(?: that\b)?|\byou (?:know|see)\b/g, ' '],
  [/\b(?:sur|dans) (?:la|sa|ma|cette) (?:photo|foto|image)\b|\b(?:in|on) (?:the|this|his|her|my) (?:photo|picture|pic)\b|\bin real life\b/g, ' '],
  [/\b(?:et )?c ?['’]?est tout\b(?=\s*(?:$|[.,;:!?]))/g, ' '], [/\bquoi\b(?=\s*(?:$|[.,;:!?]))/g, ' '], [/\ben vrai\b/g, ' '],
  // « ma fille dit que… », « la maîtresse a dit que… », « my mum says… »
  [/\b(?:(?:ma|mon|notre|la|le|my|his|her) )?\w+ (?:a |me |m ['’]?a |has )?(?:dit?|says?|said|thinks?) (?:que?\b|that\b)/g, ' '], [/\bd ?['’]?accord\b|\bnormalement\b/g, ' '], [/^\s*au fait\b/g, ' '],
  [/^\s*(?:(non|nan|nn|no|nope)|oui|ouais|ui|yes|yeah|ok|okay)[, ]+(?:mais|but)\b/g, '$1 '], // « non mais l'autre » : non, l'autre
  [/\b(av|avant|arr?|arriere|ant|post|oreille|oeil|joue|patte|cuisse|epaule)\.? g\b/g, '$1 gauche'],
  [/\b(av|avant|arr?|arriere|ant|post|oreille|oeil|joue|patte|cuisse|epaule)\.? d\b(?!['’]| (?:avant|arriere|en)\b)/g, '$1 droite'],
  [/\b(av|arr?|ant|post|gche?|drt?e?|gde?|pte?)\./g, '$1 '], // « patte arr. gauche »
  [/\bmarque (?:blanche )?en[ -]tete\b/g, 'entete'], [/(^\s*|[.,;:!?\n]\s*|\bet )en[ -]tete\b/g, '$1entete'], [/\ben[ -]tete\b/g, 'sur entete'], [/\bbelle[ -]face\b/g, 'belleface'], [/\bbald face\b/g, 'baldface'],
  [/\braie[ -]de[ -]mulet\b/g, 'raiedemulet'], [/\ben fait?e?\b/g, 'enfait'], [/\bother way (?:a)?round\b/g, 'opposite'],
  [/\bbas du corps?\b/g, 'ventre'], [/\bhaut du corps?\b/g, 'dos'], [/\blaisse tomber\b/g, 'enleve'], [/\bdans le noir\b/g, 'ailleurs'],
  [/\b(?:trop )?en (?:arriere|avant)\b/g, ' '], [/\boff[ -]white\b/g, 'cream'], [/\bblanc(?:he)? casse\b/g, 'creme'], [/\bqu['’ ](?=une?\b)/g, 'que '], [/\bin the dark\b/g, 'elsewhere'],
  [/\b(?:dont|do(?:e?s|se)nt)(?= (?:have|put|want|paint|make|add|need|get)\b)/g, 'not'],
  [/\bla ou (?:il )?y ?a\b/g, 'sur'], [/\bla ou (?:c['’ ]?(?:est|etait|e)?|(?:il|elle) e(?:st|tait)?)\b/g, 'au lieu de'],
  [/\bun (?:petit )?(?:poil|chouia)(?= (?:plus|moins|trop)\b)|\bun (?:tout )?(?:petit )?peu\b(?! d)/g, ' '], [/\bn['’ ]?importe quoi\b/g, 'non'],
  [/\bau? partir d/g, 'sous d'],
  [/\b(?:est|sont|etait) censee?s?\b/g, 'doit'], [/\bpar contre\b|\ben revanche\b|\bhowever\b/g, 'mais'],
  [/\brien au? (?:changer|modifier|dire|redire|toucher|signaler)\b|\bnothing to change\b/g, 'garde'],
  [/\b(?:au|a (?:la|cet?)) meme (?:endroit|place)\b|\bin the same (?:place|spot|area)\b/g, 'aumemeendroit'],
  // « … doit partir », « … needs to go » : à enlever
  [/\b(?:doi(?:ven)?t|devrai(?:en)?t) (?:partir|disparaitre)\b(?! d)|\bn['’ ]?(?:a|ont) rien au? (?:faire|foutre) (?:la|ici)\b/g, 'aenlever'],
  [/\b(?:should|must|(?:has|have|needs?) to|gotta) (?:go(?= away| and|\s*(?:$|[.,;:!?]))|disappear|be (?:gone|removed|deleted|erased))\b(?: away\b)?|\b(?:does|do) not belong (?:there|here)\b/g, 'aenlever'],
  [/\ben forme d['’e] ?\w+/g, ' '], [/\bshaped like an? \w+/g, ' '], [/\w+[ -]shaped\b/g, ' '], // « en forme de cœur »
  [/\b(?:apart|aside) from\b/g, 'except'], [/\b(?:mis )?a part\b|\bhormis\b/g, 'sauf'], [/\ball over\b/g, 'everywhere'],
  [/\b(?:back|rear|hind) half\b|\bmoitie arriere\b/g, 'croupe'], [/\bfront half\b|\bmoitie avant\b/g, 'poitrail'], [/\bat the top\b/g, ' '], [/\bat the bottom\b/g, 'at tip'], [/\bbottom of\b/g, 'tip of'],
  [/\btout au? fait\b/g, 'vraiment'], [/\b[cs]ett?e\b/g, 'cette'], [/\bau? la place\b(?! d)|\binstead\b(?! of)/g, 'enechange'],
  [/\bextremites\b(?! d)/g, 'pieds'], [/\b(?:le reste|rest) (?:des? |of )(?=(?:\w+ )?(?:patte|leg|paw|feet))/g, 'autres '], [/\bdont(?= (?:une?|deux|l|la|le)\b)/g, 'et'], [/\bwhat about\b/g, ' '], [/\bso (?:is|are|does|do|has|have)\b/g, 'likewise'], [/\blose(?= (?:the|that|this)\b)/g, 'remove'], [/\bse (?:situe|trouve)\b/g, 'est'], [/\bcrins laves\b/g, 'crinslaves'], [/\btaches? de ladre\b/g, 'ladre'],
  [/\bpas comme ca\b/g, 'pas ca'], [/\bcomme (?:ca|cela|celle(?:[- ](?:la|ci))?)\b/g, 'pareil'], [/\blike (?:that|this)\b/g, 'same'],
  [/\b[cs]est\b/g, 'c est'], [/\bct\b/g, 'c est'], [/\b(he|she)s\b/g, '$1 is'], [/\bainsi que\b|\bc ?['’]?est au? dire\b|\bas well as\b/g, 'ainsique'],
  // Le blanc de sa liste descend jusqu'aux lèvres.
  [/\bboi[a-z]* (?:dans (?:son|le|du) blanc|(?:d[eu]s?|aux?) (?:la |l['’ ]|deux |2 )?(?:naseau|nazeau|levre)[a-z]*)\b/g, 'et buvant'],
  [/\bi(?= (?:son|sont|est|e)\b)/g, 'il'], [/\bele?\b/g, 'elle'],
  [/\+(?= ?(?:fonc|clair|grand|gros|petit|sombre))/g, 'plus '], [/(^| )-(?= ?(?:fonc|clair|grand|gros|petit|sombre))/g, '$1moins '],
];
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
    .replace(/(^|\s)f[éè](?=\s)/g, '$1fait')
    .replace(/(^|\s)([dls])[éè](?=\s)/g, '$1$2es')
    .replace(/n['’]t\b/g, ' not')
    .replace(/œ/g, 'oe').replace(/[→⇒]/g, '>')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const spellOut = (text) => text.replace(/\b[a-z]{2,8}\b/g, (word) => (Object.hasOwn(SHORT_WORDS, word) ? SHORT_WORDS[word] : word));

const joinWords = (text) => EXPRESSIONS.reduce((joined, [from, to]) => joined.replace(from, to), spellOut(text));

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

const STATEMENTS = ['is', 'has', 'put', 'not', 'remove', 'forgot'];
/** « et la tache est trop grande » : « et » ne fait que commencer la phrase ; mais « et la droite », c'est la droite aussi. */
function dropStarter(words) {
  const isStarter = words[0]?.kind === 'and' && words.some(({ kind, isFix }) => isFix || STATEMENTS.includes(kind));
  return isStarter ? words.slice(1) : words;
}

/** Les mots d'une phrase, avec ce qu'ils veulent dire ; aucun si ce n'en est pas une. */
export function readTokens(text) {
  const start = String(text).slice(0, MAX_LENGTH);
  if (CODE.test(start)) return [];
  const words = (joinWords(plain(start)).match(WORDS_AND_SIGNS) ?? []).map(toToken).filter(({ kind }) => kind !== 'silent');
  const said = words.map(({ kind }) => kind !== 'stop');
  return settleLanguage(dropStarter(words.slice(Math.max(said.indexOf(true), 0), said.lastIndexOf(true) + 1))); // « annule !!! »
}
