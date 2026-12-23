// Chevaux ajoutés à la demande de la joueuse (moreBreeds.js) ; même format que species.js (type, build : horseLook.js).
import { ENGLAND, robe as C } from './breedSheet.js';

const WHITE_LEGS = 0xf5f1e9;

export const MORE_HORSES = [
  {
    id: 'shire', name: { fr: 'Shire', en: 'Shire horse' }, origin: 'angleterre', homeShop: true, rarity: 3, scale: 1.14, fluff: 1.1, type: 'draft', feathers: 1, face: 'blaze', priceMul: 1.25,
    build: { legs: 0.99, girth: 1.2, bone: 1.36, neck: 1.02, neckW: 1.22, head: 1.06, croup: 1.14 }, // (le plus haut des chevaux : moins trapu que le percheron)
    from: ENGLAND, temper: ['calm', 'cuddly'],
    desc: { fr: 'Le plus grand cheval du monde, avec de longs poils blancs sur les pieds. Un géant tout doux.', en: 'The tallest horse in the world, with long white feathers on its feet. A gentle giant.' },
    pattern: 'socks',
    colors: [
      C('Bai', 'Bay', 0x5f3119, WHITE_LEGS, { mane: 0x120c09, stockings: true }), C('Noir', 'Black', 0x1a1615, WHITE_LEGS, { mane: 0x0c0a09, stockings: true }),
      C('Gris', 'Grey', 0x9b9a98, WHITE_LEGS, { mane: 0x55524f, stockings: true, dapple: true, grey: true }),
    ],
  },
  {
    id: 'rocky_mountain', name: { fr: 'Rocky Mountain Horse', en: 'Rocky Mountain Horse' }, origin: 'kentucky', homeShop: true, rarity: 3, scale: 0.94, type: 'warmblood', maneStyle: 'thick', priceMul: 1.2,
    build: { legs: 0.96, girth: 1.04, neck: 0.98, mane: 1.5, tail: 1.2, maneN: 1.3 },
    from: { flag: '🇺🇸', fr: 'États-Unis (Kentucky)', en: 'United States (Kentucky)' }, temper: ['calm', 'cuddly'],
    desc: { fr: 'Robe chocolat et crinière presque blanche ! Très confortable à monter.', en: 'A chocolate coat with an almost white mane! Very smooth to ride.' },
    pattern: 'solid',
    colors: [
      C('Chocolat crins blancs', 'Silver chocolate', 0x43291d, 0x43291d, { mane: 0xeee2ca }), C('Bai', 'Bay', 0x6b3920, 0x6b3920, { mane: 0x150e0a }),
    ],
  },
  {
    id: 'lipizzan', name: { fr: 'Lipizzan', en: 'Lipizzan' }, origin: 'alpes', homeShop: true, rarity: 3, scale: 0.94, type: 'baroque', profile: 'convex', maneStyle: 'normal', priceMul: 1.3,
    build: { mane: 1.25, maneN: 1.2, tail: 1.2, girth: 1.08, legs: 0.95 },
    from: { flag: '🇸🇮', fr: 'Slovénie (Lipica)', en: 'Slovenia (Lipica)' }, temper: ['calm', 'curious'],
    desc: { fr: 'Le danseur de Vienne : il naît sombre, devient blanc et sait faire des sauts d\'école.', en: 'The dancer of Vienna: born dark, it turns white and can learn the airs above the ground.' },
    pattern: 'solid',
    colors: [
      C('Gris blanc', 'White grey', 0xe9e6df, 0xe9e6df, { mane: 0xf0ece4, dapple: false, grey: true }), C('Bai brun', 'Dark bay', 0x47281a, 0x47281a, { mane: 0x120c09 }),
    ],
  },
  {
    id: 'exmoor', name: { fr: 'Poney Exmoor', en: 'Exmoor pony' }, origin: 'angleterre', homeShop: true, rarity: 2, scale: 0.76, fluff: 1.15, type: 'pony', maneStyle: 'thick', face: 'none', priceMul: 0.9,
    build: { neckW: 1.14, girth: 1.14, mane: 1.45, maneN: 1.5, tail: 1.3 },
    from: { flag: '🇬🇧', fr: 'Angleterre (landes d\'Exmoor)', en: 'England (Exmoor)' }, temper: ['stubborn', 'curious'],
    desc: { fr: 'Un poney des landes au nez clair, comme trempé dans la farine. Il ne craint ni pluie ni neige.', en: 'A moorland pony with a pale nose that looks dipped in flour. Rain or snow, it does not mind.' },
    pattern: 'solid',
    colors: [
      C('Bai pangaré', 'Mealy bay', 0x6a3f25, 0x6a3f25, { mane: 0x17100c, mealy: 0.6 }), C('Bai brun pangaré', 'Mealy brown', 0x442a1b, 0x442a1b, { mane: 0x120d0a, mealy: 0.6 }),
    ],
  },
];
