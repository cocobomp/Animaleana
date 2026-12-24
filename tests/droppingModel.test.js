// Crottins, bouses et flaques : un modèle par sorte d'animal, partagé, et toujours le même pour une même crotte.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';

import { droppingModel } from '../src/game/models/droppings.js';

const poop = (species, id = 'a1') => droppingModel({ id, kind: 'poop', species });
const heapOf = (group) => group.children.at(-1);

describe('ce que les animaux laissent par terre', () => {
  it('un tas posé sur sa tache, ou une simple flaque', () => {
    expect(poop('horse').children).toHaveLength(2);
    expect(droppingModel({ id: 'a1', kind: 'pee', species: 'horse' }).children).toHaveLength(1);
  });

  it("chaque sorte d'animal a la sienne, à sa taille ; mouton et chèvre partagent la leur", () => {
    const width = (species) => {
      const { geometry } = heapOf(poop(species));
      geometry.computeBoundingBox();
      return geometry.boundingBox.getSize(new THREE.Vector3()).x;
    };
    expect(width('horse')).toBeGreaterThan(width('dog') * 2);
    expect(heapOf(poop('cow')).geometry).not.toBe(heapOf(poop('horse')).geometry);
    expect(heapOf(poop('sheep')).geometry).toBe(heapOf(poop('goat')).geometry);
  });

  it('la même crotte garde sa forme, rien ne passe sous le sol', () => {
    const [once, again] = [poop('horse', 'x7'), poop('horse', 'x7')];
    expect(heapOf(again).geometry).toBe(heapOf(once).geometry);
    expect(again.rotation.y).toBe(once.rotation.y);
    for (const species of ['horse', 'cow', 'dog', 'sheep']) {
      const { position } = heapOf(poop(species)).geometry.attributes;
      const lowest = Math.min(...Array.from({ length: position.count }, (_, i) => position.getY(i)));
      expect(lowest).toBeGreaterThan(-0.015);
      expect(Number.isFinite(lowest)).toBe(true);
    }
  });

  it("la flaque d'un cheval est plus large que celle d'un chien", () => {
    const puddle = (species) => droppingModel({ id: 'p', kind: 'pee', species }).children[0].scale.x;
    expect(puddle('horse')).toBeGreaterThan(puddle('dog'));
  });
});
