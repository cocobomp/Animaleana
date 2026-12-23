// Apparence d'un croisé (look), à partir de deux « côtés » { breed, robe } : ce que chaque parent lui donne.
// Un croisé neuf (animalerie, élevage) part de deux races ; un petit part de ses deux parents.
import { ROBE_KEYS, resolveLook } from './baseLook.js';
import { blend, blendSize, drawGenes, isCross } from './crossBreed.js';
import { coatSide, crossRobe, furFromSkin } from './crossCoat.js';
import { SPECIES, getBreed } from './species.js';

const SEEDS = 1e6;
const MODEL_FIELDS = ['earType', 'tailType', 'horns', 'beard', 'udder', 'wool', 'hair', 'head', 'build', 'eyes'];

const robeOf = (look) => Object.fromEntries(ROBE_KEYS.filter((k) => look[k] !== undefined).map((k) => [k, look[k]]));

/** Un côté pris dans le catalogue : une race et une de ses robes. */
export function breedSide(species, breed, colorIndex = 0) {
  return { breed, robe: robeOf(resolveLook(species, breed, colorIndex)) };
}

/**
 * Le côté que donne un parent. Un parent croisé donne l'une de ses deux races (de préférence pas avoid, celle de
 * l'autre côté) : un croisé n'a donc jamais plus de deux races. null : on ne sait pas (race disparue).
 */
export function parentSide(parent, rng = Math.random, avoid = null) {
  const { species, look } = parent;
  if (isCross(look)) {
    const drawn = rng() < 0.5 ? 0 : 1;
    const pick = look.mix[drawn] === avoid ? 1 - drawn : drawn;
    const breed = look.mix[pick];
    if (!getBreed(species, breed)) return null;
    return { breed, robe: look.robes?.[pick] ?? breedSide(species, breed).robe };
  }
  const breed = parent.breed === 'mix' ? look?.breed : parent.breed;
  return getBreed(species, breed) ? { breed, robe: robeOf(look) } : null;
}

/** Apparence d'un croisé : sides [A, B] ; le même tirage (genes, seed) donne toujours le même animal. */
export function crossLook(species, sides, { genes = drawGenes(), seed = Math.floor(Math.random() * SEEDS) } = {}) {
  const pure = sides.map((s) => resolveLook(species, s.breed));
  const [a, b] = pure;
  const bald = pure.map((p) => p.hair === 'hairless');
  const robes = sides.map((s) => s.robe);
  const furry = robes.map((r, i) => (bald[i] && bald[0] !== bald[1] ? furFromSkin(r) : r));
  const side = coatSide(species, robes, genes, bald);
  const settled = { ...genes, coat: side };
  const from = { earType: genes.ears, tailType: genes.tail, horns: genes.tail };
  const head = genes.head >= 0.5 ? 1 : 0;
  const shape = Object.fromEntries(MODEL_FIELDS.map((k) => [k, pure[from[k] ?? head][k]]).filter(([, v]) => v !== undefined));
  if (bald[0] !== bald[1]) shape.hair = 'short';
  return {
    ...SPECIES[species].model,
    ...shape,
    scale: Math.round(blendSize(a.scale, b.scale, genes.body) * 1000) / 1000,
    fluff: blend(a.fluff, b.fluff, genes.fur),
    legs: blend(a.legs, b.legs, genes.legs),
    snout: blend(a.snout, b.snout, genes.head),
    ...crossRobe(species, furry, settled, side),
    seed,
    breed: sides[side].breed,
    mix: sides.map((s) => s.breed),
    genes: settled,
    robes: robes.map((r) => ({ ...r })),
  };
}

/** Un croisé neuf de deux races. colors : robes choisies (sinon tirées au sort). */
export function newCrossLook(species, races, { rng = Math.random, colors = [] } = {}) {
  const sides = races.map((id, i) => {
    const count = getBreed(species, id).colors.length;
    return breedSide(species, id, colors[i] ?? Math.floor(rng() * count));
  });
  return crossLook(species, sides, { genes: drawGenes(rng), seed: Math.floor(rng() * SEEDS) });
}

/** Apparence du petit de deux parents de races différentes ; null : même race (ou vieux croisés), rien à croiser. */
export function childCrossLook(a, b, rng = Math.random) {
  const first = parentSide(a, rng, isCross(b.look) ? null : b.breed);
  const second = first && parentSide(b, rng, first.breed);
  if (!second || first.breed === second.breed) return null;
  return crossLook(a.species, [first, second], { genes: drawGenes(rng), seed: Math.floor(rng() * SEEDS) });
}
