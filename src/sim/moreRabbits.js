// Lapins ajoutés à la demande de la joueuse (moreBreeds.js) ; leurs formes sont dans rabbitLook.js, leurs dessins dans
// src/game/models/rabbitDrawings.js.
import { ENGLAND, robe as C } from './breedSheet.js';

const WHITE_RABBIT = 0xf4f2ec;
export const MORE_RABBITS = [
  {
    id: 'hollandais', name: { fr: 'Hollandais', en: 'Dutch' }, origin: null, rarity: 1, scale: 0.9,
    from: { flag: '🇳🇱', fr: 'Pays-Bas', en: 'Netherlands' }, temper: ['calm', 'cuddly'],
    desc: { fr: 'Joues colorées, liste blanche et ceinture blanche : on le reconnaît de loin. Très doux.', en: 'Coloured cheeks, a white blaze and a white belt: you know it at once. Very gentle.' },
    pattern: 'dutch',
    colors: [
      C('Noir et blanc', 'Black and white', WHITE_RABBIT, 0x1e1a19), C('Bleu et blanc', 'Blue and white', WHITE_RABBIT, 0x6f7681),
      C('Chocolat et blanc', 'Chocolate and white', WHITE_RABBIT, 0x54372a), C('Fauve et blanc', 'Fawn and white', WHITE_RABBIT, 0xb9803f),
    ],
  },
  {
    id: 'papillon_anglais', name: { fr: 'Papillon anglais', en: 'English Spot' }, origin: 'angleterre', homeShop: true, rarity: 2, scale: 1,
    from: ENGLAND, temper: ['playful', 'curious'],
    desc: { fr: 'Un papillon sur le nez, une raie sur le dos et des taches partout. Il adore courir.', en: 'A butterfly on its nose, a stripe down its back and spots all over. It loves to run.' },
    pattern: 'butterfly',
    colors: [
      C('Noir', 'Black', WHITE_RABBIT, 0x1b1817), C('Bleu', 'Blue', WHITE_RABBIT, 0x69717c), C('Chocolat', 'Chocolate', WHITE_RABBIT, 0x503426),
    ],
  },
  {
    id: 'californien', name: { fr: 'Californien', en: 'Californian' }, origin: null, rarity: 1, scale: 1.12,
    from: { flag: '🇺🇸', fr: 'États-Unis (Californie)', en: 'United States (California)' }, temper: ['calm', 'cuddly'],
    desc: { fr: 'Blanc comme neige, le nez, les oreilles et les pattes noirs. Ses petits naissent tout blancs.', en: 'White as snow with a black nose, ears and feet. Its babies are born all white.' },
    pattern: 'points',
    colors: [C('Extrémités noires', 'Black points', 0xf6f4ef, 0x231d1b, { eye: 0xb03a48 }), C('Extrémités chocolat', 'Chocolate points', 0xf6f4ef, 0x5a3c2d, { eye: 0xb03a48 })],
  },
  {
    id: 'hotot', name: { fr: 'Blanc de Hotot', en: 'Blanc de Hotot' }, origin: null, rarity: 3, scale: 1.05,
    from: { flag: '🇫🇷', fr: 'France (Normandie)', en: 'France (Normandy)' }, temper: ['curious', 'playful'],
    desc: { fr: 'Tout blanc, les yeux soulignés de noir comme au crayon. Une race rare.', en: 'Pure white with eyes that look drawn in black eyeliner. A rare breed.' },
    pattern: 'rings',
    colors: [C('Blanc, yeux cerclés', 'White, ringed eyes', 0xf7f5f1, 0x1a1615)],
  },
];
