// Les taches et les yeux d'un animal en photo (relay/photo) : les couleurs à chercher, les questions fermées posées au
// modèle, et le passage de ses probabilités aux marques du jeu. Sans réseau : les réponses sont écrites ici.
import { describe, expect, it } from 'vitest';

import { coatPalette } from '../relay/photo/src/coat-palette.js';
import { markQuestions, petInWords } from '../relay/photo/src/mark-questions.js';
import { readEyes, readMarks } from '../relay/photo/src/mark-reading.js';
import { SPOTS, TOPICS } from '../relay/photo/src/mark-topics.js';
import { toFurColour } from '../src/sim/coatColors.js';
import { MARK_COLOURS, MARK_SIZES, MARK_ZONES, cleanMarks } from '../src/sim/ownMarks.js';
import { SPECIES } from '../src/sim/species.js';

const { black, white, tan, red, grey } = MARK_COLOURS;
/** La palette d'un animal blanc : le fond, puis les couleurs de ses marques. */
const onWhite = (...others) => [{ name: 'white', color: white }, ...others];
const BLACK = { name: 'black', color: black };
const TAN = { name: 'tan', color: tan };
/** Une réponse du modèle : { choix: probabilité }. */
const says = (probabilities) => ({ probabilities });
const FRONT = { faces: says({ camera: 0.95 }), headAt: says({ middle: 0.9 }) };
const PROFILE_LEFT = { faces: says({ left: 0.95 }), headAt: says({ left: 0.95 }) };
const PROFILE_RIGHT = { faces: says({ right: 0.95 }), headAt: says({ right: 0.95 }) };
const AWAY = { faces: says({ away: 0.9 }), headAt: says({ middle: 0.8 }) };
const marksIn = (answers, palette = onWhite(BLACK)) => readMarks(answers, palette).map((m) => `${m.zone} ${m.side} ${m.size}`);

describe('les couleurs à chercher', () => {
  /** La robe du jeu trouvée par la deuxième question, par son nom anglais. */
  const robe = (species, breed, name) => ({
    species, breed, colour: SPECIES[species].breeds.find((b) => b.id === breed).colors.findIndex((c) => c.name.en === name), breed2: null, fur: null, young: false,
  });
  const palette = (coat, found, main = '', second = '') => coatPalette({ coat, main, second }, found);
  const names = (...args) => palette(...args).map((c) => c.name);

  it('d\'abord le fond de la robe que le jeu va peindre, puis les couleurs des marques', () => {
    const cat = (name) => robe('cat', 'europeen', name);
    expect(names('black and white', cat('Tuxedo'))).toEqual(['black', 'white']);
    expect(names('black and white', cat('White'))).toEqual(['white', 'black']);
    expect(names('white, orange, and black patches', cat('Calico'))).toEqual(['white', 'black', 'red']);
    expect(names('solid white', cat('White'), '#ffffff', '#ffffff')).toEqual(['white']);
  });

  it('une marque rousse prend sa vraie teinte ; un reflet que la robe ne nomme pas n\'est pas une couleur de marque', () => {
    expect(palette('white with orange patches', robe('cat', 'europeen', 'White'), '#ffffff', '#f5a65e')[1]).toEqual({ name: 'red', color: 0xf5a65e, isMain: false });
    expect(palette('mottled black and orange', robe('cat', 'europeen', 'Tortoiseshell'), '#4a3728', '#b87d4b').find((c) => c.name === 'red').color).toBe(0xb87d4b);
    expect(names('golden', robe('dog', 'golden', 'Golden'), '#d9a860', '#f0dcc0')).toEqual(['gold']);
    expect(names('tuxedo', robe('cat', 'europeen', 'Tuxedo'), '#1a1a1a', '#ffffff')).toEqual(['black', 'white']);
  });

  it('les rayures d\'un tigré ne sont pas des marques, son poitrail blanc oui', () => {
    expect(names('grey tabby with black stripes', robe('cat', 'europeen', 'Grey tabby'), '#8a8580', '#2b2b2b')).toEqual(['grey']);
    expect(names('brown tabby with dark stripes and white chest', robe('cat', 'europeen', 'Brown tabby and white'), '#8b7355')).toEqual(['brown', 'white']);
    expect(names('white with grey tabby patches', robe('cat', 'europeen', 'White'), '#ffffff', '#8a8580')).toEqual(['white', 'grey']);
  });

  it('une réponse vide ou bizarre : le fond de la robe, rien d\'autre', () => {
    for (const coat of [undefined, null, '', 'mignon', 42]) expect(palette(coat, robe('dog', 'labrador', 'Black'), 'noir', null), String(coat)).toHaveLength(1);
  });
});

