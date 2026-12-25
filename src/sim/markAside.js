// Ce qui ne parle pas de son poil : les gens et leurs noms (« ma sœur a les yeux bleus », « chez Blanche »), le sien
// (« il s'appelle Caramel »), les autres animaux (« les chats noirs »), ce qu'il porte ou ce qu'il mange. (src/sim/markIdioms.js)

import { SMALL, applyRules, isPlace, neighbour } from './markRules.js';

const STARTS = ['a', 'has', 'est', 'is'];
/** Ce qui peut précéder un prénom, mais pas une couleur : « chez Blanche », « avec Caramel », « docteur Roux ». */
const BEFORE_NAME = ['unknown', 'and', 'on', 'forgot'];

const isStart = (tokens, i) => !!tokens[i - 1]?.isHard || tokens.slice(0, i).every(({ kind }) => kind === 'filler'); // « alors Blanche est… »

/** « ma sœur a les yeux bleus » : ce n'est pas l'animal ; mais « le chat de ma sœur a… », « frère, il a… ». */
function skipPerson(token, i, tokens) {
  if (token.isCall && neighbour(tokens, i, -1, ['size'])?.kind !== 'article') return [];
  const after = tokens[tokens[i + 1]?.kind === 'colour' ? i + 2 : i + 1]; // « ma sœur Blanche a… »
  const isSaid = ['is', 'has'].includes(after?.kind) && after.typed !== 's';
  return token.isPerson && isSaid && neighbour(tokens, i, -1, [...SMALL, 'size'])?.kind !== 'subject' ? { ...token, isAside: true } : token;
}

/** « j'ai des chaussettes blanches » : les miennes (mais « j'ai un chat avec des chaussettes »). */
function skipMine(token, i, tokens) {
  const before = tokens.slice(0, i);
  const isMine = before.some(({ typed }, at) => ['j', 'je', 'i'].includes(typed) && tokens[at + 1].kind === 'has');
  const isMyBody = token.kind === 'zone' && tokens[i - 1]?.kind === 'article' && tokens[i - 2]?.typed === 'ai'; // « j'ai les pieds gelés »
  const colour = neighbour(tokens, i, 1);
  const isStolen = token.isEveryday && tokens[i - 2]?.kind === 'unknown' && tokens[i - 3]?.typed === 'a' && colour?.kind === 'colour' && colour.color !== token.usual;
  if (isStolen) return { ...token, kind: 'unknown', isAside: true }; // « il a volé une chaussette rouge »
  const isOwned = (token.isEveryday && isMine) || (isMyBody && tokens[i - 1].typed !== 'une');
  return isOwned && !before.some(({ kind }) => kind === 'subject') ? { ...token, kind: 'unknown', isAside: true } : token;
}

/** « le dos de Caramel est noir », « Ginger's back », « mon chat Chaussette a… » : le nom de l'animal, et non une couleur ou une marque. */
function skipOwner(token, i, tokens) {
  const isName = (word) => word?.kind === 'colour' || word?.isMarking;
  const [before, next] = [tokens[i - 1], tokens[i + 1]];
  if (token.typed === 's' && isName(before) && next?.kind === 'zone') return [];
  const isOwner = next?.typed === 's' && tokens[i + 2]?.kind === 'zone';
  const isOf = before?.typed === 'de' && isPlace(tokens[i - 2]) && (token.isCapital || ['is', 'has'].includes(next?.kind));
  const isPet = token.isMarking && before?.kind === 'subject' && ['a', 'has', 'est', 'is'].includes(next?.typed);
  return isName(token) && (isOwner || isOf || isPet) ? [] : token;
}

/** « ma sœur Ginger », « chez Blanche » : un prénom. */
function skipName(token, i, tokens) {
  if (token.kind !== 'colour') return token;
  const before = tokens[i - 1];
  const isYou = ['tu', 'je', 't', 'you', 'i'].includes(tokens[i - 2]?.typed) && before.kind === 'is'; // « tu es rouge »
  const isOf = before?.kind === 'of' && ['unknown', 'subject'].includes(tokens[i - 2]?.kind); // « l'anniversaire de Noisette », « le chien de Blanche »
  return isYou || before?.isPerson || (token.isCapital && (isOf || BEFORE_NAME.includes(before?.kind))) ? { kind: 'unknown', isCapital: token.isCapital } : token;
}

