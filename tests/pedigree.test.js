// 🌳 Carnet de famille (src/sim/pedigree.js) : parents, grands-parents, frères et sœurs, petits.
import { describe, it, expect } from 'vitest';
import { pedigree, familyIndex, memorialEntry, familySize, parentsOf } from '../src/sim/pedigree.js';
import { createAnimal, breed } from '../src/sim/animal.js';
import { createProfile } from '../src/sim/profile.js';
import { seeded } from '../src/sim/rng.js';

const adult = (sex, name, rng) => createAnimal({ species: 'dog', breed: 'labrador', sex, name, ageDays: 60, rng });

/** Une famille sur trois générations : grand-mère + grand-père → maman ; maman + papa → 2 petits ou plus. */
function family() {
  const rng = seeded(7);
  const p = createProfile('Test');
  const granny = adult('f', 'Mamie', rng);
  const grandpa = adult('m', 'Papi', rng);
  const [mum] = breed(granny, grandpa, 1, rng).map((b) => ({ ...b, sex: 'f', ageDays: 40 }));
  const dad = adult('m', 'Rex', rng);
  const pups = breed(mum, dad, 5, rng);
  p.animals.push(granny, grandpa, mum, dad, ...pups);
  return { p, granny, grandpa, mum, dad, pups };
}

describe('Carnet de famille', () => {
  it('un animal acheté : parents et grands-parents inconnus, aucun frère', () => {
    const p = createProfile('Test');
    const a = adult('f', 'Bella', seeded(1));
    p.animals.push(a);
    const tree = pedigree(p, a.id);
    expect(tree.bought).toBe(true);
    expect(tree.mother.unknown).toBe(true);
    expect(tree.father.unknown).toBe(true);
    expect(Object.values(tree.grand).every((x) => x.unknown)).toBe(true);
    expect(tree.siblings).toEqual([]);
    expect(familySize(tree)).toBe(0);
  });

  it('un chiot : sa mère, son père, ses grands-parents maternels, ses frères et sœurs', () => {
    const { p, granny, grandpa, mum, dad, pups } = family();
    const tree = pedigree(p, pups[0].id);
    expect(tree.bought).toBe(false);
    expect(tree.mother.id).toBe(mum.id);
    expect(tree.father.id).toBe(dad.id);
    expect(tree.grand.mm.id).toBe(granny.id);
    expect(tree.grand.mf.id).toBe(grandpa.id);
    expect(tree.grand.fm.unknown).toBe(true);
    expect(tree.siblings.map((s) => s.id).sort()).toEqual(pups.slice(1).map((s) => s.id).sort());
    expect(tree.siblings.every((s) => s.full)).toBe(true);
  });

  it('la maman : ses petits et ses parents', () => {
    const { p, granny, mum, pups } = family();
    const tree = pedigree(p, mum.id);
    expect(tree.children.map((c) => c.id).sort()).toEqual(pups.map((c) => c.id).sort());
    expect(tree.mother.id).toBe(granny.id);
  });

  it('un demi-frère (même mère, autre père) n\'est pas un frère « complet »', () => {
    const { p, mum, pups } = family();
    const other = adult('m', 'Filou', seeded(3));
    p.animals.push(other);
    const [half] = breed(mum, other, 20, seeded(4));
    p.animals.push(half);
    const sib = pedigree(p, pups[0].id).siblings.find((s) => s.id === half.id);
    expect(sib).toBeTruthy();
    expect(sib.full).toBe(false);
  });

  it('un parent parti (🌈 Souvenirs) reste dans l\'arbre, marqué « parti »', () => {
    const { p, dad, pups } = family();
    p.animals = p.animals.filter((x) => x.id !== dad.id);
    p.memorial.push(memorialEntry(dad, 30, 9));
    const tree = pedigree(p, pups[0].id);
    expect(tree.father.id).toBe(dad.id);
    expect(tree.father.gone).toBe(true);
    expect(tree.father.name).toBe('Rex');
    expect(tree.father.look.coat).toBe(dad.look.coat);
  });

  it('robe hors du catalogue (petit de deux robes) : sa fiche garde toute son apparence, même après son départ', () => {
    const mum = createAnimal({ species: 'horse', breed: 'arabe', colorIndex: 0, sex: 'f', ageDays: 900 });
    const dad = createAnimal({ species: 'horse', breed: 'arabe', colorIndex: 1, sex: 'm', ageDays: 900 });
    const foal = breed(mum, dad, 3, seeded(2)).find((x) => ![mum, dad].some((parent) => parent.look.coat === x.look.coat));
    expect(memorialEntry(foal, 30, 1).look).toEqual(foal.look);
    // (robe du catalogue : la fiche reste courte, la vignette se refait d'après la race)
    expect(memorialEntry(mum, 30, 9).look.scale).toBeUndefined();
  });

  it('une ligne des Souvenirs garde ses anciens champs (nom, espèce, années)', () => {
    const { dad } = family();
    const m = memorialEntry(dad, 30, 9);
    expect(m).toMatchObject({ name: 'Rex', g: 'm', species: 'dog', years: 9, day: 30 });
  });

  it('anciennes parties : Souvenirs sans fiche et parent disparu → inconnu, sans erreur', () => {
    const { p, dad, pups } = family();
    p.animals = p.animals.filter((x) => x.id !== dad.id);
    p.memorial.push({ name: 'Rex', g: 'm', species: 'dog', breed: 'labrador', years: 9, day: 30 });
    const tree = pedigree(p, pups[0].id);
    expect(tree.father.unknown).toBe(true);
    expect(tree.mother.unknown).toBeFalsy();
  });

  it('père absent à la naissance (la mère notée deux fois) : père inconnu, mère connue', () => {
    const { p, mum } = family();
    const [pup] = breed(mum, mum, 40, seeded(9));
    p.animals.push(pup);
    const { mother, father } = parentsOf(familyIndex(p), { ...pup });
    expect(mother.id).toBe(mum.id);
    expect(father.unknown).toBe(true);
  });

  it('les animaux confiés (clients) ne font pas partie des familles', () => {
    const { p } = family();
    const client = { ...adult('f', 'Cliente', seeded(5)), client: { kind: 'pension' } };
    p.animals.push(client);
    expect(familyIndex(p).has(client.id)).toBe(false);
    expect(pedigree(p, client.id)).toBeNull();
  });
});
