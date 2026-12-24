// Le lecteur de phrases (src/sim/markWords.js) : ce que le jeu comprend quand on lui dit les marques d'un animal.
import { describe, expect, it } from 'vitest';

import { readWords } from '../src/sim/markWords.js';
import { ENGLISH } from './fixtures/markPhrases/english.js';
import { FRENCH } from './fixtures/markPhrases/french.js';
import { MISSPELT } from './fixtures/markPhrases/misspelt.js';
import { NOTHING } from './fixtures/markPhrases/nothing.js';

describe.each([['en français', FRENCH], ['avec des fautes, ou dicté', MISSPELT], ['en anglais', ENGLISH]])('ce qu\'on dit %s', (_, table) => {
  it.each(table)('%s', (text, orders, missing = { lacks: null }) => {
    expect(readWords(text)).toEqual({ orders, ...missing });
  });
});

describe('ce qui n\'est pas une demande', () => {
  it.each(NOTHING.map((text) => [text.slice(0, 60), text]))('ne peint rien : %s', (_, text) => {
    expect(readWords(text)).toEqual({ orders: [], lacks: 'all' });
  });
});
