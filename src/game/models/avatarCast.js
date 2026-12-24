// 🎭 Qui joue les visiteurs : un personnage réaliste (avatarCharacters.js) et la couleur de son haut (avatarWear.js). La
// même personne (même graine) garde toujours les deux. Dans un groupe, chacun est différent tant qu'il reste quelqu'un ;
// ensuite, le même personnage revient avec un autre haut.

const CAST = {
  woman: ['femme1', 'femme2', 'femme3'],
  man: ['homme1', 'homme2', 'homme3'],
  girl: ['fille1', 'fille2'],
  boy: ['garcon1', 'garcon2'],
};
/** En jupe droite et en escarpins : elle ne monte pas à cheval. */
const IN_SKIRT = new Set(['femme2']);
/** Couleurs des hauts (sobres, comme celles des ados) ; null : celle d'origine. */
export const WEAR_COLORS = [null, 0x2f6b4f, 0x7a2633, 0x3f6f9f, 0xb8793e, 0x24344f, 0x8a7bb0, 0x5f6b70, 0xc77f8f];
/** Personnages différents dans un même groupe, au plus : chacun charge son modèle (7 Mo de mémoire vidéo). */
export const MAX_FACES = 4;

const kindOf = ({ sex, isChild }) => {
  if (isChild) return sex === 'f' ? 'girl' : 'boy';
  return sex === 'f' ? 'woman' : 'man';
};

/** Personnages possibles ; not : celui de la joueuse, qu'aucun visiteur ne prend. */
const poolOf = (person, not) => CAST[kindOf(person)].filter((id) => id !== not && !(person.rides && IN_SKIRT.has(id)));

/** Le personnage et le haut { character, wear } d'une personne { sex, isChild, rides (à cheval), seed (entier positif) }. */
export function castPerson({ sex, isChild = false, rides = false, seed = 0 }, not = null) {
  const pool = poolOf({ sex, isChild, rides }, not);
  return { character: pool[seed % pool.length], wear: WEAR_COLORS[Math.floor(seed / pool.length) % WEAR_COLORS.length] };
}

/** La liste, en commençant par la place que donne seed. */
const turned = (list, seed) => list.map((_, i) => list[(seed + i) % list.length]);

/** Combien de modèles il faudra encore, au moins, pour ceux qui suivent la personne i (une sorte encore jamais vue). */
function facesToCome(people, i) {
  const seen = new Set(people.slice(0, i + 1).map(kindOf));
  return new Set(people.slice(i + 1).map(kindOf).filter((kind) => !seen.has(kind))).size;
}

/** Les personnages et les hauts d'un groupe, dans l'ordre : le même groupe donne toujours les mêmes. */
export function castGroup(people, not = null) {
  const uses = new Map(); // personnage → combien de fois
  const worn = new Set(); // hauts déjà portés
  return people.map((person, i) => {
    const pool = turned(poolOf(person, not), person.seed);
    const known = pool.filter((id) => uses.has(id));
    const isFull = uses.size + facesToCome(people, i) >= MAX_FACES;
    const choices = isFull && known.length ? known : pool;
    const character = choices.reduce((best, id) => ((uses.get(id) ?? 0) < (uses.get(best) ?? 0) ? id : best));
    const colors = turned(WEAR_COLORS, Math.floor(person.seed / pool.length));
    const wear = colors.find((color) => !worn.has(color)) ?? null;
    uses.set(character, (uses.get(character) ?? 0) + 1);
    worn.add(wear);
    return { character, wear };
  });
}

const RECENT = 2; // (trois femmes, trois hommes : chacun passe avant qu'un visage revienne)
const recent = { f: [], m: [] };

/** Une graine proche de seed dont le personnage n'est pas un de ceux des derniers visiteurs du même sexe. */
export function freshSeed({ sex, seed }) {
  const seen = recent[sex] ?? recent.m;
  const next = [seed, seed + 1, seed + 2].find((s) => !seen.includes(castPerson({ sex, seed: s }).character)) ?? seed;
  seen.push(castPerson({ sex, seed: next }).character);
  if (seen.length > RECENT) seen.shift();
  return next;
}
