// 🎵 L'air du parcours country, écrit pour le jeu (rien n'est emprunté) : trente-deux mesures à deux temps, en sol majeur,
// couplet, couplet, refrain sifflé, couplet. Une mesure : huit croches ; « - » tient la note, « . » se tait.

const NAMES = { C: 0, 'C#': 1, D: 2, E: 4, F: 5, 'F#': 6, G: 7, A: 9, B: 11 };

/** « G4 » → 67 (numéro MIDI). */
export const midi = (name) => NAMES[name.slice(0, -1)] + (Number(name.at(-1)) + 1) * 12;
export const hertz = (n) => 440 * 2 ** ((n - 69) / 12);

/** Une mesure écrite → [{ step, note, length }] (en croches). */
export function readBar(bar) {
  const notes = [];
  bar.split(' ').forEach((word, step) => {
    if (word === '-') notes.at(-1).length += 1;
    else if (word !== '.') notes.push({ step, note: midi(word), length: 1 });
  });
  return notes;
}

/** Accords : bass (fondamentale, quinte), strum (les cordes frottées). */
export const CHORDS = {
  G: { bass: ['G2', 'D3'], strum: ['B3', 'D4', 'G4'] },
  C: { bass: ['C3', 'G2'], strum: ['C4', 'E4', 'G4'] },
  D: { bass: ['D3', 'A2'], strum: ['A3', 'D4', 'F#4'] },
  D7: { bass: ['D3', 'A2'], strum: ['C4', 'D4', 'F#4'] },
  Em: { bass: ['E3', 'B2'], strum: ['B3', 'E4', 'G4'] },
  A7: { bass: ['A2', 'E3'], strum: ['C#4', 'E4', 'G4'] },
};

const VERSE = [
  ['G', 'D5 - B4 - G4 A4 B4 D5'], ['G', 'E5 - D5 B4 D5 - - .'], ['C', 'E5 - G5 - E5 D5 C5 E5'], ['G', 'D5 - B4 A4 G4 - - .'],
];
const FIRST_END = [
  ['G', 'D5 - B4 - G4 A4 B4 D5'], ['Em', 'E5 - D5 B4 G4 - A4 B4'], ['D', 'A4 - - B4 A4 - F#4 -'], ['D7', 'D4 - F#4 A4 C5 B4 A4 F#4'],
];
const LAST_END = [
  ['C', 'E5 - E5 G5 E5 D5 C5 -'], ['G', 'D5 - B4 D5 B4 A4 G4 -'], ['D7', 'A4 - B4 A4 F#4 - D4 F#4'], ['G', 'G4 - - - G4 B4 D5 -'],
];
const CHORUS = [
  ['C', 'E5 - - - G5 - E5 -'], ['C', 'D5 - C5 - A4 - C5 -'], ['G', 'B4 - - - D5 - - -'], ['G', 'B4 - A4 - G4 - - .'],
  ['A7', 'C#5 - - - E5 - C#5 -'], ['A7', 'B4 - A4 - C#5 - E5 -'], ['D', 'D5 - - - F#5 - - -'], ['D7', 'A5 - F#5 - D5 - C5 -'],
];
const part = (bars, lead) => bars.map(([chord, melody]) => ({ chord, lead, notes: readBar(melody) }));

/** L'air entier : [{ chord, lead ('banjo' | 'whistle'), notes }]. */
export const TUNE = [
  ...part([...VERSE, ...FIRST_END], 'banjo'),
  ...part([...VERSE, ...LAST_END], 'banjo'),
  ...part(CHORUS, 'whistle'),
  ...part([...VERSE, ...LAST_END], 'banjo'),
];
export const STEPS = 8; // (croches par mesure)
export const TEMPO = 116; // (noires par minute)
