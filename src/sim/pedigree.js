// 🌳 Carnet de famille : l'arbre de chaque animal (parents, grands-parents, frères et sœurs, petits), à partir de la
// filiation déjà enregistrée à la naissance (src/sim/animal.js breed : bébé.parents = [id de la mère, id du père]).
// Les animaux partis (🌈 Souvenirs) gardent leur fiche de famille dans p.memorial (memorialEntry), pour que leurs
// petits-enfants les retrouvent encore. Un animal acheté ou recueilli n'a pas de parents connus : « Inconnu ».
// Logique pure (tests/pedigree.test.js) ; l'écran : src/ui/familyBook.js.

import { getBreed } from './species.js';

/**
 * Sa robe est-elle au catalogue de sa race ? Sinon (croisé, petit de deux robes, animal fait d'après une photo), sa fiche
 * garde toute son apparence : rien d'autre ne permet de refaire sa vignette.
 */
function isCatalogueCoat({ species, breed, look }) {
  const colors = getBreed(species, breed)?.colors ?? [];
  return colors.some((c) => c.coat === look?.coat && (c.secondary ?? null) === (look.secondary ?? null));
}

/** Ce qu'on garde d'un animal pour son arbre : de quoi refaire sa vignette (robe, graine), son nom, sa race. */
export function familyRecord(a) {
  const look = a.look ?? {};
  return {
    id: a.id,
    name: a.name,
    sex: a.sex,
    species: a.species,
    breed: a.breed,
    ageDays: a.ageDays ?? 0,
    parents: validParents(a.parents),
    look: !isCatalogueCoat(a) ? { ...look } : {
      coat: look.coat, secondary: look.secondary, pattern: look.pattern, seed: look.seed, colorName: look.colorName,
      breed: look.breed,
    },
  };
}

/** Une ligne des Souvenirs (src/game/Game.js animalDied) : les champs d'avant, et sa fiche de famille. */
export function memorialEntry(a, day, years) {
  return { ...familyRecord(a), g: a.sex, years, day };
}

/** [mère, père] seulement si c'est une vraie paire d'identifiants (anciennes parties : null). */
function validParents(parents) {
  if (!Array.isArray(parents) || parents.length !== 2) return null;
  return parents.every((id) => typeof id === 'string' && id) ? [...parents] : null;
}

/** Animaux qui ne sont pas de la ferme : pas dans les familles (animal confié, client du salon). */
const outsider = (a) => !!a?.client || !!a?.guest;

/**
 * Tous les animaux connus de la famille : ceux de la ferme (vivants), puis les Souvenirs qui ont une fiche
 * (gone : true). Map id → fiche.
 */
export function familyIndex(profile) {
  const index = new Map();
  for (const m of profile?.memorial ?? []) {
    if (m?.id && m.species) index.set(m.id, { ...m, parents: validParents(m.parents), gone: true });
  }
  for (const a of profile?.animals ?? []) {
    if (a?.id && !outsider(a)) index.set(a.id, { ...familyRecord(a), gone: false });
  }
  return index;
}

/**
 * La mère et le père d'un animal. Chacun : sa fiche, ou { unknown: true } (acheté sans papiers, parent parti avant
 * les carnets de famille). Père absent à la naissance (le jeu avait mis la mère deux fois) : père inconnu.
 */
export function parentsOf(index, rec) {
  const unknown = { unknown: true };
  const ids = rec?.parents;
  if (!ids) return { mother: unknown, father: unknown, known: false };
  const found = ids.map((id) => index.get(id) ?? null);
  const same = ids[0] === ids[1];
  let mother = found.find((x) => x?.sex === 'f') ?? null;
  let father = same ? null : found.find((x) => x?.sex === 'm') ?? null;
  if (!mother && !father && found[0] && !same) [mother, father] = found; // (sexe inconnu : l'ordre de breed)
  return { mother: mother ?? unknown, father: father ?? unknown, known: true };
}

/** Les deux parents réels (ids différents), pour comparer des fratries. */
const realParents = (rec) => (rec?.parents && rec.parents[0] !== rec.parents[1] ? rec.parents : rec?.parents?.slice(0, 1) ?? []);

/** Frères et sœurs : même mère ou même père. full : les deux parents en commun. Les plus vieux d'abord. */
export function siblingsOf(index, rec) {
  const mine = realParents(rec);
  if (!mine.length) return [];
  const out = [];
  for (const other of index.values()) {
    if (other.id === rec.id || other.species !== rec.species) continue;
    const theirs = realParents(other);
    const shared = theirs.filter((id) => mine.includes(id)).length;
    if (shared) out.push({ ...other, full: shared === mine.length && shared === theirs.length });
  }
  return out.sort((x, y) => (y.ageDays ?? 0) - (x.ageDays ?? 0));
}

/** Ses petits (tous ceux dont il est la mère ou le père), les plus vieux d'abord. */
export function childrenOf(index, rec) {
  const out = [];
  for (const other of index.values()) {
    if (other.id !== rec.id && other.parents?.includes(rec.id)) out.push(other);
  }
  return out.sort((x, y) => (y.ageDays ?? 0) - (x.ageDays ?? 0));
}

/** Grands-parents du côté d'un parent (inconnu : deux inconnus). */
function grandParents(index, parent) {
  if (parent.unknown) return { mother: { unknown: true }, father: { unknown: true } };
  const { mother, father } = parentsOf(index, parent);
  return { mother, father };
}

/**
 * L'arbre d'un animal (vivant ou parti). Renvoie null s'il n'est pas connu.
 * { self, mother, father, grand: { mm, mf, fm, ff } (mère de la mère, père de la mère…), siblings, children,
 *   bought (aucun parent connu : acheté ou recueilli) }.
 */
export function pedigree(profile, id) {
  const index = familyIndex(profile);
  const self = index.get(id);
  if (!self) return null;
  const { mother, father, known } = parentsOf(index, self);
  const ms = grandParents(index, mother);
  const fs = grandParents(index, father);
  return {
    self,
    mother,
    father,
    grand: { mm: ms.mother, mf: ms.father, fm: fs.mother, ff: fs.father },
    siblings: siblingsOf(index, self),
    children: childrenOf(index, self),
    bought: !known,
  };
}

/** Combien de membres connus dans sa famille (pour la liste du carnet : « 5 dans sa famille »). */
export function familySize(tree) {
  if (!tree) return 0;
  const people = [tree.mother, tree.father, ...Object.values(tree.grand)].filter((x) => !x.unknown);
  return people.length + tree.siblings.length + tree.children.length;
}
