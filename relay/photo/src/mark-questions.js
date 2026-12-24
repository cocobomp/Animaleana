// Les questions fermées sur les marques et les yeux d'un animal : pour chacune, le modèle donne une probabilité à chaque
// réponse permise, et rien d'autre. Une question coûte environ 0,35 « neurone », et la photo 1,1 pour toutes les questions.

import { SPOTS, SPOT_COLOURS, TOPICS } from './mark-topics.js';
import { short } from './questions.js';

/** Les couleurs dites en mots clairs pour le modèle. */
const SAY = { red: 'orange or reddish', chocolate: 'dark brown', lightGrey: 'light grey', darkGrey: 'dark grey' };
/** Les couleurs d'yeux possibles. Une vache, une chèvre et un mouton gardent leurs yeux sombres : pas de question. */
const IRIS = {
  cat: ['blue', 'green', 'yellow', 'orange', 'brown'], dog: ['brown', 'blue', 'yellow'], rabbit: ['brown', 'blue'], horse: ['brown', 'blue'],
};
/** La petite tache cherchée sur un animal clair et uni. Sur un animal foncé, elle est blanche. */
const DARK_SPOT = 'dark or orange';
const PALE = new Set(['white', 'cream', 'lightGrey']);
/** Une queue trop courte pour avoir un bout ou un anneau : elle est marquée, ou non. */
const SHORT_TAILS = new Set(['rabbit', 'goat', 'sheep']);
const LONG_TAIL_ONLY = new Set(['tip', 'ring']);

const choice = (instructions, criteria) => ({ type: 'choice', instructions, criteria });
const FACES = choice('Its muzzle points', { camera: 'to us', left: 'left', right: 'right', away: 'away' });
const HEAD_AT = choice('Its head is at which end of its body in the picture?', { left: 'left', right: 'right', middle: 'middle' });

function irisQuestions(species) {
  if (!IRIS[species]) return [];
  const colours = Object.fromEntries(IRIS[species].map((c) => [c, c]));
  return ['left', 'right'].map((place) => [
    `iris.${place}`, choice(`Iris of the eye on the ${place} of the picture?`, { ...colours, unseen: 'closed, hidden or unclear' }),
  ]);
}

const topicQuestions = (topics, name, words) => Object.entries(topics).map(([id, { ask, options }]) => [
  `${id}.${name}`, choice(ask(words), Object.fromEntries(Object.entries(options).map(([key, [says]]) => [key, says]))),
]);

function spotQuestions([ground]) {
  if (!PALE.has(ground.name)) return topicQuestions(SPOTS, 'spot', 'white');
  return [...topicQuestions(SPOTS, 'spot', DARK_SPOT), ['spotColour', choice('What colour is this spot?', { ...SPOT_COLOURS, none: 'no spot' })]];
}

function forShortTail([id, question]) {
  if (!id.startsWith('tail.')) return [id, question];
  const criteria = Object.fromEntries(Object.entries(question.criteria).filter(([key]) => !LONG_TAIL_ONLY.has(key)));
  return [id, { ...question, criteria }];
}

/** Ce que le modèle sait déjà de l'animal : son espèce et sa robe en quelques mots (réponse à la première question). */
export const petInWords = (who) => `The ${who.species} in the photo. Its coat: ${short(who.coat) || 'unknown'}.`;

/** Les questions à poser, par identifiant. palette : le fond de la robe, puis les couleurs des marques (coat-palette.js). */
export function markQuestions(species, palette) {
  const marks = palette.length > 1
    ? palette.slice(1).flatMap(({ name }) => topicQuestions(TOPICS, name, SAY[name] ?? name))
    : spotQuestions(palette);
  const asked = SHORT_TAILS.has(species) ? marks.map(forShortTail) : marks;
  return Object.fromEntries([['faces', FACES], ['headAt', HEAD_AT], ...irisQuestions(species), ...asked]);
}