/** « il fait tout noir dehors » : la nuit, et non son poil. */
function skipNight(token, i, tokens) {
  const verb = neighbour(tokens, i, -1, ['whole', 'filler', 'degree']);
  const isNight = /^fai(?:t|sait)$/.test(verb?.typed ?? '') && tokens[tokens.indexOf(verb) - 1]?.typed === 'il';
  return isNight && ['colour', 'tone'].includes(token.kind) ? [] : token;
}

/** « un collier rouge », « blue boots » : ce qu'il porte, d'une couleur que les poils n'ont pas. */
const DYES = ['rouge', 'bleu', 'bleue', 'jaune', 'vert', 'verte', 'rose', 'violet', 'violette', 'red', 'blue', 'yellow', 'green', 'pink', 'purple'];
function skipClothes(token, i, tokens) {
  const colour = token.isEnglish ? tokens[i - 1] : tokens[i + 1];
  const isDyed = colour?.kind === 'colour' && DYES.includes(colour.typed.replace(/s$/, ''));
  return token.isCloth && isDyed ? { ...token, kind: 'unknown', isAside: true } : token;
}

/** « les chats noirs portent malheur », « mon autre chat est noir » : tous les chats, ou un autre, pas celui-ci. */
function skipOthers(token, i, tokens) {
  const isAnimal = token.kind === 'subject' && !token.isPronoun;
  const isItsOwn = tokens[i - 1]?.isNew && tokens[i - 2]?.kind === 'has' && tokens[i - 3]?.isPronoun; // « il a une souris grise »
  if (isAnimal && (isItsOwn || tokens[i - 1]?.kind === 'other')) return { ...token, kind: 'unknown', isAside: true };
  const isMany = isAnimal && /s$/.test(token.typed) && token.typed !== token.word;
  const before = neighbour(tokens, i, -1, ['size', 'colour']);
  return isMany && !before?.isOwn ? { ...token, kind: 'unknown', isAside: true } : token;
}

/** « il s'appelle Blanche », « un harnais rouge » : jusqu'à la suite de la phrase, ce n'est pas la couleur de son poil. */
function skipAside(token, i, tokens) {
  const isItsPart = ({ isWith }, at) => isWith && tokens.slice(0, at).some(({ isThing }) => isThing); // « une couverture bleue avec des étoiles »
  const isEnd = (word, at) => (['stop', 'and', 'but'].includes(word.kind) && !isItsPart(word, at)) || word.isPronoun
    || (word.kind === 'article' && tokens[at - 1]?.kind === 'colour'); // « un manteau rouge le ventre blanc »
  const start = tokens.slice(0, i + 1).map(isEnd).lastIndexOf(true) + 1;
  const isBefore = token.kind === 'colour' && token.isEnglish && tokens[i + 1]?.isAside; // « a red blanket »
  return isBefore || tokens.slice(start, i).some(({ isAside }) => isAside) ? [] : token;
}

/** « mon chien Rex est noir » : le mot après l'animal, juste avant « est » ou « a », c'est son nom. */
function skipItsName(token, i, tokens) {
  const isName = token.kind === 'unknown' || (token.kind === 'colour' && token.isCapital); // mais « mon chien noir est… »
  return isName && tokens[i - 1]?.kind === 'subject' && ['is', 'has'].includes(tokens[i + 1]?.kind) ? [] : token;
}

/** « Rex est noir », « Luna has… », « Chaussette a… » : un mot sans article en tête de phrase, c'est le nom de l'animal. */
const NOT_NAMES = ['y', 'c', 'ceci', 'lequel', 'laquelle', 'ou', 'quand', 'comment', 'there', 'here', 'where', 'why', 'how', 'who', 'something', 'someone', 'which'];
function readItsName(token, i, tokens) {
  const [next, after] = tokens.slice(i + 1);
  if (!isStart(tokens, i)) return token;
  const isWord = STARTS.includes(next?.typed) && token.kind === 'unknown' && !token.isPerson && !token.isFix && !NOT_NAMES.includes(token.typed);
  const isOwner = ['a', 'has'].includes((next?.isPronoun ? after : next)?.typed) || (next?.typed === 'is' && /s$/.test(token.typed)); // « Socks is black »
  return isWord || (token.isMarking && isOwner) ? { kind: 'subject' } : token; // mais « liste est trop large »
}