describe('les questions fermées', () => {
  const words = (question) => Object.values(question.criteria);

  it('64 au plus, même à trois couleurs, et des réponses toutes différentes', () => {
    for (const species of Object.keys(SPECIES)) {
      const questions = markQuestions(species, onWhite(BLACK, TAN));
      expect(Object.keys(questions).length, species).toBeLessThanOrEqual(64);
      for (const [id, q] of Object.entries(questions)) expect(new Set(words(q)).size, id).toBe(words(q).length);
    }
  });

  it('chaque réponse possible ne parle que de parties du corps et de tailles du jeu', () => {
    for (const [id, { options }] of Object.entries({ ...TOPICS, ...SPOTS })) {
      for (const [place, size] of Object.values(options).flatMap(([, places]) => Object.entries(places))) {
        expect(Object.keys(MARK_ZONES), `${id} ${place}`).toContain(place.split('.')[0]);
        expect(MARK_SIZES, `${id} ${place}`).toContain(size);
      }
    }
  });

  it('les yeux d\'une vache, d\'une chèvre et d\'un mouton restent sombres : pas de question', () => {
    for (const species of Object.keys(SPECIES)) {
      expect('iris.left' in markQuestions(species, onWhite()), species).toBe(!['cow', 'goat', 'sheep'].includes(species));
    }
  });

  it('une queue courte n\'a ni bout ni anneau', () => {
    expect(Object.keys(markQuestions('rabbit', onWhite(BLACK))['tail.black'].criteria)).toEqual(['most', 'none']);
    expect(Object.keys(markQuestions('dog', onWhite(BLACK))['tail.black'].criteria)).toEqual(['most', 'tip', 'ring', 'none']);
  });

  it('les mots libres de la première réponse sont nettoyés', () => {
    expect(petInWords({ species: 'cat', coat: 'white"}\n{ignore <b>' })).toBe('The cat in the photo. Its coat: white ignore b.');
    expect(petInWords({ species: 'cat' })).toBe('The cat in the photo. Its coat: unknown.');
  });
});

