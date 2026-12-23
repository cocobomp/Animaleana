// Chats ajoutés à la demande de la joueuse (moreBreeds.js) ; même format que catBreeds.js, formes dans catLook.js.
import { robe as C } from './breedSheet.js';

const BLUE = 0x3f86dc;
const COPPER = 0xd9822a;
const GOLD = 0xd8aa34;
const GREEN = 0x5fa858;

export const MORE_CATS = [
  {
    id: 'exotic', name: { fr: 'Exotic shorthair', en: 'Exotic Shorthair' }, origin: null, rarity: 2, scale: 1, fluff: 1.12, snout: 0.12, legs: 0.84, price: 160,
    earType: 'cat_small', from: { flag: '🇺🇸', fr: 'États-Unis', en: 'United States' },
    look: { hair: 'plush', head: 'flat', build: 'cobby', eyes: 'round' },
    temper: ['calm', 'cuddly'],
    desc: { fr: 'Le persan en pyjama : même bouille ronde, mais le poil court d\'une peluche.', en: 'The Persian in pyjamas: the same round face, with the short coat of a teddy bear.' },
    pattern: 'classic',
    colors: [
      C('Roux marbré', 'Red tabby', 0xd98f4c, 0xa8541f, { eye: COPPER }), C('Brun marbré', 'Brown tabby', 0x9a7750, 0x2f2219, { eye: COPPER }),
      C('Crème', 'Cream', 0xe9d3ab, 0xe9d3ab, { pattern: 'solid', eye: COPPER }), C('Bleu', 'Blue', 0x858e99, 0x858e99, { pattern: 'solid', eye: COPPER }),
    ],
  },
  {
    id: 'somali', name: { fr: 'Somali', en: 'Somali' }, origin: null, rarity: 3, scale: 0.94, fluff: 1.15, legs: 1.06, price: 190,
    earType: 'cat_big', from: { flag: '🇺🇸', fr: 'États-Unis et Canada', en: 'United States and Canada' },
    look: { hair: 'semi', head: 'modwedge', build: 'foreign', eyes: 'almond' },
    temper: ['playful', 'curious'],
    desc: { fr: 'Le cousin à poil long de l\'abyssin : un petit renard à la queue touffue.', en: 'The Abyssinian\'s long-haired cousin: a little fox with a bushy tail.' },
    pattern: 'ticked',
    colors: [
      C('Lièvre', 'Ruddy', 0xb06a36, 0x33200f, { eye: GREEN }), C('Roux', 'Sorrel', 0xc97f49, 0x74391b, { eye: GOLD }), C('Bleu', 'Blue', 0x9d938d, 0x4a505b, { eye: GREEN }),
    ],
  },
  {
    id: 'angora_turc', name: { fr: 'Angora turc', en: 'Turkish Angora' }, origin: null, rarity: 3, scale: 0.93, fluff: 1.18, legs: 1.06, price: 190,
    earType: 'cat_big', from: { flag: '🇹🇷', fr: 'Turquie (Ankara)', en: 'Turkey (Ankara)' },
    look: { hair: 'semi', head: 'modwedge', build: 'foreign', eyes: 'almond' },
    temper: ['curious', 'playful'],
    desc: { fr: 'Fin et soyeux, une queue en plumeau et parfois un œil bleu, un œil doré.', en: 'Slim and silky with a feather-duster tail, and sometimes one blue eye and one gold.' },
    pattern: 'solid',
    colors: [
      C('Blanc aux yeux vairons', 'Odd-eyed white', 0xf8f6f2, 0xf8f6f2, { eye: BLUE, eye2: GOLD }), C('Blanc aux yeux bleus', 'Blue-eyed white', 0xf7f5f0, 0xf7f5f0, { eye: BLUE }),
      C('Noir', 'Black', 0x1a1717, 0x1a1717, { eye: GOLD }), C('Roux et blanc', 'Red and white', 0xd4884a, 0xf5f2ec, { pattern: 'bicolor', eye: GOLD }),
    ],
  },
  {
    id: 'bleu_russe', name: { fr: 'Bleu russe', en: 'Russian Blue' }, origin: null, rarity: 2, scale: 0.95, legs: 1.06, price: 170,
    earType: 'cat_big', from: { flag: '🇷🇺', fr: 'Russie (Arkhangelsk)', en: 'Russia (Arkhangelsk)' },
    look: { hair: 'plush', head: 'modwedge', build: 'foreign', eyes: 'almond' },
    temper: ['shy', 'calm'],
    desc: { fr: 'Gris bleu aux reflets d\'argent, les yeux vert émeraude. Réservé, puis très fidèle.', en: 'Silvery blue-grey with emerald eyes. Shy at first, then very loyal.' },
    pattern: 'solid',
    colors: [C('Bleu argenté', 'Silver blue', 0x87909c, 0x87909c, { eye: GREEN })],
  },
];