/** « Caramel a le dos noir » : une couleur en tête de phrase, qui « a » ou « est » d'une autre, c'est l'animal. */
function readPetName(token, i, tokens) {
  const isThis = tokens[i + 1]?.typed === 'c' && tokens[i + 2]?.kind === 'is'; // « Roux c'est mon voisin »
  const isDoing = isStart(tokens, i) && tokens[i + 1]?.kind === 'unknown' && !tokens.some(({ kind }) => ['zone', 'mark'].includes(kind)); // « Caramel dort »
  const isWithName = isStart(tokens, i) && tokens[i + 1]?.kind === 'and' && tokens[i + 2]?.isCapital; // « Roux et Blanche sont mes chats »
  if ((isDoing || isWithName) && token.kind === 'colour') return { kind: 'unknown' };
  if (!isStart(tokens, i) || token.kind !== 'colour' || !(isThis || STARTS.includes(tokens[i + 1]?.typed))) return token;
  if (isThis) return neighbour(tokens, i + 2, 1)?.kind === 'unknown' ? { kind: 'unknown' } : token;
  if (tokens.slice(i + 2).some(({ kind }) => kind === 'colour')) return { kind: 'subject' };
  return ['unknown', 'subject'].includes(neighbour(tokens, i + 1, 1)?.kind) ? { kind: 'unknown' } : token; // « Blanche est ma lapine »
}

/** « mon alezan a une liste », « my golden has… », « mon chat c'est un noir et blanc » : l'animal, de cette couleur. */
function readColouredPet(token, i, tokens) {
  if (token.kind !== 'colour') return token;
  const isOwner = tokens[i - 1]?.isOwn && ['a', 'has'].includes(tokens[i + 1]?.typed);
  const isThis = tokens[i - 2]?.typed === 'c' || (tokens[i - 2]?.kind === 'is' && tokens[i - 3]?.typed === 'c');
  const isOne = tokens[i - 1]?.isNew && isThis && tokens.slice(0, i).some(({ kind, isPronoun }) => kind === 'subject' && !isPronoun);
  return isOwner || isOne ? [{ kind: 'subject' }, token] : token;
}

const PEOPLE = ['j', 'je', 'i', 'tu', 'you'];

/** « il dort sur le dos », « il aime le chocolat », « caresse son oreille » : ce qu'il fait ou ce qu'on lui fait, pas comment il est. */
export function isStory(words) {
  if (words.some(({ kind }) => ['mark', 'put', 'forgot', 'instead'].includes(kind))) return false;
  const isDoing = (i) => {
    const verb = neighbour(words, i, 1, ['has', 'ne', 'filler', 'article']);
    return verb?.kind === 'unknown' && !verb.isCopy && !verb.isFix && !verb.isSwap; // mais « elle descend sur la joue »
  };
  const isDone = (i) => words[i].typed === 's' && words[i + 1]?.kind === 'is' && words[i + 2]?.kind === 'unknown'; // « elle s'est blessée »
  if (words.some(({ isSwap, isKeep, isFix, kind }) => isSwap || isKeep || (isFix && kind === 'unknown'))) return false; // « tu peux inverser les oreilles », « je me suis trompé »
  return words.some((word, i) => word.isStory || isDone(i) || ((word.kind === 'subject' || word.isPerson || PEOPLE.includes(word.typed)) && isDoing(i)));
}

const RULES = [skipOwner, skipPerson, skipName, skipMine, skipOthers, skipNight, skipClothes, readItsName, skipItsName, skipAside, readPetName, readColouredPet];

/** Les mots d'une phrase, sans ce qui se dit de quelqu'un ou de quelque chose d'autre. */
export const settleAside = (tokens) => applyRules(tokens, RULES);
