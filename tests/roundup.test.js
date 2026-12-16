// Le chien rassemble les chevaux au pré et les ramène vers l'écurie.
import { describe, it, expect } from 'vitest';
import { groupOf, behindSpot, dogSpot, allArrived, arrivedAt, pickHerdDog, ROUNDUP } from '../src/sim/roundup.js';

const door = { x: 0, z: 0 };
const herd = [{ x: 0, z: 20 }, { x: 2, z: 22 }, { x: -2, z: 21 }];

describe('le chien de berger et les chevaux', () => {
  it('se place derrière le groupe, à l\'opposé de la porte', () => {
    const g = groupOf(herd);
    expect(g.center.z).toBeCloseTo(21);
    const s = behindSpot(g, door, 0);
    expect(s.z).toBeGreaterThan(g.center.z + g.spread);
  });

  it('balaye de gauche à droite derrière eux', () => {
    const g = groupOf(herd);
    const a = behindSpot(g, door, 0.6);
    const b = behindSpot(g, door, 0.6 + Math.PI / ROUNDUP.sweep);
    expect(Math.sign(a.x)).not.toBe(Math.sign(b.x));
  });

  it('entre le groupe et la porte, il les contourne au lieu de foncer dedans', () => {
    const g = groupOf(herd);
    const s = dogSpot({ x: 0.5, z: 10 }, g, door, 0);
    const d = Math.hypot(s.x - g.center.x, s.z - g.center.z);
    expect(d).toBeGreaterThan(g.spread + 1); // il garde ses distances
    expect(Math.abs(s.x)).toBeGreaterThan(3); // il passe par le côté
  });

  it('c\'est fini quand tous sont devant la porte', () => {
    expect(allArrived(herd, door)).toBe(false);
    expect(allArrived([{ x: 1, z: 1 }, { x: -1, z: 0.5 }], door)).toBe(true);
    expect(arrivedAt({ x: 0, z: ROUNDUP.arrive + 0.1 }, door)).toBe(false);
  });

  it('prend le chien de berger s\'il y en a un, sinon le meilleur chien libre', () => {
    const dogs = [
      { id: 'a', species: 'dog', skills: { herding: 5 } },
      { id: 'b', species: 'dog', skills: { herding: 30 } },
      { id: 'c', species: 'dog', following: true, role: 'herder' },
    ];
    expect(pickHerdDog(dogs).id).toBe('b');
    expect(pickHerdDog([...dogs, { id: 'd', species: 'dog', role: 'herder' }]).id).toBe('d');
    expect(pickHerdDog([{ id: 'e', species: 'dog', housed: true }])).toBeNull();
  });
});

describe('le chien dans les menus de l\'écurie et du paddock', async () => {
  const { buildingActions } = await import('../src/sim/buildings.js');
  const find = (list, id) => list.find((a) => a.id === id);
  it('« Le chien rentre les chevaux » au paddock, s\'il y a un chien', () => {
    const withDog = buildingActions('paddock', { hour: 18, count: { horse: 2, dog: 1 } });
    expect(find(withDog, 'dogHorsesIn').enabled).toBe(true);
    const noDog = buildingActions('paddock', { hour: 18, count: { horse: 2, dog: 0 } });
    expect(find(noDog, 'dogHorsesIn')).toMatchObject({ enabled: false, reason: 'noDog' });
  });
  it('« Le chien sort les chevaux au pré » à l\'écurie, le jour', () => {
    expect(find(buildingActions('stable', { hour: 10, count: { horse: 1, dog: 1 } }), 'dogHorsesOut').enabled).toBe(true);
    expect(find(buildingActions('stable', { hour: 23, count: { horse: 1, dog: 1 } }), 'dogHorsesOut').enabled).toBe(false);
  });
});
