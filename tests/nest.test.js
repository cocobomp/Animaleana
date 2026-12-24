// 🍼 Le nid d'une maman dans la ferme, et ses petits blottis contre elle (src/game/nest.js, src/game/snuggle.js).
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { fitShade } from '../src/game/softShade.js';
import { fakeDocument } from './fixtures/careCtx.js';

let buildNest;
let nestStep;
let snugSpot;
let snuggleUp;
let wakeUp;

beforeAll(async () => {
  fakeDocument();
  ({ buildNest, nestStep } = await import('../src/game/nest.js'));
  ({ snugSpot, snuggleUp, wakeUp } = await import('../src/game/snuggle.js'));
});

/** Un animal de la ferme, réduit à ce que le nid en lit. */
function animal({ id = 'm', species = 'dog', x = 0, z = 0, heading = 0, scale = 1, bodyLen = 0.62 } = {}) {
  const position = { x, y: 0, z };
  return {
    data: { id, species, look: { bodyLen } }, scale, heading, position, root: { position }, sp: { walkSpeed: 1 },
    target: { set() {} }, state: 'walk', timer: 0, sleeping: false, speed: 0,
  };
}

describe('le nid', () => {
  it('la paille reste au-dessus du sol jusqu\'au milieu, plus haute au bord', () => {
    const nest = buildNest('sheep', 1, { thick: 0.07 });
    expect(nest.floor).toBeCloseTo(0.07);
    expect(nest.heightAt(0, 0)).toBeCloseTo(0.07);
    expect(nest.heightAt(nest.r * 0.4, 0)).toBeCloseTo(0.07);
    expect(nest.heightAt(nest.r * 0.71, 0)).toBeGreaterThan(0.12);
    nest.dispose();
  });

  it('le chien et le chat ont un panier : le coussin les porte', () => {
    for (const species of ['dog', 'cat']) {
      const nest = buildNest(species, 0.6);
      expect(nest.floor).toBeGreaterThan(0.03);
      expect(nest.heightAt(0, 0)).toBeCloseTo(nest.floor, 2);
      nest.dispose();
    }
  });

  it('elle y va, s\'y couche, et n\'en bouge plus', () => {
    const e = animal({ x: 3 });
    e.nest = { x: 0, z: 0, floor: 0.05, there: false, waited: 0, put() {} };
    nestStep(e, 0.1);
    expect(e.targetSpeed).toBeGreaterThan(0);
    expect(e.posing).toBeUndefined();
    e.position.x = 0.2;
    for (let i = 0; i < 40; i++) nestStep(e, 0.1);
    expect(e).toMatchObject({ targetSpeed: 0, posing: 'down', sleeping: false });
    expect(e.nest.up).toBeGreaterThan(0.045);
  });

  it('l\'ombre douce sous elle tient dans le creux plat, puis reprend sa taille', () => {
    const root = new Group();
    root.scale.setScalar(1.5);
    const shade = Object.assign(new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true })), { renderOrder: -1 });
    shade.scale.set(0.4, 1, 1);
    root.add(new Mesh(), shade);
    const nest = buildNest('sheep', 1, { thick: 0.07 });
    expect(nest.heightAt(nest.flat, 0)).toBeCloseTo(nest.floor);
    fitShade({ root }, nest.flat * 2);
    expect(shade.scale.x).toBeLessThan(0.4);
    expect(shade.scale.z * 1.5).toBeCloseTo(nest.flat * 2);
    fitShade({ root });
    expect(shade.scale.toArray()).toEqual([0.4, 1, 1]);
    expect(() => fitShade(null)).not.toThrow();
    nest.dispose();
  });
});

describe('les petits blottis', () => {
  it('ils se couchent le long de son ventre, le nez vers elle, chacun à sa place', () => {
    const mum = animal({ heading: 0.7, x: 5, z: -2 });
    const babies = ['a', 'b', 'c', 'd', 'e'].map((id) => animal({ id, scale: 0.27 }));
    const spots = babies.map((e, i) => snugSpot(mum, e, { i, n: babies.length }));
    for (const s of spots) {
      const [dx, dz] = [mum.position.x - s.x, mum.position.z - s.z];
      const side = Math.abs(dx * Math.cos(mum.heading) - dz * Math.sin(mum.heading));
      expect(side).toBeGreaterThan(0.1);
      expect(side).toBeLessThan(0.35);
      expect(Math.sin(s.heading) * dx + Math.cos(s.heading) * dz).toBeGreaterThan(0);
    }
    for (let i = 1; i < spots.length; i++) expect(Math.hypot(spots[i].x - spots[i - 1].x, spots[i].z - spots[i - 1].z)).toBeGreaterThan(0.06);
  });

  it('ils attendent qu\'elle soit couchée, dorment, puis se réveillent avec elle', () => {
    const mum = animal();
    const baby = animal({ id: 'b', scale: 0.27 });
    mum.nest = { x: 0, z: 0, floor: 0.05, there: false };
    snuggleUp(mum, [baby]);
    expect(baby.nest).toBeUndefined();
    mum.nest.there = true;
    snuggleUp(mum, [baby]);
    expect(baby.nest.mum).toBe('m');
    for (let i = 0; i < 40; i++) nestStep(baby, 0.1);
    expect(baby.sleeping).toBe(true);
    wakeUp([mum, baby], 'm');
    expect(baby.nest).toBeNull();
    expect(mum.nest).not.toBeNull();
  });
});