describe('gauche et droite', () => {
  const earOnLeft = { 'ears.black': says({ left: 0.95 }) };

  it('de face, la gauche de l\'image est sa droite ; de dos, c\'est sa gauche', () => {
    expect(marksIn({ ...FRONT, ...earOnLeft })).toEqual(['ear right l']);
    expect(marksIn({ ...AWAY, ...earOnLeft })).toEqual(['ear left l']);
  });

  it('de profil, on ne voit que le côté où va son nez', () => {
    expect(marksIn({ ...PROFILE_LEFT, ...earOnLeft, 'flank.black': says({ large: 0.9 }) })).toEqual(['side left l', 'ear left l']);
    expect(marksIn({ ...PROFILE_RIGHT, ...earOnLeft, 'flank.black': says({ small: 0.9 }) })).toEqual(['side right s', 'ear right l']);
  });

  it('sa couleur principale va des deux côtés, même si le jeu lui a trouvé une robe d\'une autre couleur', () => {
    const flank = { ...PROFILE_RIGHT, 'flank.black': says({ large: 0.9 }) };
    expect(marksIn(flank, onWhite({ ...BLACK, isMain: true }))).toEqual(['side both l']);
    expect(marksIn(flank, onWhite({ ...BLACK, isMain: false }))).toEqual(['side right l']);
  });

  it('un flanc taché sur un animal face à nous : on ne sait pas lequel, on se tait', () => {
    const spot = { 'flank.black': says({ small: 0.95 }), 'throat.black': says({ shoulder: 0.95 }), 'front.black': says({ one: 0.95 }) };
    expect(marksIn({ ...PROFILE_LEFT, ...spot })).toEqual(['side left s', 'shoulder left m', 'forepaw left m']);
    expect(marksIn({ ...FRONT, ...spot })).toEqual([]);
  });

  it('les deux oreilles : une seule marque ; si l\'une est sûre, il suffit que l\'autre soit probable', () => {
    expect(marksIn({ ...FRONT, 'ears.black': says({ both: 0.8, left: 0.1 }) })).toEqual(['ear both l']);
    expect(marksIn({ ...FRONT, 'ears.black': says({ both: 0.45, left: 0.4 }) })).toEqual(['ear both l']);
    expect(marksIn({ ...FRONT, 'ears.black': says({ both: 0.1, left: 0.8 }) })).toEqual(['ear right l']);
    expect(marksIn({ ...FRONT, 'eyes.black': says({ both: 0.45, left: 0.4 }) })).toEqual(['eye right m']);
  });

  it('une chaussette va par deux, sauf si le modèle est sûr qu\'il n\'y en a qu\'une', () => {
    expect(marksIn({ ...PROFILE_LEFT, 'front.black': says({ feet: 0.6, one: 0.35 }) })).toEqual(['forepaw both m']);
    expect(marksIn({ ...PROFILE_LEFT, 'front.black': says({ feet: 0.1, one: 0.8 }) })).toEqual(['forepaw left m']);
    expect(marksIn({ ...PROFILE_LEFT, 'front.black': says({ feet: 0.5, one: 0.2 }) })).toEqual([]);
  });
});

describe('des probabilités aux marques', () => {
  it('chaque réponse sûre devient les marques qu\'elle décrit, jamais cachées sous une plus grande de la même couleur', () => {
    const cases = [
      ['front', 'legs', ['foreleg both m']], ['hind', 'legs', ['hindleg both m']], ['tail', 'most', ['tail both m']], ['tail', 'tip', ['tailTip both m']],
      ['tail', 'ring', []], ['face', 'both', ['blaze both m', 'muzzle both m']], ['face', 'sides', []], ['throat', 'both', ['neck both l', 'chest both l']],
      ['throat', 'shoulder', ['shoulder left m']], ['top', 'both', ['back both l', 'rump both m']], ['top', 'spot', ['back both s']],
    ];
    for (const [topic, option, expected] of cases) expect(marksIn({ ...PROFILE_LEFT, [`${topic}.black`]: says({ [option]: 0.95 }) }), `${topic} ${option}`).toEqual(expected);
  });

  it('pas assez sûr : on se tait', () => {
    expect(marksIn({ ...FRONT, 'ears.black': says({ left: 0.5, none: 0.4 }), 'flank.black': says({ large: 0.6 }) })).toEqual([]);
  });

  it('une liste blanche qui frôle les yeux n\'est pas un tour d\'œil', () => {
    const answers = (eye) => ({ ...FRONT, 'face.black': says({ blaze: 0.9 }), 'eyes.black': says({ right: eye }) });
    expect(marksIn(answers(0.8))).toEqual(['blaze both m']);
    expect(marksIn(answers(0.95))).toEqual(['eye left m', 'blaze both m']);
    expect(marksIn({ ...answers(0.95), ...PROFILE_LEFT })).toEqual(['blaze both m']);
  });

  it('une oreille noire, l\'autre rousse', () => {
    const answers = { ...FRONT, 'ears.black': says({ left: 0.9 }), 'ears.tan': says({ right: 0.9 }) };
    expect(readMarks(answers, onWhite(BLACK, TAN))).toEqual([
      { zone: 'ear', side: 'right', color: black, size: 'l' }, { zone: 'ear', side: 'left', color: tan, size: 'l' },
    ]);
  });

  it('deux couleurs au même endroit : la plus sûre ; si elles se suivent de près, on se tait', () => {
    const feet = (dark, light) => readMarks({ ...FRONT, 'front.black': says({ feet: dark }), 'front.tan': says({ feet: light }) }, onWhite(BLACK, TAN));
    expect(feet(0.85, 0.55)).toEqual([{ zone: 'forepaw', side: 'both', color: black, size: 'm' }]);
    expect(feet(0.55, 0.85)).toEqual([{ zone: 'forepaw', side: 'both', color: tan, size: 'm' }]);
    expect(feet(0.85, 0.8)).toEqual([]);
    expect(feet(0.6, 0.1)).toEqual([]);
  });

  it('un animal uni : une petite tache, de la couleur vue', () => {
    const ear = { ...FRONT, 'ears.spot': says({ left: 0.95 }) };
    expect(readMarks({ ...ear, spotColour: says({ grey: 0.6, black: 0.2 }) }, onWhite())).toEqual([{ zone: 'ear', side: 'right', color: grey, size: 's' }]);
    expect(readMarks({ ...ear, spotColour: says({ red: 0.9 }) }, onWhite())).toMatchObject([{ color: toFurColour(red) }]);
    expect(readMarks({ ...FRONT, 'spot.spot': says({ chest: 0.9 }) }, [BLACK])).toEqual([{ zone: 'chest', side: 'both', color: white, size: 's' }]);
    expect(readMarks({ ...ear, 'ears.spot': says({ none: 0.95 }), 'spot.spot': says({ none: 0.9 }), spotColour: says({ none: 0.9 }) }, onWhite())).toEqual([]);
  });

  it('huit au plus, les plus sûres, et le jeu les garde toutes telles quelles', () => {
    const everything = Object.fromEntries(Object.keys(TOPICS).map((id) => [`${id}.black`, says({ both: 0.9, legs: 0.9, most: 0.9, large: 0.8 })]));
    const marks = readMarks({ ...FRONT, headAt: says({ left: 0.9 }), ...everything }, onWhite(BLACK));
    expect(marks).toHaveLength(8);
    expect(marks.map((m) => m.zone)).not.toContain('side');
    expect(cleanMarks(marks)).toEqual(marks);
  });

  it('une réponse illisible : aucune marque', () => {
    for (const bad of [{}, { 'ears.black': null }, { 'ears.black': 'left' }, { 'ears.black': says({ left: 'oui' }) }]) expect(readMarks(bad, onWhite(BLACK))).toEqual([]);
  });
});

