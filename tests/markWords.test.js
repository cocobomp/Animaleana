// Le lecteur de phrases (src/sim/markWords.js) : ce que le jeu comprend quand on lui dit les marques d'un animal.
import { describe, expect, it } from 'vitest';

import { WORDS } from '../src/sim/markVocabulary.js';
import { readWords } from '../src/sim/markWords.js';
import { MARK_COLOURS, MARK_ZONES } from '../src/sim/ownMarks.js';
import { CORRECTIONS } from './fixtures/markPhrases/corrections.js';
import { ENGLISH } from './fixtures/markPhrases/english.js';
import { FRENCH } from './fixtures/markPhrases/french.js';
import { MISSPELT } from './fixtures/markPhrases/misspelt.js';
import { NOTHING } from './fixtures/markPhrases/nothing.js';

/** Au-delà, l'enfant sentirait l'attente après « OK ». (la plus lourde : 3 ms sur un Mac, 8 ms chez GitHub) */
const MAX_MEAN_MS = 40;
const MAX_LENGTH = 300;
const NOT_UNDERSTOOD = { orders: [], lacks: 'all' };

describe.each([
  ['en français', FRENCH], ['pour corriger', CORRECTIONS], ['avec des fautes, ou dicté', MISSPELT], ['en anglais', ENGLISH],
])('ce qu\'on dit %s', (_, table) => {
  it.each(table)('%s', (text, orders, missing = { lacks: null }) => {
    expect(readWords(text)).toEqual({ orders, ...missing });
  });
});

describe('ce qui n\'est pas une demande', () => {
  it.each(NOTHING.map((text) => [text.slice(0, 60), text]))('ne peint rien : %s', (_, text) => {
    expect(readWords(text)).toEqual(NOT_UNDERSTOOD);
  });

  it.each([[undefined], [null], [42], [{}], [[]]])('ne se casse pas sur %s', (value) => {
    expect(readWords(value)).toEqual(NOT_UNDERSTOOD);
  });

  it('ne lit pas plus loin que 300 caractères', () => {
    const start = 'une tache noire sur le dos. ';
    expect(readWords(`${start}${'bla '.repeat(MAX_LENGTH)}le ventre blanc`)).toEqual(readWords(start));
    expect(readWords(`${' '.repeat(MAX_LENGTH)}${start}`)).toEqual(NOT_UNDERSTOOD);
  });
});

describe('chaque mot de la liste', () => {
  const wordsOf = (kind) => [...WORDS].filter(([, meaning]) => meaning.kind === kind);

  it.each(wordsOf('zone').filter(([, { zone }]) => zone))('« %s » est un endroit', (word) => {
    const { orders, lacks } = readWords(WORDS.get(word).isEnglish ? `his ${word} is black` : `le ${word} est noir`);
    expect(lacks).toBeNull();
    expect(orders.length).toBeGreaterThan(0);
  });

  it.each(wordsOf('colour').filter(([, { color }]) => color))('« %s » est une couleur', (word, { color }) => {
    expect(readWords(`le dos ${word}`).orders).toEqual([{ do: 'add', zone: 'back', side: 'both', color, size: 'm' }]);
  });
});

describe('des mots au hasard', () => {
  const PHRASES = 3000;
  const MAX_WORDS = 14;
  const EXTRA = [',', '.', '!', 'c\'est', 'bidule', 'n\'a', '42', 'à', 'don\'t'];
  const SIDES = ['left', 'right', 'both', 'one'];
  const SIZES = ['s', 'm', 'l'];
  const EYES = ['blue', 'green', 'yellow', 'brown', 'orange'];
  const isColour = (color) => color in MARK_COLOURS;
  const isSpot = ({ zone, side }) => zone in MARK_ZONES && (MARK_ZONES[zone].isPair ? SIDES.includes(side) : side === 'both');
  const isAnywhere = ({ zone, side }) => zone === null && side === 'both';
  const RULES = {
    add: (order) => isSpot(order) && isColour(order.color) && SIZES.includes(order.size),
    remove: (order) => (isSpot(order) || isAnywhere(order)) && (order.color === null || isColour(order.color)),
    resize: (order) => (isSpot(order) || isAnywhere(order)) && SIZES.includes(order.size),
    coat: ({ color }) => isColour(color),
    shade: ({ by }) => by === 1 || by === -1,
    eyes: ({ side, color }) => SIDES.includes(side) && EYES.includes(color),
  };

  /** Toujours les mêmes phrases d'une fois à l'autre : le hasard part d'un nombre fixe (générateur de Lehmer). */
  function* randomPhrases() {
    const [FACTOR, MODULUS] = [48271, 2147483647];
    const words = [...WORDS.keys(), ...EXTRA];
    let seed = 1;
    const upTo = (max) => {
      seed = (seed * FACTOR) % MODULUS;
      return seed % max;
    };
    for (let i = 0; i < PHRASES; i++) yield Array.from({ length: 1 + upTo(MAX_WORDS) }, () => words[upTo(words.length)]).join(' ');
  }

  it('ne donnent que des ordres que le jeu connaît', () => {
    for (const phrase of randomPhrases()) {
      const { orders, lacks, heard } = readWords(phrase);
      expect(orders.filter((order) => !RULES[order.do]?.(order)), phrase).toEqual([]);
      expect(['place', 'colour'].includes(lacks), phrase).toBe(!!heard);
      if (lacks === 'place') expect(heard.zone === null && isColour(heard.color), phrase).toBe(true);
      if (lacks === 'colour') expect(isSpot(heard) && heard.color === null, phrase).toBe(true);
      if (lacks === 'all') expect(orders, phrase).toEqual([]);
      if (lacks === null) expect(orders.length, phrase).toBeGreaterThan(0);
    }
  });
});

describe('la vitesse', () => {
  const TRIES = 10;

  function timeOf(text) {
    const start = performance.now();
    readWords(text);
    return performance.now() - start;
  }

  /** Le temps moyen par phrase, chacune à son meilleur essai : un ordinateur occupé ailleurs ne compte pas. */
  function meanTime(texts) {
    const best = texts.map((text) => Math.min(...Array.from({ length: TRIES }, () => timeOf(text))));
    return best.reduce((sum, time) => sum + time, 0) / texts.length;
  }

  it('lit une phrase sans attente, même la plus lourde', () => {
    const ordinary = [...FRENCH, ...MISSPELT, ...ENGLISH].map(([text]) => text);
    const heavy = ['dos ', 'dos noir ', 'une tache et ', 'l\'autre patte blanche '].map((text) => text.repeat(MAX_LENGTH / text.length));
    expect(meanTime(ordinary)).toBeLessThan(MAX_MEAN_MS);
    expect(meanTime(heavy)).toBeLessThan(MAX_MEAN_MS);
  });
});
