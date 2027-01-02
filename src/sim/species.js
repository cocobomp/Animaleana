// Espèces et races. Chaque race décrit son apparence (look) et sa robe.
// origin : lieu où la race est proposée en élevage local (null = refuge de la maison).

import { CAT_BREEDS } from './catBreeds.js';
import { MORE_BREEDS } from './moreBreeds.js';

// extra.m : forme masculine du nom français quand il est écrit au féminin (« Blanche » → « Blanc » pour un bouc ;
// coatName de src/ui/names.js). Le nom lui-même ne change pas : il est gardé dans les sauvegardes (look.colorName)
// et sert à retrouver la robe (modèles 3D, textures).
const C = (fr, en, coat, secondary, extra = {}) => ({ name: { fr, en }, coat, secondary, ...extra });

export const SPECIES = {
  horse: {
    id: 'horse',
    name: { fr: 'Cheval', en: 'Horse' },
    emoji: '🐴',
    lifespanYears: 28,
    adultYears: 4,
    rideYears: 3,
    rideable: true,
    litter: [1, 1],
    price: 400,
    walkSpeed: 1.6,
    runSpeed: 5,
    decay: { hunger: 1, thirst: 1.1, hygiene: 0.9, energy: 0.8, exercise: 1.2, affection: 0.8, grooming: 1.1 },
    actions: ['feed', 'water', 'brush', 'wash', 'shoe', 'clean', 'pet', 'treat', 'lunge', 'liberty', 'ride', 'follow'],
    training: ['jump', 'speed', 'dressage', 'endurance'],
    tricks: ['bow', 'back', 'hoof', 'smile'],
    model: {
      bodyLen: 1.5, bodyR: 0.36, legLen: 0.95, legR: 0.065, neckLen: 0.7, neckAngle: 0.85,
      headLen: 0.55, headR: 0.12, earType: 'horse', tailType: 'horse', snout: 1, mane: true,
    },
    // Races de chevaux. type : gabarit (src/sim/horseLook.js) ; temper : caractères les plus fréquents ;
    // from : pays d'origine (affiché à l'animalerie) ; homeShop : vendue aussi à l'animalerie de la maison ;
    // priceMul : prix à l'animalerie (race recherchée = plus chère). Options de robe : dun (raie de mulet),
    // points (crins et bas des membres noirs), maneCore (crinière en brosse bicolore du Fjord).
    breeds: [
      { id: 'selle_francais', name: { fr: 'Selle Français', en: 'Selle Français' }, origin: null, rarity: 1, scale: 1, type: 'warmblood',
        from: { flag: '🇫🇷', fr: 'France (Normandie)', en: 'France (Normandy)' }, temper: ['curious', 'calm'],
        pattern: 'socks', colors: [C('Bai', 'Bay', 0x7a4528, 0xf4efe6, { mane: 0x1b1410 }), C('Alezan', 'Chestnut', 0xa0522d, 0xf4efe6, { mane: 0x8a3f1f }), C('Gris', 'Grey', 0xb9b6b0, 0xe6e3dc, { mane: 0x8d8a85 }),
          C('Alezan brûlé', 'Liver chestnut', 0x5a2a16, 0xf4efe6, { mane: 0x47200f })] },
      { id: 'frison', name: { fr: 'Frison', en: 'Friesian' }, origin: null, rarity: 2, scale: 1.05, fluff: 1.05, type: 'baroque', feathers: 1, maneStyle: 'long', priceMul: 1.15,
        from: { flag: '🇳🇱', fr: 'Pays-Bas (Frise)', en: 'Netherlands (Friesland)' }, temper: ['calm', 'cuddly'],
        pattern: 'solid', colors: [C('Noir', 'Black', 0x151313, 0x151313, { mane: 0x0a0a0a })] },
      { id: 'arabe', name: { fr: 'Pur-sang arabe', en: 'Arabian' }, origin: null, rarity: 2, scale: 0.92, legs: 1.05, type: 'hotblood', profile: 'dish', tailSet: 1,
        from: { flag: '🇸🇦', fr: 'Péninsule arabique', en: 'Arabian Peninsula' }, temper: ['curious', 'playful'],
        pattern: 'solid', colors: [C('Gris clair', 'Light grey', 0xdedbd5, 0xdedbd5, { mane: 0xc9c5bf }), C('Alezan', 'Chestnut', 0xa8592f, 0xa8592f, { mane: 0x9a4c24 })] },
      { id: 'appaloosa', name: { fr: 'Appaloosa', en: 'Appaloosa' }, origin: null, rarity: 2, scale: 0.95, type: 'stock', build: { maneN: 0.6, mane: 0.7 },
        from: { flag: '🇺🇸', fr: 'États-Unis', en: 'United States' }, temper: ['calm', 'stubborn'],
        pattern: 'spots', colors: [C('Léopard', 'Leopard', 0xf1ece2, 0x3b2a20, { mane: 0x3b2a20 }), C('Couverture', 'Blanket', 0x7a4528, 0xf1ece2, { mane: 0x2a1c14 })] },
      { id: 'shetland', name: { fr: 'Poney Shetland', en: 'Shetland pony' }, origin: null, rarity: 1, scale: 0.58, legs: 0.85, fluff: 1.15, type: 'mini', maneStyle: 'thick', priceMul: 0.8,
        from: { flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', fr: 'Écosse (îles Shetland)', en: 'Scotland (Shetland Isles)' }, temper: ['stubborn', 'playful'],
        pattern: 'solid', colors: [C('Pie', 'Piebald', 0x2b211b, 0xf2eee8, { mane: 0x1b1410, pattern: 'patches' }), C('Isabelle', 'Dun', 0xc8a978, 0xc8a978, { mane: 0x5a4632 })] },
      { id: 'haflinger', name: { fr: 'Haflinger', en: 'Haflinger' }, origin: 'alpes', homeShop: true, rarity: 2, scale: 0.92, fluff: 1.08, type: 'cob', maneStyle: 'thick', face: 'blaze',
        build: { neck: 0.88, neckW: 1.2, head: 0.95, girth: 1.12, back: 0.93 }, // (trapu : encolure courte et épaisse, petite tête)
        from: { flag: '🇦🇹', fr: 'Autriche (Tyrol)', en: 'Austria (Tyrol)' }, temper: ['calm', 'cuddly'],
        pattern: 'socks', colors: [C('Alezan crins lavés', 'Flaxen chestnut', 0xb06a33, 0xf7f0e0, { mane: 0xf3e6c4 })] },
      { id: 'trait_breton', name: { fr: 'Trait breton', en: 'Breton draft' }, origin: 'bretagne', rarity: 2, scale: 1.08, fluff: 1.18, legs: 0.9, type: 'draft', feathers: 0.35,
        from: { flag: '🇫🇷', fr: 'France (Bretagne)', en: 'France (Brittany)' }, temper: ['calm', 'cuddly'],
        pattern: 'solid', colors: [C('Alezan', 'Chestnut', 0xa25a2a, 0xa25a2a, { mane: 0xead9b0 }), C('Rouan', 'Roan', 0x9c8a80, 0x9c8a80, { mane: 0x3a2e28 })] },
      { id: 'canadien', name: { fr: 'Cheval canadien', en: 'Canadian horse' }, origin: 'canada', rarity: 2, scale: 0.97, fluff: 1.08, type: 'cob', build: { legs: 0.95 },
        from: { flag: '🇨🇦', fr: 'Canada (Québec)', en: 'Canada (Quebec)' }, temper: ['calm', 'curious'],
        pattern: 'solid', colors: [C('Noir', 'Black', 0x1d1715, 0x1d1715, { mane: 0x0c0a09 }), C('Bai brun', 'Dark bay', 0x4a2a1a, 0x4a2a1a, { mane: 0x120c09 })] },
      { id: 'islandais', name: { fr: 'Cheval islandais', en: 'Icelandic horse' }, origin: 'islande', rarity: 2, scale: 0.86, fluff: 1.15, legs: 0.88, type: 'pony', maneStyle: 'thick',
        from: { flag: '🇮🇸', fr: 'Islande', en: 'Iceland' }, temper: ['curious', 'calm'],
        pattern: 'solid', colors: [C('Isabelle', 'Dun', 0xc9a66b, 0xc9a66b, { mane: 0x3a2b1e }), C('Palomino', 'Palomino', 0xd8b26a, 0xd8b26a, { mane: 0xf6ecd2 }), C('Pie', 'Pinto', 0x6b3b22, 0xf2eee8, { mane: 0xf2eee8, pattern: 'patches' })] },
      { id: 'kiso', name: { fr: 'Kiso', en: 'Kiso' }, origin: 'japon', rarity: 3, scale: 0.8, fluff: 1.1, type: 'pony', maneStyle: 'thick', build: { head: 1.1, legs: 0.85, back: 0.92, mane: 1.15 },
        from: { flag: '🇯🇵', fr: 'Japon (vallée de Kiso)', en: 'Japan (Kiso valley)' }, temper: ['calm', 'shy'],
        pattern: 'solid', colors: [C('Bai', 'Bay', 0x6e3f24, 0x6e3f24, { mane: 0x1a120d })] },
      { id: 'pur_sang', name: { fr: 'Pur-sang anglais', en: 'Thoroughbred' }, origin: 'angleterre', homeShop: true, rarity: 2, scale: 1, legs: 1.08, type: 'hotblood', priceMul: 1.1, build: { girth: 0.86, back: 1.0, neck: 1.08, head: 0.94, legs: 1.01 },
        from: { flag: '🇬🇧', fr: 'Angleterre', en: 'England' }, temper: ['playful', 'curious'],
        pattern: 'socks', colors: [C('Bai', 'Bay', 0x6e3a20, 0xf4efe6, { mane: 0x150f0b }), C('Alezan', 'Chestnut', 0xa4552a, 0xf4efe6, { mane: 0x93461f }), C('Bai brun', 'Dark bay', 0x3b2116, 0xf4efe6, { mane: 0x0f0a08 })] },
      { id: 'pre', name: { fr: 'Pure race espagnole', en: 'Andalusian' }, origin: 'andalousie', rarity: 3, scale: 0.98, fluff: 1.1, type: 'baroque', profile: 'convex', maneStyle: 'long', priceMul: 1.15, build: { crest: 1.6, neckW: 1.2, back: 0.9 },
        from: { flag: '🇪🇸', fr: 'Espagne (Andalousie)', en: 'Spain (Andalusia)' }, temper: ['cuddly', 'calm'],
        pattern: 'solid', colors: [C('Gris pommelé', 'Dapple grey', 0xc4c1bb, 0xc4c1bb, { mane: 0xe8e6e2 }), C('Noir', 'Black', 0x171414, 0x171414, { mane: 0x0b0a0a })] },
      { id: 'saddlebred', name: { fr: 'American Saddlebred', en: 'American Saddlebred' }, origin: 'kentucky', rarity: 2, scale: 1, legs: 1.06, type: 'hotblood', tailSet: 0.7, build: { neck: 1.15, crest: 1.1 },
        from: { flag: '🇺🇸', fr: 'États-Unis (Kentucky)', en: 'USA (Kentucky)' }, temper: ['playful', 'curious'],
        pattern: 'socks', colors: [C('Alezan', 'Chestnut', 0xa25129, 0xf4efe6, { mane: 0x8c3f1c })] },
      { id: 'quarter', name: { fr: 'Quarter horse', en: 'Quarter horse' }, origin: 'canada', homeShop: true, rarity: 2, scale: 0.95, fluff: 1.05, type: 'stock',
        from: { flag: '🇺🇸', fr: 'États-Unis', en: 'United States' }, temper: ['calm', 'cuddly'],
        pattern: 'socks', colors: [C('Bai', 'Bay', 0x7a4528, 0xf4efe6, { mane: 0x1b1410 }), C('Palomino', 'Palomino', 0xd5ab62, 0xf4efe6, { mane: 0xf3e6c4 })] },
      { id: 'criollo', name: { fr: 'Criollo', en: 'Criollo' }, origin: 'pampa', rarity: 2, scale: 0.88, fluff: 1.08, type: 'stock', build: { croup: 1.08 },
        from: { flag: '🇦🇷', fr: 'Argentine', en: 'Argentina' }, temper: ['calm', 'stubborn'],
        pattern: 'solid', colors: [C('Isabelle', 'Dun', 0xc19a63, 0xc19a63, { mane: 0x2e2218 }), C('Rouan', 'Roan', 0x8e7c74, 0x8e7c74, { mane: 0x2a201b })] },
      { id: 'stock_horse', name: { fr: 'Australian stock horse', en: 'Australian stock horse' }, origin: 'australie', rarity: 2, scale: 0.97, type: 'stock', build: { croup: 1.08, legs: 0.98 },
        from: { flag: '🇦🇺', fr: 'Australie', en: 'Australia' }, temper: ['calm', 'curious'],
        pattern: 'socks', colors: [C('Bai', 'Bay', 0x744226, 0xf4efe6, { mane: 0x18110c })] },
      // --- Vague 3 : nouvelles races (Franches-Montagnes demandé par les joueurs).
      { id: 'franches_montagnes', name: { fr: 'Franches-Montagnes', en: 'Franches-Montagnes' }, origin: 'alpes', homeShop: true, rarity: 1, scale: 0.97, type: 'cob', face: 'stripe', priceMul: 0.9,
        build: { neckW: 1.26, crest: 1.3, back: 0.9, legs: 0.88, croup: 1.14, head: 1.02 }, // compact, encolure épaisse
        from: { flag: '🇨🇭', fr: 'Suisse (Jura)', en: 'Switzerland (Jura)' }, temper: ['calm', 'cuddly'],
        pattern: 'solid', colors: [C('Bai', 'Bay', 0x6e3c22, 0x6e3c22, { mane: 0x17100c }), C('Alezan', 'Chestnut', 0x9e5328, 0x9e5328, { mane: 0x8a4220 }), C('Bai brun', 'Dark bay', 0x40241a, 0x40241a, { mane: 0x0f0a08 })] },
      { id: 'camargue', name: { fr: 'Camargue', en: 'Camargue horse' }, origin: null, rarity: 2, scale: 0.9, type: 'cob', maneStyle: 'thick', profile: 'square', priceMul: 0.9,
        build: { girth: 1.04, legs: 0.93, bone: 1.1, back: 0.88, head: 1.07, mane: 1.5, maneN: 1.6 }, // tête carrée, dos court, crins abondants
        from: { flag: '🇫🇷', fr: 'France (Camargue)', en: 'France (Camargue)' }, temper: ['calm', 'curious'],
        pattern: 'solid', colors: [C('Gris clair', 'Light grey', 0xdcd9d2, 0xdcd9d2, { mane: 0xeeece7, dapple: false })] },
      { id: 'lusitanien', name: { fr: 'Lusitanien', en: 'Lusitano' }, origin: 'andalousie', rarity: 3, scale: 0.96, type: 'baroque', profile: 'convex', maneStyle: 'long', priceMul: 1.15, build: { neck: 1.05, crest: 1.45, head: 1.04 },
        from: { flag: '🇵🇹', fr: 'Portugal', en: 'Portugal' }, temper: ['calm', 'cuddly'],
        pattern: 'solid', colors: [C('Gris truité', 'Flea-bitten grey', 0xd9d5ce, 0xd9d5ce, { mane: 0xe2dfda, dapple: false, flea: true }), C('Bai', 'Bay', 0x6a3a20, 0x6a3a20, { mane: 0x140e0a }), C('Isabelle', 'Buckskin', 0xc9a463, 0xc9a463, { mane: 0x1a1410, points: true, dun: false })] },
      { id: 'merens', name: { fr: 'Mérens', en: 'Merens' }, origin: null, rarity: 2, scale: 0.94, type: 'cob', maneStyle: 'thick', feathers: 0.25,
        from: { flag: '🇫🇷', fr: 'France (Ariège, Pyrénées)', en: 'France (Ariège, Pyrenees)' }, temper: ['calm', 'stubborn'],
        pattern: 'solid', colors: [C('Noir', 'Black', 0x161312, 0x161312, { mane: 0x0b0a0a })] },
      { id: 'fjord', name: { fr: 'Fjord', en: 'Fjord horse' }, origin: null, rarity: 2, scale: 0.9, type: 'cob', maneStyle: 'brush', build: { neckW: 1.22, legs: 0.88 },
        from: { flag: '🇳🇴', fr: 'Norvège', en: 'Norway' }, temper: ['calm', 'cuddly'],
        pattern: 'solid', colors: [C('Isabelle', 'Brown dun', 0xbf9f66, 0xbf9f66, { mane: 0xf0e6cc, maneCore: 0x2a1f17, dun: true, points: true, mealy: 0.25 }),
          C('Souris', 'Grullo', 0x8f857a, 0x8f857a, { mane: 0xe6e1d6, maneCore: 0x1e1a17, dun: true, points: true, mealy: 0.2 })] },
      { id: 'connemara', name: { fr: 'Poney Connemara', en: 'Connemara pony' }, origin: 'angleterre', homeShop: true, rarity: 2, scale: 0.86, type: 'pony', build: { legs: 0.95 },
        from: { flag: '🇮🇪', fr: 'Irlande (Connemara)', en: 'Ireland (Connemara)' }, temper: ['curious', 'calm'],
        pattern: 'solid', colors: [C('Gris', 'Grey', 0xcfccc5, 0xcfccc5, { mane: 0xdedbd5 }), C('Isabelle', 'Dun', 0xc6a46c, 0xc6a46c, { mane: 0x2f2419 }), C('Bai', 'Bay', 0x6c3c22, 0x6c3c22, { mane: 0x17100c })] },
      { id: 'welsh', name: { fr: 'Poney Welsh', en: 'Welsh pony' }, origin: 'angleterre', homeShop: true, rarity: 1, scale: 0.8, type: 'pony', profile: 'dish', tailSet: 0.4,
        from: { flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', fr: 'Pays de Galles', en: 'Wales' }, temper: ['playful', 'curious'],
        pattern: 'socks', colors: [C('Alezan', 'Chestnut', 0xa85a2c, 0xf4efe6, { mane: 0xc98a52 }), C('Gris', 'Grey', 0xd3d0ca, 0xe6e3dc, { mane: 0xe9e7e2 }), C('Palomino', 'Palomino', 0xd9b26a, 0xf4efe6, { mane: 0xf5ead0 })] },
      { id: 'percheron', name: { fr: 'Percheron', en: 'Percheron' }, origin: null, rarity: 2, scale: 1.06, type: 'draft', build: { mane: 1 },
        from: { flag: '🇫🇷', fr: 'France (Perche, Normandie)', en: 'France (Perche, Normandy)' }, temper: ['calm', 'cuddly'],
        pattern: 'solid', colors: [C('Gris pommelé', 'Dapple grey', 0xb3b0aa, 0xc8c5bf, { mane: 0x8e8a85 }), C('Noir', 'Black', 0x1a1716, 0x1a1716, { mane: 0x0c0a09 })] },
      { id: 'comtois', name: { fr: 'Comtois', en: 'Comtois' }, origin: null, rarity: 2, scale: 0.96, type: 'draft', maneStyle: 'thick', feathers: 0.3, build: { legs: 0.88 },
        from: { flag: '🇫🇷', fr: 'France (Franche-Comté, Jura)', en: 'France (Franche-Comté, Jura)' }, temper: ['calm', 'stubborn'],
        pattern: 'solid', colors: [C('Alezan crins lavés', 'Flaxen chestnut', 0x7c4123, 0x7c4123, { mane: 0xeedcb2 }), C('Bai', 'Bay', 0x5c321c, 0x5c321c, { mane: 0x120c09 })] },
      { id: 'boulonnais', name: { fr: 'Boulonnais', en: 'Boulonnais' }, origin: null, rarity: 3, scale: 1.04, type: 'draft', build: { girth: 1.2, bone: 1.3, head: 1.02, neck: 0.95 },
        from: { flag: '🇫🇷', fr: 'France (Boulonnais, Côte d\'Opale)', en: 'France (Boulonnais, Opal Coast)' }, temper: ['cuddly', 'calm'],
        pattern: 'solid', colors: [C('Gris', 'Grey', 0xd2cfc9, 0xd2cfc9, { mane: 0xe6e3de, dapple: false })] },
      { id: 'trotteur_francais', name: { fr: 'Trotteur français', en: 'French Trotter' }, origin: null, rarity: 1, scale: 0.99, type: 'warmblood', build: { girth: 0.93, legs: 1.03, neck: 1.04, back: 1.08, croup: 0.94, crest: 0.85, head: 1.05 },
        from: { flag: '🇫🇷', fr: 'France (Normandie)', en: 'France (Normandy)' }, temper: ['playful', 'stubborn'],
        pattern: 'socks', colors: [C('Bai', 'Bay', 0x6a3a20, 0xf4efe6, { mane: 0x140e0a }), C('Alezan', 'Chestnut', 0x9c5029, 0xf4efe6, { mane: 0x8a4220 }), C('Bai brun', 'Dark bay', 0x3e2416, 0xf4efe6, { mane: 0x0e0a08 }),
          C('Noir pangaré', 'Mealy black', 0x1f1814, 0xf4efe6, { mane: 0x0c0a09, mealy: 0.45 })] },
      { id: 'paint', name: { fr: 'Paint horse', en: 'Paint Horse' }, origin: 'kentucky', rarity: 2, scale: 0.93, type: 'stock',
        from: { flag: '🇺🇸', fr: 'États-Unis', en: 'United States' }, temper: ['calm', 'curious'],
        pattern: 'patches', colors: [C('Pie alezan', 'Sorrel tobiano', 0xa0522d, 0xf4f1ea, { mane: 0xe8e2d6 }), C('Pie noir', 'Black tobiano', 0x1c1715, 0xf4f1ea, { mane: 0x141110 }), C('Pie bai', 'Bay tobiano', 0x6e3c22, 0xf4f1ea, { mane: 0x17100c })] },
      { id: 'mustang', name: { fr: 'Mustang', en: 'Mustang' }, origin: 'canada', rarity: 2, scale: 0.92, type: 'stock', maneStyle: 'thick', build: { girth: 0.98, croup: 1.05, mane: 1.3 },
        from: { flag: '🇺🇸', fr: 'Ouest américain (chevaux sauvages)', en: 'American West (wild horses)' }, temper: ['shy', 'stubborn'],
        pattern: 'solid', colors: [C('Isabelle', 'Dun', 0xc29d63, 0xc29d63, { mane: 0x2a1f16 }), C('Bai', 'Bay', 0x6e3c22, 0x6e3c22, { mane: 0x17100c }), C('Rouan', 'Blue roan', 0x6f6c6d, 0x6f6c6d, { mane: 0x1d1a19 })] },
      { id: 'akhal_teke', name: { fr: 'Akhal-Teké', en: 'Akhal-Teke' }, origin: null, rarity: 3, scale: 0.95, type: 'hotblood', maneStyle: 'short', sheen: 1, priceMul: 1.4,
        build: { girth: 0.84, legs: 1.08, bone: 0.82, neck: 1.15, neckW: 0.82, head: 0.92, croup: 0.88, back: 1.05, tail: 0.8, maneN: 0.6 },
        from: { flag: '🇹🇲', fr: 'Turkménistan', en: 'Turkmenistan' }, temper: ['curious', 'shy'],
        pattern: 'solid', colors: [C('Isabelle doré', 'Golden buckskin', 0xd6a94e, 0xd6a94e, { mane: 0x1e150e, points: true, dun: false }), C('Palomino doré', 'Golden palomino', 0xe2c174, 0xe2c174, { mane: 0xf3e2b8 }), C('Bai doré', 'Golden bay', 0x8e5524, 0x8e5524, { mane: 0x1a120c })] },
      { id: 'knabstrupper', name: { fr: 'Knabstrupper', en: 'Knabstrupper' }, origin: null, rarity: 3, scale: 0.96, type: 'warmblood', priceMul: 1.2,
        from: { flag: '🇩🇰', fr: 'Danemark', en: 'Denmark' }, temper: ['playful', 'curious'],
        pattern: 'spots', colors: [C('Léopard', 'Leopard', 0xf3f0ea, 0x221c19, { mane: 0x3a3330 }), C('Léopard bai', 'Bay leopard', 0xf3efe7, 0x6e3c22, { mane: 0x4a3426 })] },
      { id: 'irish_cob', name: { fr: 'Irish Cob', en: 'Irish Cob' }, origin: 'angleterre', homeShop: true, rarity: 2, scale: 0.92, type: 'draft', feathers: 1, maneStyle: 'thick',
        build: { legs: 0.88, mane: 1.6, tail: 1.3, maneN: 1.6 },
        from: { flag: '🇮🇪', fr: 'Irlande', en: 'Ireland' }, temper: ['calm', 'cuddly'],
        pattern: 'patches', colors: [C('Pie noir', 'Piebald', 0x1a1615, 0xf4f1ea, { mane: 0x1a1615 }), C('Pie bai', 'Skewbald', 0x6e3c22, 0xf4f1ea, { mane: 0xeee8dc })] },
      // Poneys miniatures (noRide : trop petits pour porter un enfant ; on les mène, on les panse, on les met au pré).
      { id: 'falabella', name: { fr: 'Falabella', en: 'Falabella' }, origin: 'pampa', rarity: 3, scale: 0.5, type: 'mini', noRide: true, build: { legs: 0.95, bone: 0.95 }, priceMul: 1.2,
        from: { flag: '🇦🇷', fr: 'Argentine', en: 'Argentina' }, temper: ['cuddly', 'playful'],
        pattern: 'solid', colors: [C('Bai', 'Bay', 0x6a3a20, 0x6a3a20, { mane: 0x150f0b }), C('Noir', 'Black', 0x1b1716, 0x1b1716, { mane: 0x0c0a09 }), C('Pie', 'Pinto', 0x5a3320, 0xf2eee8, { mane: 0x2a1c14, pattern: 'patches' })] },
      { id: 'mini_shetland', name: { fr: 'Mini-Shetland', en: 'Miniature Shetland' }, origin: 'angleterre', rarity: 2, scale: 0.52, legs: 0.85, fluff: 1.2, type: 'mini', noRide: true, maneStyle: 'thick', priceMul: 0.9,
        from: { flag: '🇳🇱', fr: 'Pays-Bas (Shetland miniature)', en: 'Netherlands (miniature Shetland)' }, temper: ['cuddly', 'stubborn'],
        pattern: 'solid', colors: [C('Alezan', 'Chestnut', 0xa45a2c, 0xa45a2c, { mane: 0xe9d6ad }), C('Pie', 'Skewbald', 0x6e3c22, 0xf2eee8, { mane: 0xeee8dc, pattern: 'patches' }), C('Noir', 'Black', 0x1d1816, 0x1d1816, { mane: 0x0c0a09 })] },
      ...MORE_BREEDS.horse,
    ],
  },
  dog: {
    id: 'dog',
    name: { fr: 'Chien', en: 'Dog' },
    emoji: '🐶',
    lifespanYears: 13,
    adultYears: 1.5,
    rideable: false,
    litter: [2, 4],
    price: 150,
    walkSpeed: 1.4,
    runSpeed: 5.5,
    decay: { hunger: 1.1, thirst: 1.1, hygiene: 1, energy: 1, exercise: 1.3, affection: 1.2, grooming: 0.8 },
    actions: ['feed', 'water', 'brush', 'wash', 'nails', 'pet', 'treat', 'play', 'follow'],
    training: ['agility', 'obedience', 'herding'],
    tricks: ['heel', 'sit', 'down', 'paw', 'fetch', 'roll', 'jump'],
    model: {
      bodyLen: 0.62, bodyR: 0.16, legLen: 0.34, legR: 0.042, neckLen: 0.18, neckAngle: 0.7,
      headLen: 0.26, headR: 0.11, earType: 'floppy', tailType: 'dog', snout: 1,
    },
    breeds: [
      { id: 'labrador', name: { fr: 'Labrador', en: 'Labrador' }, origin: null, rarity: 1, scale: 1,
        pattern: 'solid', colors: [C('Sable', 'Yellow', 0xd9b47a, 0xe8cfa3), C('Chocolat', 'Chocolate', 0x5a3621, 0x5a3621), C('Noir', 'Black', 0x1a1716, 0x1a1716), C('Crème', 'Cream', 0xeedcb8, 0xf3e6cc), C('Fox red', 'Fox red', 0xb8692e, 0xc98a4e)] },
      { id: 'berger_allemand', herder: true, name: { fr: 'Berger allemand', en: 'German shepherd' }, origin: null, rarity: 1, scale: 1.05, earType: 'pointed',
        pattern: 'tan', colors: [C('Noir et feu', 'Black and tan', 0x1c1714, 0xb07a42), C('Noir', 'Black', 0x161312, 0x161312, { pattern: 'solid' }), C('Sable', 'Sable', 0x8a6a44, 0xc89a5e), C('Blanc', 'White', 0xf2efe8, 0xf2efe8, { pattern: 'solid' })] },
      { id: 'golden', name: { fr: 'Golden retriever', en: 'Golden retriever' }, origin: null, rarity: 1, scale: 1, fluff: 1.12,
        pattern: 'solid', colors: [C('Doré', 'Golden', 0xc98c43, 0xddb06f), C('Crème', 'Cream', 0xe9d2a6, 0xf1e2c4), C('Roux foncé', 'Dark red', 0xa9622c, 0xbf7a40)] },
      { id: 'beagle', name: { fr: 'Beagle', en: 'Beagle' }, origin: null, rarity: 1, scale: 0.7, legs: 0.85,
        pattern: 'tricolor', colors: [C('Tricolore', 'Tricolour', 0xa5642e, 0xf4f0e8, { third: 0x1d1917 }), C('Citron et blanc', 'Lemon and white', 0xe2c27e, 0xf4f0e8, { pattern: 'patches' }), C('Roux et blanc', 'Red and white', 0xb0612c, 0xf4f0e8, { pattern: 'patches' })] },
      { id: 'border_collie', herder: true, name: { fr: 'Border collie', en: 'Border collie' }, origin: null, rarity: 1, scale: 0.9, fluff: 1.1, earType: 'semi',
        pattern: 'bicolor', colors: [C('Noir et blanc', 'Black and white', 0x171515, 0xf3f0ea), C('Rouge et blanc', 'Red and white', 0x7a3f22, 0xf3f0ea), C('Bleu merle', 'Blue merle', 0x8e96a0, 0xf3f0ea, { pattern: 'tricolor', third: 0x2a2c30 }), C('Tricolore', 'Tricolour', 0x171515, 0xf3f0ea, { pattern: 'tricolor', third: 0xa8642f }), C('Chocolat et blanc', 'Chocolate and white', 0x4e2e1c, 0xf3f0ea)] },
      { id: 'bouledogue', name: { fr: 'Bouledogue français', en: 'French bulldog' }, origin: null, rarity: 2, scale: 0.6, legs: 0.7, snout: 0.35, earType: 'bat', tailType: 'stub',
        pattern: 'solid', colors: [C('Fauve', 'Fawn', 0xc9a27a, 0xe4cdb3), C('Bringé', 'Brindle', 0x3a2c22, 0x3a2c22), C('Caille', 'Pied', 0xf2efe8, 0x2a2320, { pattern: 'patches' }), C('Crème', 'Cream', 0xeadcc2, 0xeadcc2), C('Bleu', 'Blue', 0x6f757c, 0x6f757c)] },
      { id: 'jack_russell', name: { fr: 'Jack Russell', en: 'Jack Russell' }, origin: null, rarity: 1, scale: 0.55, earType: 'semi', tailType: 'stub',
        pattern: 'patches', colors: [C('Blanc et feu', 'White and tan', 0xf3efe7, 0xae6c35), C('Blanc et noir', 'White and black', 0xf3efe7, 0x1c1816), C('Tricolore', 'Tricolour', 0xf3efe7, 0xae6c35, { pattern: 'tricolor', third: 0x1c1816 }), C('Blanc et citron', 'White and lemon', 0xf3efe7, 0xdcbf7c)] },
      { id: 'dalmatien', name: { fr: 'Dalmatien', en: 'Dalmatian' }, origin: null, rarity: 2, scale: 1, legs: 1.05,
        pattern: 'spots', colors: [C('Blanc tacheté noir', 'Black spotted', 0xf5f3ee, 0x171515), C('Blanc tacheté marron', 'Liver spotted', 0xf5f3ee, 0x6a3a22)] },
      { id: 'bouvier_bernois', herder: true, name: { fr: 'Bouvier bernois', en: 'Bernese mountain dog' }, origin: 'alpes', rarity: 2, scale: 1.15, fluff: 1.2,
        pattern: 'tricolor', colors: [C('Tricolore', 'Tricolour', 0x171414, 0xf3efe7, { third: 0xa45a2a })] },
      { id: 'saint_bernard', name: { fr: 'Saint-Bernard', en: 'Saint Bernard' }, origin: 'alpes', rarity: 2, scale: 1.3, fluff: 1.2,
        pattern: 'patches', colors: [C('Roux et blanc', 'Red and white', 0xf3efe7, 0xa3582a), C('Brun et blanc', 'Brown and white', 0xf3efe7, 0x6a3b1f)] },
      { id: 'epagneul_breton', name: { fr: 'Épagneul breton', en: 'Brittany spaniel' }, origin: 'bretagne', rarity: 2, scale: 0.85,
        pattern: 'patches', colors: [C('Blanc et orange', 'Orange and white', 0xf4f0e8, 0xcc6b2c), C('Blanc et marron', 'Liver and white', 0xf4f0e8, 0x5e3320), C('Tricolore', 'Tricolour', 0xf4f0e8, 0x5e3320, { pattern: 'tricolor', third: 0xcc6b2c }), C('Blanc et noir', 'Black and white', 0xf4f0e8, 0x1c1816)] },
      { id: 'husky', name: { fr: 'Husky', en: 'Husky' }, origin: 'canada', rarity: 2, scale: 1, fluff: 1.15, earType: 'pointed', tailType: 'curl',
        pattern: 'bicolor', colors: [C('Gris et blanc', 'Grey and white', 0x5f6268, 0xf4f4f2, { eye: 0x6fb6e8 }), C('Roux et blanc', 'Red and white', 0x9c5a33, 0xf4f4f2), C('Noir et blanc', 'Black and white', 0x1d1c1c, 0xf4f4f2, { eye: 0x6fb6e8 }), C('Blanc', 'White', 0xf4f4f2, 0xf4f4f2, { eye: 0x6fb6e8 }), C('Agouti', 'Agouti', 0x6e5c4a, 0xe8e2d8)] },
      { id: 'berger_islandais', herder: true, name: { fr: 'Berger islandais', en: 'Icelandic sheepdog' }, origin: 'islande', rarity: 3, scale: 0.85, fluff: 1.15, earType: 'pointed', tailType: 'curl',
        pattern: 'bicolor', colors: [C('Fauve et blanc', 'Tan and white', 0xc48a4a, 0xf4f0e8)] },
      { id: 'shiba', name: { fr: 'Shiba inu', en: 'Shiba inu' }, origin: 'japon', rarity: 2, scale: 0.75, fluff: 1.08, earType: 'pointed', tailType: 'curl',
        pattern: 'bicolor', colors: [C('Roux', 'Red', 0xc66a2c, 0xf4ebdc), C('Sésame', 'Sesame', 0x8c5a33, 0xf0e3cf), C('Noir et feu', 'Black and tan', 0x1e1a18, 0xe6d2b6), C('Crème', 'Cream', 0xeee1c8, 0xf6efe2)] },
      { id: 'akita', name: { fr: 'Akita inu', en: 'Akita' }, origin: 'japon', rarity: 3, scale: 1.15, fluff: 1.15, earType: 'pointed', tailType: 'curl',
        pattern: 'bicolor', colors: [C('Roux', 'Red', 0xc0703a, 0xf4ebdc), C('Blanc', 'White', 0xf3efe6, 0xf3efe6), C('Bringé', 'Brindle', 0x4a3a2c, 0xf0e6d6)] },
      { id: 'corgi', name: { fr: 'Welsh corgi', en: 'Welsh corgi' }, origin: 'angleterre', rarity: 2, scale: 0.55, legs: 0.6, earType: 'pointed', tailType: 'stub', herder: true,
        pattern: 'bicolor', colors: [C('Roux et blanc', 'Red and white', 0xc77a3a, 0xf4ede2), C('Tricolore', 'Tricolour', 0x1c1816, 0xf4ede2, { pattern: 'tricolor', third: 0xc77a3a }), C('Sable', 'Sable', 0xa8763e, 0xf4ede2)] },
      { id: 'galgo', name: { fr: 'Galgo espagnol', en: 'Spanish galgo' }, origin: 'andalousie', rarity: 2, scale: 1, legs: 1.3, snout: 1.3, earType: 'semi',
        pattern: 'solid', colors: [C('Bringé', 'Brindle', 0x6a4e36, 0x6a4e36), C('Fauve', 'Fawn', 0xc9a27a, 0xc9a27a), C('Noir', 'Black', 0x1b1817, 0x1b1817), C('Blanc et noir', 'White and black', 0xf2efe8, 0x1b1817, { pattern: 'patches' })] },
      { id: 'coonhound', name: { fr: 'Coonhound', en: 'Coonhound' }, origin: 'kentucky', rarity: 2, scale: 1.05,
        pattern: 'tan', colors: [C('Noir et feu', 'Black and tan', 0x1b1714, 0xa8642f)] },
      { id: 'dogo', name: { fr: 'Dogue argentin', en: 'Dogo Argentino' }, origin: 'pampa', rarity: 2, scale: 1.1, snout: 0.8,
        pattern: 'solid', colors: [C('Blanc', 'White', 0xf4f2ee, 0xf4f2ee)] },
      { id: 'kelpie', name: { fr: 'Kelpie australien', en: 'Australian kelpie' }, origin: 'australie', rarity: 2, scale: 0.85, earType: 'pointed', herder: true,
        pattern: 'tan', colors: [C('Noir et feu', 'Black and tan', 0x1c1815, 0xa5683a), C('Rouge', 'Red', 0x8a4a28, 0x8a4a28), C('Chocolat', 'Chocolate', 0x4a2c1c, 0x4a2c1c), C('Fauve', 'Fawn', 0xc19a6b, 0xc19a6b)] },
      { id: 'berger_australien', herder: true, name: { fr: 'Berger australien', en: 'Australian shepherd' }, origin: null, rarity: 2, scale: 0.92, fluff: 1.15, earType: 'semi', tailType: 'stub',
        pattern: 'tricolor', colors: [C('Bleu merle', 'Blue merle', 0x9aa1aa, 0xf3f0ea, { third: 0x26282c, eye: 0x6fb6e8 }), C('Rouge merle', 'Red merle', 0xc29a82, 0xf3f0ea, { third: 0x7a3e22 }), C('Noir tricolore', 'Black tri', 0x181616, 0xf3f0ea, { third: 0xb0672f }), C('Rouge tricolore', 'Red tri', 0x7c3f22, 0xf3f0ea, { third: 0xd09a5a })] },
      { id: 'cavalier', name: { fr: 'Cavalier King Charles', en: 'Cavalier King Charles' }, origin: null, rarity: 2, scale: 0.55, fluff: 1.15,
        pattern: 'patches', colors: [C('Blenheim', 'Blenheim', 0xf4efe6, 0xb5632e), C('Tricolore', 'Tricolour', 0xf4efe6, 0x1c1816, { pattern: 'tricolor', third: 0xb5632e }), C('Rubis', 'Ruby', 0xa4512a, 0xa4512a, { pattern: 'solid' }), C('Noir et feu', 'Black and tan', 0x1c1816, 0xb5632e, { pattern: 'tan' })] },
      { id: 'caniche', name: { fr: 'Caniche', en: 'Poodle' }, origin: null, rarity: 1, scale: 0.7, fluff: 1.35, legs: 1.1,
        pattern: 'solid', colors: [C('Blanc', 'White', 0xf6f3ee, 0xf6f3ee), C('Noir', 'Black', 0x161414, 0x161414), C('Abricot', 'Apricot', 0xe2a76a, 0xe2a76a), C('Gris', 'Silver', 0xa8a8a6, 0xa8a8a6), C('Marron', 'Brown', 0x5a3a26, 0x5a3a26)] },
      { id: 'yorkshire', name: { fr: 'Yorkshire terrier', en: 'Yorkshire terrier' }, origin: null, rarity: 1, scale: 0.35, fluff: 1.3, earType: 'pointed',
        pattern: 'tan', colors: [C('Bleu et feu', 'Blue and tan', 0x4b5562, 0xc28a4e)] },
      { id: 'chihuahua', name: { fr: 'Chihuahua', en: 'Chihuahua' }, origin: null, rarity: 1, scale: 0.3, snout: 0.5, earType: 'bat',
        pattern: 'solid', colors: [C('Fauve', 'Fawn', 0xd6ac72, 0xe9cfa6), C('Noir et feu', 'Black and tan', 0x1c1816, 0xc28a4e, { pattern: 'tan' }), C('Chocolat', 'Chocolate', 0x5a3624, 0x5a3624), C('Crème', 'Cream', 0xf0e2c6, 0xf0e2c6)] },
      { id: 'teckel', name: { fr: 'Teckel', en: 'Dachshund' }, origin: null, rarity: 1, scale: 0.55, legs: 0.5, snout: 1.2,
        pattern: 'solid', colors: [C('Roux', 'Red', 0xa8582a, 0xa8582a), C('Noir et feu', 'Black and tan', 0x1c1816, 0xb0672f, { pattern: 'tan' }), C('Arlequin', 'Dapple', 0x8a8580, 0x2a2624, { pattern: 'spots' }), C('Sanglier', 'Wild boar', 0x6a5444, 0x6a5444)] },
      { id: 'cocker', name: { fr: 'Cocker anglais', en: 'English cocker' }, origin: null, rarity: 1, scale: 0.65, fluff: 1.15,
        pattern: 'solid', colors: [C('Roux doré', 'Golden', 0xc07a36, 0xc07a36), C('Noir', 'Black', 0x181615, 0x181615), C('Bleu rouan', 'Blue roan', 0x7d828a, 0xf0ede8, { pattern: 'spots' }), C('Blanc et orange', 'Orange and white', 0xf3efe7, 0xcf7a34, { pattern: 'patches' })] },
      { id: 'boxer', name: { fr: 'Boxer', en: 'Boxer' }, origin: null, rarity: 1, scale: 1, snout: 0.4, earType: 'semi', tailType: 'stub',
        pattern: 'bicolor', colors: [C('Fauve', 'Fawn', 0xc0823e, 0xf4efe6), C('Bringé', 'Brindle', 0x5c4130, 0xf4efe6)] },
      { id: 'rottweiler', name: { fr: 'Rottweiler', en: 'Rottweiler' }, origin: null, rarity: 1, scale: 1.1,
        pattern: 'tan', colors: [C('Noir et feu', 'Black and tan', 0x161312, 0x9e5a2c)] },
      { id: 'malinois', herder: true, name: { fr: 'Berger belge malinois', en: 'Belgian malinois' }, origin: null, rarity: 2, scale: 1, earType: 'pointed',
        pattern: 'solid', colors: [C('Fauve charbonné', 'Fawn', 0xb98a52, 0xb98a52)] },
      { id: 'samoyede', name: { fr: 'Samoyède', en: 'Samoyed' }, origin: null, rarity: 2, scale: 0.95, fluff: 1.4, earType: 'pointed', tailType: 'curl',
        pattern: 'solid', colors: [C('Blanc', 'White', 0xf8f6f2, 0xf8f6f2), C('Crème', 'Cream', 0xf0e4cc, 0xf0e4cc)] },
      { id: 'spitz_nain', name: { fr: 'Spitz nain (loulou)', en: 'Pomeranian' }, origin: null, rarity: 2, scale: 0.32, fluff: 1.5, earType: 'pointed', tailType: 'curl',
        pattern: 'solid', colors: [C('Orange', 'Orange', 0xe08c3c, 0xe08c3c), C('Crème', 'Cream', 0xf1e2c4, 0xf1e2c4), C('Noir', 'Black', 0x181615, 0x181615), C('Blanc', 'White', 0xf7f5f0, 0xf7f5f0)] },
      { id: 'carlin', name: { fr: 'Carlin', en: 'Pug' }, origin: null, rarity: 1, scale: 0.5, snout: 0.25, legs: 0.75, tailType: 'curl',
        pattern: 'points', colors: [C('Fauve', 'Fawn', 0xd8b98a, 0x2a2420), C('Noir', 'Black', 0x181615, 0x181615, { pattern: 'solid' })] },
      { id: 'whippet', name: { fr: 'Whippet', en: 'Whippet' }, origin: null, rarity: 2, scale: 0.8, legs: 1.25, snout: 1.25, earType: 'semi',
        pattern: 'solid', colors: [C('Fauve', 'Fawn', 0xc9a27a, 0xc9a27a), C('Bringé', 'Brindle', 0x6a4e36, 0x6a4e36), C('Bleu', 'Blue', 0x767c84, 0x767c84), C('Blanc et noir', 'White and black', 0xf2efe8, 0x1b1817, { pattern: 'patches' })] },
      { id: 'setter', name: { fr: 'Setter irlandais', en: 'Irish setter' }, origin: null, rarity: 2, scale: 1, fluff: 1.15, legs: 1.1,
        pattern: 'solid', colors: [C('Acajou', 'Mahogany', 0x8a3a1c, 0x8a3a1c)] },
      { id: 'terre_neuve', name: { fr: 'Terre-neuve', en: 'Newfoundland' }, origin: null, rarity: 2, scale: 1.35, fluff: 1.35,
        pattern: 'solid', colors: [C('Noir', 'Black', 0x151313, 0x151313), C('Marron', 'Brown', 0x4a2e1e, 0x4a2e1e), C('Landseer', 'Landseer', 0xf2efe8, 0x151313, { pattern: 'patches' })] },
      { id: 'labradoodle', name: { fr: 'Labradoodle', en: 'Labradoodle' }, origin: null, rarity: 2, scale: 0.9, fluff: 1.35,
        pattern: 'solid', colors: [C('Abricot', 'Apricot', 0xdca46a, 0xdca46a), C('Crème', 'Cream', 0xefe0c4, 0xefe0c4), C('Chocolat', 'Chocolate', 0x5a3a26, 0x5a3a26), C('Noir', 'Black', 0x181615, 0x181615)] },
      { id: 'berger_blanc', herder: true, name: { fr: 'Berger blanc suisse', en: 'White Swiss shepherd' }, origin: 'alpes', rarity: 2, scale: 1.05, fluff: 1.15, earType: 'pointed',
        pattern: 'solid', colors: [C('Blanc', 'White', 0xf6f4ef, 0xf6f4ef)] },
      // Retriever de la Nouvelle-Écosse (« toller », ≈ 48 cm) : roux à orange vif, marques blanches (liste, poitrail,
      // pieds, bout de la queue ; le roux foncé n'en garde que de discrètes — bout de la queue, doigts, un peu de
      // poitrail —, sans quoi on le prenait pour un golden roux), poil mi-long frangé, panache. Élevé au Canada, et si
      // courant qu'on le trouve aussi à l'animalerie de la maison.
      { id: 'toller', name: { fr: 'Retriever de la Nouvelle-Écosse', en: 'Nova Scotia Duck Tolling Retriever' }, origin: 'canada', homeShop: true, rarity: 2, scale: 0.85, fluff: 1.1,
        pattern: 'bicolor', colors: [C('Roux à marques blanches', 'Red with white markings', 0xb4532a, 0xf5f0e6), C('Orange à marques blanches', 'Orange with white markings', 0xd2742f, 0xf5f0e6),
          C('Roux foncé', 'Dark red', 0x93421f, 0xf5f0e6)] },
      // Lagotto romagnolo (chien d'eau et chercheur de truffes de Romagne, ≈ 45 cm) : tout en boucles serrées et
      // laineuses, jusque sur la tête, les oreilles et la queue ; robes de la race (blanc cassé, taches marron ou
      // orange, rouan marron, marron, orange).
      { id: 'lagotto', name: { fr: 'Lagotto romagnolo', en: 'Lagotto Romagnolo' }, origin: null, rarity: 2, scale: 0.8, fluff: 1.3,
        pattern: 'solid', colors: [C('Blanc cassé', 'Off-white', 0xeee6d5, 0xeee6d5), C('Blanc taché marron', 'White with brown patches', 0xf2ede3, 0x5f3a24, { pattern: 'patches' }),
          C('Rouan marron', 'Brown roan', 0x5f3a24, 0xefe9de, { pattern: 'spots' }), C('Marron', 'Brown', 0x5a3825, 0x5a3825), C('Orange', 'Orange', 0xd99a5c, 0xd99a5c),
          C('Blanc taché orange', 'White with orange patches', 0xf2ede3, 0xd28d4c, { pattern: 'patches' })] },
      ...MORE_BREEDS.dog,
    ],
  },
  cat: {
    id: 'cat',
    name: { fr: 'Chat', en: 'Cat' },
    emoji: '🐱',
    lifespanYears: 15,
    adultYears: 1,
    rideable: false,
    litter: [2, 4],
    price: 90,
    walkSpeed: 1,
    runSpeed: 4,
    decay: { hunger: 1, thirst: 0.8, hygiene: 0.6, energy: 1.2, exercise: 0.8, affection: 0.9, grooming: 0.7 },
    actions: ['feed', 'water', 'brush', 'clean', 'nails', 'pet', 'treat', 'play', 'follow'],
    training: ['agility'],
    tricks: ['sit', 'highfive', 'jump', 'come'],
    model: {
      // Proportions d'un vrai chat (≈ 25 cm au garrot) ; le modèle 3D (catModel.js) part de ces valeurs.
      bodyLen: 0.38, bodyR: 0.07, legLen: 0.132, legR: 0.0195, neckLen: 0.065, neckAngle: 0.72,
      headLen: 0.09, headR: 0.05, earType: 'cat', tailType: 'cat', snout: 0.35,
    },
    breeds: CAT_BREEDS, // races de chats : src/sim/catBreeds.js (Ragdoll, Maine coon, Sphynx…)
  },
  rabbit: {
    id: 'rabbit',
    name: { fr: 'Lapin', en: 'Rabbit' },
    emoji: '🐰',
    lifespanYears: 9,
    adultYears: 0.6,
    rideable: false,
    litter: [2, 5],
    price: 40,
    walkSpeed: 1.2,
    runSpeed: 3.5,
    hops: true,
    decay: { hunger: 1.2, thirst: 1, hygiene: 0.9, energy: 0.9, exercise: 0.9, affection: 0.8, grooming: 0.8 },
    actions: ['feed', 'water', 'brush', 'clean', 'nails', 'pet', 'treat', 'play', 'follow'],
    training: ['agility'],
    tricks: ['come', 'jump', 'spin'],
    model: {
      bodyLen: 0.3, bodyR: 0.11, legLen: 0.07, legR: 0.025, neckLen: 0.03, neckAngle: 0.5,
      headLen: 0.11, headR: 0.068, earType: 'rabbit', tailType: 'pompom', snout: 0.3,
    },
    breeds: [
      { id: 'nain', name: { fr: 'Lapin nain', en: 'Dwarf rabbit' }, origin: null, rarity: 1, scale: 0.75,
        pattern: 'solid', colors: [C('Gris', 'Grey', 0x8f8a84, 0xd9d3cb), C('Noir', 'Black', 0x1d1a19, 0x1d1a19), C('Fauve', 'Fawn', 0xc39566, 0xe6cfb1)] },
      { id: 'belier', name: { fr: 'Bélier', en: 'Lop' }, origin: null, rarity: 1, scale: 1, earType: 'lop',
        pattern: 'patches', colors: [C('Blanc et gris', 'White and grey', 0xf3f0ea, 0x7c7771), C('Chocolat', 'Chocolate', 0x5d3e2b, 0x5d3e2b, { pattern: 'solid' })] },
      { id: 'angora', name: { fr: 'Angora', en: 'Angora' }, origin: null, rarity: 2, scale: 1.05, fluff: 1.45,
        pattern: 'solid', colors: [C('Blanc', 'White', 0xf7f5f0, 0xf7f5f0, { eye: 0xb03a48 }), C('Crème', 'Cream', 0xead8b8, 0xead8b8)] },
      { id: 'rex', name: { fr: 'Rex', en: 'Rex' }, origin: null, rarity: 2, scale: 1.1,
        pattern: 'solid', colors: [C('Castor', 'Castor', 0x6f4b33, 0x9c7a5e), C('Lynx', 'Lynx', 0xb79a7c, 0xe2d4c2)] },
      { id: 'geant_flandres', name: { fr: 'Géant des Flandres', en: 'Flemish giant' }, origin: null, rarity: 2, scale: 1.6,
        pattern: 'solid', colors: [C('Gris lièvre', 'Light grey', 0x8d8378, 0xc4bab0)] },
      { id: 'tete_de_lion', name: { fr: 'Tête de lion', en: 'Lionhead' }, origin: null, rarity: 2, scale: 0.85, fluff: 1.3,
        pattern: 'solid', colors: [C('Roux', 'Orange', 0xd08a48, 0xe9c193), C('Blanc', 'White', 0xf5f2ec, 0xf5f2ec)] },
      ...MORE_BREEDS.rabbit,
    ],
  },
  sheep: {
    id: 'sheep',
    name: { fr: 'Mouton', en: 'Sheep' },
    emoji: '🐑',
    lifespanYears: 12,
    adultYears: 1,
    rideable: false,
    livestock: true,
    grazes: true,
    litter: [1, 2],
    price: 120,
    walkSpeed: 1.1,
    runSpeed: 4,
    product: { id: 'wool', action: 'shear', hours: 120, value: 40 },
    decay: { hunger: 1, thirst: 0.9, hygiene: 0.7, energy: 0.8, exercise: 0.6, affection: 0.6, grooming: 0.8 },
    actions: ['feed', 'water', 'brush', 'shear', 'pet', 'treat', 'follow'],
    training: [],
    tricks: ['come', 'jump', 'down', 'talk'],
    model: {
      bodyLen: 0.95, bodyR: 0.3, legLen: 0.42, legR: 0.035, neckLen: 0.26, neckAngle: 0.95,
      headLen: 0.22, headR: 0.085, earType: 'sheep', tailType: 'stub', snout: 0.7, wool: true,
    },
    breeds: [
      { id: 'merinos', name: { fr: 'Mérinos', en: 'Merino' }, origin: null, rarity: 1, scale: 1, fluff: 1.1,
        pattern: 'solid', colors: [C('Blanc', 'White', 0xeee6d6, 0xd9c8ae)] },
      { id: 'suffolk', name: { fr: 'Suffolk', en: 'Suffolk' }, origin: null, rarity: 1, scale: 1.1,
        pattern: 'points', colors: [C('Tête noire', 'Black face', 0xece4d2, 0x1c1916)] },
      { id: 'ouessant', name: { fr: 'Mouton d\'Ouessant', en: 'Ouessant sheep' }, origin: 'bretagne', rarity: 2, scale: 0.6,
        pattern: 'solid', colors: [C('Noir', 'Black', 0x2a2522, 0x1b1816)] },
      { id: 'nez_noir', name: { fr: 'Nez noir du Valais', en: 'Valais Blacknose' }, origin: 'alpes', rarity: 3, scale: 1.05, fluff: 1.3, horns: 'ram',
        pattern: 'points', colors: [C('Nez noir', 'Black nose', 0xf2ece0, 0x151312)] },
      { id: 'islandais_mouton', name: { fr: 'Mouton islandais', en: 'Icelandic sheep' }, origin: 'islande', rarity: 2, scale: 0.9, fluff: 1.2, horns: 'ram',
        pattern: 'solid', colors: [C('Blanc', 'White', 0xeee8dc, 0xeee8dc), C('Moorit', 'Moorit', 0x6e4a33, 0x6e4a33)] },
      { id: 'merinos_australien', name: { fr: 'Mérinos australien', en: 'Australian merino' }, origin: 'australie', rarity: 2, scale: 1.05, fluff: 1.3,
        pattern: 'solid', colors: [C('Blanc', 'White', 0xefe7d6, 0xd9c8ae)] },
      { id: 'cheviot', name: { fr: 'Cheviot', en: 'Cheviot' }, origin: 'angleterre', rarity: 2, scale: 1,
        pattern: 'solid', colors: [C('Blanc', 'White', 0xf1ebdd, 0xf1ebdd)] },
    ],
  },
  goat: {
    id: 'goat',
    name: { fr: 'Chèvre', en: 'Goat' },
    emoji: '🐐',
    lifespanYears: 15,
    adultYears: 1,
    rideable: false,
    livestock: true,
    grazes: true,
    litter: [1, 2],
    price: 110,
    walkSpeed: 1.2,
    runSpeed: 4.5,
    product: { id: 'milk', action: 'milk', hours: 24, value: 12, females: true },
    decay: { hunger: 1.1, thirst: 1, hygiene: 0.7, energy: 0.9, exercise: 1.1, affection: 0.8, grooming: 0.7 },
    actions: ['feed', 'water', 'brush', 'milk', 'nails', 'pet', 'treat', 'play', 'follow'],
    training: ['agility'],
    tricks: ['come', 'jump', 'bow', 'down', 'talk', 'butt'],
    model: {
      bodyLen: 0.85, bodyR: 0.19, legLen: 0.5, legR: 0.033, neckLen: 0.3, neckAngle: 0.55,
      headLen: 0.24, headR: 0.075, earType: 'goat', tailType: 'goat', snout: 0.9, horns: 'goat', beard: true,
    },
    breeds: [
      { id: 'alpine', name: { fr: 'Alpine chamoisée', en: 'French Alpine' }, origin: null, rarity: 1, scale: 1,
        pattern: 'tan', colors: [C('Chamoisée', 'Chamois', 0x9a6232, 0x1d1714, { m: 'Chamoisé' })] },
      { id: 'saanen', name: { fr: 'Saanen', en: 'Saanen' }, origin: null, rarity: 1, scale: 1.05, horns: 'none',
        pattern: 'solid', colors: [C('Blanche', 'White', 0xf3efe6, 0xf3efe6, { m: 'Blanc' })] },
      { id: 'poitevine', name: { fr: 'Poitevine', en: 'Poitou goat' }, origin: null, rarity: 2, scale: 1, fluff: 1.15,
        pattern: 'bicolor', colors: [C('Brune et blanche', 'Brown and white', 0x3a2a20, 0xf1ece2, { m: 'Brun et blanc' })] },
      { id: 'col_noir', name: { fr: 'Col noir du Valais', en: 'Valais Blackneck' }, origin: 'alpes', rarity: 3, scale: 1.05, fluff: 1.2,
        pattern: 'points', colors: [C('Col noir', 'Black neck', 0xf2eee6, 0x151312)] },
    ],
  },
  cow: {
    id: 'cow',
    name: { fr: 'Vache', en: 'Cow' },
    emoji: '🐄',
    lifespanYears: 20,
    adultYears: 2,
    rideable: false,
    livestock: true,
    grazes: true,
    litter: [1, 1],
    price: 600,
    walkSpeed: 1,
    runSpeed: 3.5,
    product: { id: 'milk', action: 'milk', hours: 24, value: 30, females: true },
    decay: { hunger: 1.2, thirst: 1.3, hygiene: 0.8, energy: 0.7, exercise: 0.6, affection: 0.6, grooming: 0.7 },
    actions: ['feed', 'water', 'brush', 'wash', 'milk', 'clean', 'pet', 'treat', 'follow'],
    training: [],
    tricks: ['come', 'bow', 'down', 'talk'],
    model: {
      bodyLen: 1.85, bodyR: 0.46, legLen: 0.72, legR: 0.075, neckLen: 0.42, neckAngle: 1.15,
      headLen: 0.48, headR: 0.15, earType: 'cow', tailType: 'cow', snout: 1, horns: 'cow', udder: true,
    },
    breeds: [
      { id: 'normande', name: { fr: 'Normande', en: 'Normande' }, origin: null, rarity: 1, scale: 1,
        pattern: 'patches', colors: [C('Blanche et brune', 'White and brown', 0xf1ece2, 0x6b3f25, { m: 'Blanc et brun' })] },
      { id: 'holstein', name: { fr: 'Prim\'Holstein', en: 'Holstein' }, origin: null, rarity: 1, scale: 1.05,
        pattern: 'patches', colors: [C('Pie noire', 'Black and white', 0xf4f2ee, 0x161414, { m: 'Pie noir' })] },
      { id: 'charolaise', name: { fr: 'Charolaise', en: 'Charolais' }, origin: null, rarity: 1, scale: 1.1, horns: 'none',
        pattern: 'solid', colors: [C('Crème', 'Cream', 0xeee3cc, 0xeee3cc)] },
      { id: 'highland', name: { fr: 'Highland', en: 'Highland cattle' }, origin: null, rarity: 3, scale: 0.85, fluff: 1.35, legs: 0.8, horns: 'long',
        pattern: 'solid', colors: [C('Rousse', 'Red', 0xb0602b, 0xb0602b, { m: 'Roux' })] },
      { id: 'bretonne_pie_noire', name: { fr: 'Bretonne pie noire', en: 'Breton black pied' }, origin: 'bretagne', rarity: 3, scale: 0.75,
        pattern: 'patches', colors: [C('Pie noire', 'Black pied', 0x1a1716, 0xf2efe9, { m: 'Pie noir' })] },
      { id: 'herens', name: { fr: 'Hérens', en: 'Hérens' }, origin: 'alpes', rarity: 3, scale: 0.85,
        pattern: 'solid', colors: [C('Noire', 'Black', 0x231c18, 0x231c18, { m: 'Noir' }), C('Rouge foncé', 'Dark red', 0x4a1f14, 0x4a1f14)] },
      { id: 'wagyu', name: { fr: 'Wagyu', en: 'Wagyu' }, origin: 'japon', rarity: 3, scale: 0.95,
        pattern: 'solid', colors: [C('Noire', 'Black', 0x1c1816, 0x1c1816, { m: 'Noir' })] },
      { id: 'canadienne', name: { fr: 'Canadienne', en: 'Canadienne' }, origin: 'canada', rarity: 3, scale: 0.85,
        pattern: 'solid', colors: [C('Brune', 'Brown', 0x5a3a26, 0x5a3a26, { m: 'Brun' })] },
      { id: 'hereford', name: { fr: 'Hereford', en: 'Hereford' }, origin: 'kentucky', rarity: 2, scale: 1,
        pattern: 'bicolor', colors: [C('Rouge face blanche', 'Red white-face', 0x8a3b1f, 0xf2ede4)] },
      { id: 'angus', name: { fr: 'Aberdeen Angus', en: 'Aberdeen Angus' }, origin: 'pampa', rarity: 2, scale: 1, horns: 'none',
        pattern: 'solid', colors: [C('Noire', 'Black', 0x161312, 0x161312, { m: 'Noir' })] },
      { id: 'retinta', name: { fr: 'Retinta', en: 'Retinta' }, origin: 'andalousie', rarity: 3, scale: 0.95, horns: 'long',
        pattern: 'solid', colors: [C('Rouge', 'Red', 0x8a3c1e, 0x8a3c1e)] },
    ],
  },
};

export const SPECIES_IDS = Object.keys(SPECIES);
/** Le bétail (moutons, chèvres, vaches) : bergerie, troupeau, berger. */
export const LIVESTOCK_IDS = SPECIES_IDS.filter((sid) => SPECIES[sid].livestock);

// ---------------------------------------------------------------- espèces proposées
// LA liste des espèces qu'on propose comme NOUVEL animal : animalerie, refuge, élevages en voyage,
// animal perdu, clients des métiers, concurrents, bâtiments et objets dédiés, quêtes…
// Pour ajouter une espèce quand son modèle réaliste est en ligne : l'ajouter ici, c'est tout
// (cat et rabbit sont là, sheep et goat aussi — moutons et chèvres Rocketbox, src/game/models/sheepReal.js et
// goatReal.js —, et cow — vache de Lyndon Daniels et taureau Rocketbox, src/game/models/cowReal.js).
// Toutes les espèces du jeu sont maintenant proposées.
// Une espèce absente de la liste n'est pas retirée du jeu : SPECIES la garde, et les animaux déjà là
// (anciennes parties) continuent de tout faire (soins, laine et lait, petits, bâtiments, objets, véto).
export const OFFERED_SPECIES = new Set(['horse', 'dog', 'cat', 'rabbit', 'sheep', 'goat', 'cow']);

// Les espèces des élevages de la partie en cours (« Ta ferme », src/sim/farmKinds.js) ; null : toutes. Posé par le jeu
// quand une partie démarre ou gagne un élevage, retiré quand on la quitte (src/game/Game.js).
let farmSpecies = null;

/** list : les espèces des élevages de la partie (farmSpeciesOf), ou null pour ne rien filtrer. */
export function setFarmSpecies(list) {
  farmSpecies = list ? new Set(list) : null;
}

/** Cette espèce est-elle proposée comme nouvel animal ? (au catalogue, et dans un élevage de la partie) */
export const isOffered = (id) => OFFERED_SPECIES.has(id) && (!farmSpecies || farmSpecies.has(id));

/** Les espèces proposées, dans l'ordre de SPECIES (relu à chaque appel : la liste peut changer). */
export const offeredSpeciesIds = () => SPECIES_IDS.filter(isOffered);

/** Tout le catalogue est-il sorti ? (sinon : « D'autres animaux arrivent bientôt ! » ; les élevages n'y changent rien) */
export const allOffered = () => SPECIES_IDS.every((id) => OFFERED_SPECIES.has(id));

/** L'espèce compte pour cette partie : elle est proposée, ou la joueuse a déjà un animal de cette espèce. */
export const speciesAvailable = (profile, sid) => isOffered(sid) || (profile?.animals ?? []).some((a) => a.species === sid);

/**
 * Cette ferme a-t-elle des chevaux ? (l'élevage est choisi, ou un cheval est déjà là.) Sinon les menus du cheval sont
 * cachés : activités montées, Galops, métiers et petits boulots du cheval, élèves et randonneurs en visite, courses
 * de la vallée, aides. Ils reviennent dès qu'on ajoute l'élevage (src/sim/farmKinds.js).
 */
export const hasHorses = (profile) => speciesAvailable(profile, 'horse');

/**
 * Un bâtiment, un objet, une aide ou une quête réservé à ces espèces est-il montré ?
 * Oui si la liste est vide (pour tout le monde) ou si l'une d'elles compte pour la partie.
 */
export const anyAvailable = (profile, list) => !list?.length || list.some((sid) => speciesAvailable(profile, sid));

/**
 * Installations de la ferme réservées à des espèces : l'écurie et le paddock (chevaux), la niche (chiens), la
 * maison des animaux (chiens, chats, lapins), le clapier (lapins) et la bergerie (moutons, chèvres, vaches). Tant
 * que ces espèces ne comptent pas pour la partie (ni proposées, ni à la ferme), le bâtiment n'est pas construit
 * (coreShown) : il arrive avec l'élevage (src/sim/farmKinds.js). Un animal à la ferme garde toujours le sien.
 */
export const CORE_SPECIES = {
  stable: ['horse'], paddock: ['horse'], kennel: ['dog'], pethouse: ['dog', 'cat', 'rabbit'], hutch: ['rabbit'], pen: LIVESTOCK_IDS,
};

/** L'installation est-elle là dans cette partie ? (toujours oui pour la maison, la sellerie, le refuge…) */
export const coreShown = (profile, kind) => anyAvailable(profile, CORE_SPECIES[kind]);

/** Pour un figurant (concurrent, image) : l'espèce si elle est proposée, sinon une espèce proposée. */
export const offeredOr = (sid, fallback = 'dog') => (isOffered(sid) ? sid : fallback);

export const getSpecies = (id) => SPECIES[id];

export function getBreed(speciesId, breedId) {
  return SPECIES[speciesId]?.breeds.find((b) => b.id === breedId) ?? null;
}

export const PERSONALITIES = ['playful', 'shy', 'cuddly', 'stubborn', 'curious', 'calm'];

export const NAMES = [
  'Caramel', 'Noisette', 'Tonnerre', 'Éclair', 'Plume', 'Biscuit', 'Moka', 'Olive', 'Filou', 'Pistache',
  'Réglisse', 'Câline', 'Tempête', 'Flocon', 'Cannelle', 'Praline', 'Rubis', 'Saphir', 'Oscar', 'Luna',
  'Max', 'Nala', 'Simba', 'Gribouille', 'Pépite', 'Soleil', 'Nuage', 'Mistral', 'Jasmin', 'Cookie',
  'Vanille', 'Sushi', 'Pixel', 'Tornade', 'Hermès', 'Félix', 'Mimi', 'Choupette', 'Pompon', 'Bulle',
  'Ulysse', 'Iris', 'Jade', 'Kiwi', 'Lola', 'Milo', 'Neige', 'Orion', 'Paprika', 'Quartz',
];