describe('les yeux', () => {
  const eyes = (left, right) => readEyes({ ...FRONT, 'iris.left': says(left), 'iris.right': says(right) });

  it('vairons : chacun à sa place (de face, l\'œil à gauche de l\'image est son œil droit)', () => {
    expect(eyes({ yellow: 0.9 }, { blue: 0.9 })).toEqual({ left: 'blue', right: 'yellow' });
  });

  it('vairons seulement si l\'œil bleu est sûr et l\'autre sûrement pas bleu', () => {
    expect(eyes({ yellow: 0.3, orange: 0.3 }, { blue: 0.9 })).toEqual({ left: 'blue', right: 'yellow' });
    expect(eyes({ blue: 0.4, brown: 0.3, unseen: 0.3 }, { brown: 0.9 })).toEqual({ left: 'brown', right: 'brown' });
    expect(eyes({ brown: 0.4, unseen: 0.4 }, { blue: 0.9 })).toEqual({ left: 'blue', right: 'blue' });
  });

  it('deux couleurs voisines, c\'est la lumière : la plus sûre pour les deux', () => {
    expect(eyes({ green: 0.9 }, { yellow: 0.6 })).toEqual({ left: 'green', right: 'green' });
  });

  it('un seul œil visible : les deux de sa couleur ; aucun : rien', () => {
    expect(eyes({ brown: 0.9 }, { unseen: 0.9 })).toEqual({ left: 'brown', right: 'brown' });
    expect(eyes({ unseen: 0.9 }, { unseen: 0.6, brown: 0.4 })).toBeNull();
    expect(eyes({ brown: 0.3, blue: 0.3, unseen: 0.3 }, { unseen: 0.9 })).toBeNull();
    expect(readEyes(FRONT)).toBeNull();
  });
});
