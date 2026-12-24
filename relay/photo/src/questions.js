// Les deux premières questions posées au modèle qui regarde la photo (quel animal, quelle race du jeu), et la lecture de
// ses réponses. Le modèle ne répond que par des mots pris dans des listes (espèce, race du jeu, robe du jeu) ; tout le
// reste est jeté. Le jeu ne reçoit que des identifiants : jamais une phrase écrite par le modèle, jamais une description
// de la photo. La troisième question, sur ses taches et ses yeux : mark-questions.js.

import { SPECIES } from '../../../src/sim/species.js';

const NONE = 'none';
const text = { type: 'string' };
const colour = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties) });

/** 1. Quel animal, quelle vraie race, quelle robe ? (mots libres : ils ne servent qu'aux questions suivantes) */
export const WHO = {
  prompt: `Look only at the main animal in this photo, never at people. Answer in JSON only.
species: what it is (a pony is a horse), or "${NONE}" if there is no such animal.
breed: its most likely breed, in English.
crossbreed: true only if it clearly looks like a mix of two breeds.
breed2: the second breed of the mix, else empty.
coat: its coat colours and markings, in a few words.
main: the main colour of its fur as #rrggbb, in soft daylight (not a shadow, not a highlight).
second: its second fur colour as #rrggbb, or the same as main if it has only one.
young: true only for a baby animal.`,
  schema: object({
    species: { type: 'string', enum: [...Object.keys(SPECIES), NONE] },
    breed: text,
    crossbreed: { type: 'boolean' },
    breed2: text,
    coat: text,
    main: colour,
    second: colour,
    young: { type: 'boolean' },
  }),
};

const MAX_WORDS = 80; // caractères d'une réponse libre recopiée dans une autre question
export const short = (s) => String(s ?? '').replace(/[^\p{L}\p{N},/'-]+/gu, ' ').trim().slice(0, MAX_WORDS);

const breedNames = (species) => SPECIES[species].breeds.map((b) => b.name.en);
const colourNames = (breed) => breed.colors.map((c) => c.name.en);

/** Une teinte de plus, demandée par son nom : les crins d'un cheval, la laine d'un mouton (sa tête est souvent d'une autre). */
const HAIR = {
  horse: { key: 'mane', says: 'the colour of the hair of its mane' },
  sheep: { key: 'wool', says: 'the colour of the wool on its body, not of its face' },
};

const wordsOf = (name) => short(name).toLowerCase().match(/\p{L}+/gu) ?? [];

/** La race du jeu que le modèle a nommée en toutes lettres (« Holland Lop » : le bélier), la plus précise ; null s'il n'y en a pas. */
export function namedBreed(species, name) {
  const said = new Set(wordsOf(name));
  const fits = SPECIES[species].breeds.filter((b) => wordsOf(b.name.en).every((word) => said.has(word)));
  const [best = null] = fits.sort((a, b) => wordsOf(b.name.en).length - wordsOf(a.name.en).length);
  return best;
}

/** 2. Dans la liste du jeu, qui lui ressemble le plus ? (et de quelle couleur sont ses crins ou sa laine ?) */
export function whichBreed(who) {
  const { breeds } = SPECIES[who.species];
  const mixed = who.crossbreed && short(who.breed2);
  const hair = HAIR[who.species];
  // (une race qu'il a déjà nommée : elle seule, pour qu'un lapin bélier noir et blanc ne devienne pas un hollandais)
  const named = namedBreed(who.species, who.breed);
  const choices = named ? [named] : breeds;
  const list = [...new Set([...choices, ...(mixed ? breeds : [])])].map((b) => `${b.name.en} [${colourNames(b).join(' | ')}]`).join('\n');
  return {
    prompt: `This ${who.species} is ${short(who.breed) || 'of unknown breed'}${mixed ? ` crossed with ${mixed}` : ''}, coat: ${short(who.coat) || 'unknown'}.
In the list below, choose the breed that looks most like the animal in the photo: its own breed if it is there, else the same ears (upright or hanging), coat length, legs, muzzle and size. Then choose the colour of that breed closest to its coat. Answer in JSON only.
breed: copied from the list.
colour: copied from the brackets of that breed.
breed2: ${mixed ? `the breed of the list closest to ${mixed}` : `"${NONE}"`}.${hair ? `\n${hair.key}: ${hair.says} as #rrggbb, in soft daylight.` : ''}
${list}`,
    schema: object({
      breed: { type: 'string', enum: choices.map((b) => b.name.en) },
      colour: { type: 'string', enum: [...new Set(choices.flatMap(colourNames))] },
      breed2: { type: 'string', enum: [...breedNames(who.species), NONE] },
      ...(hair ? { [hair.key]: colour } : {}),
    }),
  };
}

/** La réponse du modèle (texte JSON ou objet), ou null si elle est illisible. */
export function readAnswer(out) {
  const raw = out?.choices?.[0]?.message?.content ?? out?.response ?? null;
  try {
    const answer = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return answer && typeof answer === 'object' && !Array.isArray(answer) ? answer : null;
  } catch {
    return null; // (réponse coupée ou bavarde : le jeu proposera de choisir soi-même)
  }
}

const wordsIn = (value) => (typeof value === 'string' ? value : '');

/** La réponse à la première question, remise au propre : ce qui n'est pas du texte (une liste, un objet) compte pour vide. */
export const readWho = ({ species, breed, crossbreed, breed2, coat, main, second, young }) => ({
  species: wordsIn(species),
  breed: wordsIn(breed),
  crossbreed: crossbreed === true,
  breed2: wordsIn(breed2),
  coat: wordsIn(coat),
  main: wordsIn(main),
  second: wordsIn(second),
  young: young === true,
});

export const isKnownSpecies = (species) => Object.hasOwn(SPECIES, species);

/** « #a65e2e » → 0xa65e2e ; null si ce n'est pas une couleur. */
const readColour = (s) => (/^#[0-9a-f]{6}$/i.test(s ?? '') ? parseInt(s.slice(1), 16) : null);

/**
 * Ce que le jeu reçoit : { species, breed, colour, breed2, fur, hair, young }. Des identifiants du jeu (breed null : à
 * choisir ; colour : le numéro de la robe dans la race) et les vraies teintes du pelage (fur, les deux du corps ; hair,
 * les crins d'un cheval ou la laine d'un mouton ; null si illisibles).
 */
export function finding(who, which) {
  const { breeds } = SPECIES[who.species];
  const byName = (name) => breeds.find((b) => b.name.en === name) ?? null;
  const breed = byName(which?.breed);
  const other = who.crossbreed ? byName(which?.breed2) : null;
  const fur = [who.main, who.second].map(readColour);
  return {
    species: who.species,
    breed: breed?.id ?? null,
    colour: breed ? Math.max(0, colourNames(breed).indexOf(which.colour)) : 0,
    breed2: other && other !== breed ? other.id : null,
    fur: fur.includes(null) ? null : fur,
    hair: readColour(which?.[HAIR[who.species]?.key]),
    young: who.young,
  };
}
