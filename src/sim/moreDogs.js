// Chiens ajoutés à la demande de la joueuse (moreBreeds.js) ; leurs formes sont dans dogLook.js.
import { CHINA, ENGLAND, GERMANY, robe as C } from './breedSheet.js';

export const MORE_DOGS = [
  {
    id: 'sheltie', herder: true, name: { fr: 'Berger des Shetland', en: 'Shetland sheepdog' }, origin: 'angleterre', homeShop: true, rarity: 2, scale: 0.7, fluff: 1.25, earType: 'semi',
    from: { flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', fr: 'Écosse (îles Shetland)', en: 'Scotland (Shetland Isles)' }, temper: ['curious', 'cuddly'],
    desc: { fr: 'Le « sheltie » : un petit colley à grande crinière, champion d\'agility.', en: 'The “sheltie”: a small collie with a big mane, and an agility star.' },
    pattern: 'bicolor',
    colors: [
      C('Fauve charbonné et blanc', 'Sable and white', 0xb8743a, 0xf5f0e6), C('Tricolore', 'Tricolour', 0x181514, 0xf5f0e6, { pattern: 'tricolor', third: 0xb0682f }),
      C('Bleu merle', 'Blue merle', 0x9198a2, 0xf5f0e6, { pattern: 'tricolor', third: 0x26282c, eye: 0x6fb6e8 }), C('Noir et blanc', 'Black and white', 0x191615, 0xf5f0e6),
    ],
  },
  {
    id: 'dobermann', name: { fr: 'Dobermann', en: 'Dobermann' }, origin: null, rarity: 2, scale: 1.15, legs: 1.15, snout: 1.15,
    from: GERMANY, temper: ['curious', 'stubborn'],
    desc: { fr: 'Élégant, rapide et très attaché à sa famille. Ses oreilles restent naturelles.', en: 'Elegant, fast and devoted to its family. Its ears stay natural.' },
    pattern: 'tan',
    colors: [C('Noir et feu', 'Black and rust', 0x1a1613, 0xa8602c), C('Marron et feu', 'Brown and rust', 0x4c2a1a, 0xb5753f)],
  },
  {
    id: 'dogue_allemand', name: { fr: 'Dogue allemand', en: 'Great Dane' }, origin: null, rarity: 2, scale: 1.42, legs: 1.2,
    from: GERMANY, temper: ['calm', 'cuddly'],
    desc: { fr: 'Un des plus grands chiens du monde, et l\'un des plus doux.', en: 'One of the tallest dogs in the world, and one of the gentlest.' },
    pattern: 'solid',
    colors: [
      C('Fauve', 'Fawn', 0xc99b62, 0xc99b62), C('Arlequin', 'Harlequin', 0xf3f0ea, 0x1d1a18, { pattern: 'patches' }),
      C('Bleu', 'Blue', 0x5e6670, 0x5e6670), C('Noir', 'Black', 0x181514, 0x181514),
    ],
  },
  {
    id: 'basset', name: { fr: 'Basset hound', en: 'Basset hound' }, origin: 'angleterre', homeShop: true, rarity: 1, scale: 0.85, legs: 0.55, snout: 1.1,
    from: ENGLAND, temper: ['calm', 'stubborn'],
    desc: { fr: 'Pattes courtes, oreilles immenses et regard tendre. Il suit une odeur partout.', en: 'Short legs, huge ears and a tender look. It follows a scent anywhere.' },
    pattern: 'tricolor',
    colors: [
      C('Tricolore', 'Tricolour', 0xa9622d, 0xf4efe6, { third: 0x1d1917 }), C('Blanc et roux', 'White and red', 0xf4efe6, 0xb0612c, { pattern: 'patches' }),
      C('Blanc et citron', 'White and lemon', 0xf4efe6, 0xd9b26e, { pattern: 'patches' }),
    ],
  },
  {
    id: 'braque_weimar', name: { fr: 'Braque de Weimar', en: 'Weimaraner' }, origin: null, rarity: 2, scale: 1.12, legs: 1.12, snout: 1.1,
    from: GERMANY, temper: ['playful', 'curious'],
    desc: { fr: 'Le « fantôme gris » : robe argentée et yeux d\'ambre. Il adore courir.', en: 'The “grey ghost”: a silver coat and amber eyes. It loves to run.' },
    pattern: 'solid',
    colors: [C('Gris argenté', 'Silver grey', 0xa39790, 0xa39790, { eye: 0xa9803f }), C('Gris souris', 'Mouse grey', 0x7e736d, 0x7e736d, { eye: 0x9c7436 })],
  },
  {
    id: 'chow_chow', name: { fr: 'Chow-chow', en: 'Chow chow' }, origin: null, rarity: 3, scale: 0.88, fluff: 1.5, snout: 0.7, earType: 'pointed', tailType: 'curl',
    from: CHINA, temper: ['calm', 'stubborn'],
    desc: { fr: 'Une crinière de lion et la langue bleue ! Calme et un peu secret.', en: 'A lion\'s mane and a blue tongue! Calm and a little secretive.' },
    pattern: 'solid',
    colors: [C('Rouge', 'Red', 0xb5622a, 0xd9995c), C('Crème', 'Cream', 0xecd9b8, 0xf4e8d0), C('Cannelle', 'Cinnamon', 0xc79a74, 0xdcbc9c), C('Noir', 'Black', 0x1c1816, 0x1c1816)],
  },
  {
    id: 'shih_tzu', name: { fr: 'Shih tzu', en: 'Shih tzu' }, origin: null, rarity: 1, scale: 0.48, fluff: 1.4, snout: 0.3, legs: 0.75, tailType: 'curl',
    from: CHINA, temper: ['cuddly', 'playful'],
    desc: { fr: 'Une petite boule de poils au nez plat, câline du matin au soir. À brosser souvent.', en: 'A little flat-nosed ball of fluff, cuddly all day long. Brush it often.' },
    pattern: 'patches',
    colors: [C('Blanc et noir', 'White and black', 0xf5f1ea, 0x231e1c), C('Blanc et doré', 'White and gold', 0xf5f1ea, 0xc08a4e), C('Blanc et gris', 'White and grey', 0xf5f1ea, 0x7c7672)],
  },
];
