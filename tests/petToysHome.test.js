// Les jouets achetés, à la maison (src/game/PetToys.js) et dans le soin « Jouer » (src/ui/minigames/petToyCare.js),
// construits sans rendu : peu à la fois dans la cour, rien qui traîne après, l'animal rendu à sa vie.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { createAnimal } from '../src/sim/animal.js';
import { favouriteToy } from '../src/sim/petTastes.js';

vi.setConfig({ testTimeout: 60000 });

const STEP = 1 / 30;
let PetToys;
let care;

beforeAll(async () => {
  const ctx2d = new Proxy({}, {
    get: (_, k) => {
      if (k === 'measureText') return () => ({ width: 40 });
      if (k === 'getImageData' || k === 'createImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray((w | 0 || 1) * (h | 0 || 1) * 4), width: w, height: h });
      return () => ctx2d;
    },
  });
  globalThis.document ??= {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } },
    getElementById: () => null, createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }),
  };
  globalThis.window ??= { addEventListener() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844 };
  ({ PetToys } = await import('../src/game/PetToys.js'));
  care = await import('../src/ui/minigames/petToyCare.js');
}, 60000);

const animal = (species, name, extra = {}) => ({
  ...createAnimal({ species, breed: { dog: 'golden', cat: 'europeen' }[species], ageDays: 900, name, sex: 'f', location: 'maison', colorIndex: 0, seed: 5 }), id: name, ...extra,
});

function farm(petToys, animals = []) {
  const house = { x: 10, z: -4, w: 8, d: 5, model: { group: new THREE.Group() } };
  const entities = new Map(animals.map((data) => {
    const root = new THREE.Group();
    root.position.set(10, 0, 1.5);
    return [data.id, { data, root, position: root.position, model: {}, heading: 0, scale: 1, speed: 0, stage: 'adult', pose() {}, snap() { root.position.y = 0; } }];
  }));
  const spots = new Map(animals.map((a, i) => [a.id, { lx: i - 1, lz: -1.5, y: 0.1, turn: 0 }]));
  return {
    world: { interiors: { pethouse: house }, colliders: [], group: new THREE.Group(), heightAt: () => 0 },
    profile: { petToys, clock: 600, animals }, animalsHere: () => animals, entities, player: { position: new THREE.Vector3(10, 0, 6) }, ui: {},
    interiors: { petRoom: { key: 'k', spots, colliders: [], sleepers: () => animals } },
  };
}

describe('les jouets à la maison', () => {
  let game;
  let toys;
  beforeEach(() => {
    game = farm({ squeakyBall: 'red', knotRope: 'red', frisbee: 'red', catTree: 'grey', plushDuck: 'honey' }, [animal('dog', 'Perle', { bowl: { model: 'ceramic', color: 'rose' } })]);
    toys = new PetToys(game);
    toys.update(1);
  });

  it('trois au plus dans la cour, l’arbre à chat et les autres dedans, la gamelle devant son panier', () => {
    expect(toys.yard).toHaveLength(3);
    expect(toys.yard.map((x) => x.id)).not.toContain('catTree');
    expect(game.world.group.children).toHaveLength(6); // (chaque jouet et son ombre)
    for (const { mesh, shadow } of toys.yard) {
      expect(shadow.mesh.position.distanceTo(mesh.position)).toBeLessThan(0.01);
      expect(shadow.mesh.material.opacity).toBeGreaterThan(0.4);
    }
    expect(toys.inside).toBeTruthy();
    expect(toys.bowls).toHaveLength(1);
    for (const { mesh } of toys.yard) expect(mesh.position.z).toBeGreaterThan(-1.5 + 1);
  });

  it('rien ne reste quand on quitte la ferme', () => {
    const { group } = game.world.interiors.pethouse.model;
    game.world.interiors = {};
    toys.update(1);
    expect(game.world.group.children).toHaveLength(0);
    expect(group.children).toHaveLength(0);
    expect(toys.key).toBe('');
  });

  it('il joue tout seul un moment, puis reprend sa vie, un peu plus content', () => {
    const e = game.entities.get('Perle');
    const { happiness, exercise } = e.data.needs;
    toys.start(e, toys.yard[0]);
    expect(e.careHold).toBe(true);
    for (let t = 0; t < 14 && toys.play; t += STEP) toys.update(STEP);
    expect(toys.play).toBe(null);
    expect(e.careHold).toBe(false);
    expect((e.data.needs.happiness ?? 0) + (e.data.needs.exercise ?? 0)).toBeGreaterThanOrEqual((happiness ?? 0) + (exercise ?? 0));
    expect(toys.invite(e)).toBe(false); // (il se repose d'abord)
  });

  it('il s’arrête aussitôt qu’on l’appelle', () => {
    const e = game.entities.get('Perle');
    toys.start(e, toys.yard[0]);
    toys.update(STEP);
    e.data.following = true;
    toys.update(STEP);
    expect(toys.play).toBe(null);
    expect(e.careHold).toBe(false);
  });
});

describe('le soin « Jouer »', () => {
  it('son préféré d’abord ; sans jouet acheté, rien ne change', () => {
    const dog = animal('dog', 'Perle');
    expect(care.careToys({}, dog)).toEqual([]);
    const profile = { petToys: { squeakyBall: 'red', knotRope: 'red', frisbee: 'red', plushDuck: 'honey', chewBone: 'natural', mouse: 'grey' } };
    const list = care.careToys(profile, dog).map((x) => x.id);
    expect(list).not.toContain('mouse');
    if (list.includes(favouriteToy(dog))) expect(list[0]).toBe(favouriteToy(dog));
  });

  it('les consignes parlent du jouet qu’on tient', () => {
    const pairs = [['Touche l’herbe près de Perle', 'Touche le sol près de Perle']];
    const say = (text) => care.toyHint(text, pairs, { from: '⚽', icon: '🦆' });
    expect(say('Touche l’herbe près de Perle\u00a0! ⚽⚽')).toBe('Touche le sol près de Perle ! 🦆🦆');
    expect(say('Encore\u00a0! ⚽')).toBe('Encore\u00a0! 🦆');
  });

  it('le chat garde sa plume, et le bouton rond passe d’un jouet à l’autre', () => {
    const list = care.careToys({ petToys: { mouse: 'grey' } }, animal('cat', 'Minou'));
    expect(list.map((x) => x.id).sort()).toEqual(['featherWand', 'mouse']);
    const toy = new care.CareToy(list, { hang: true });
    const view = { x0: 0, y0: 0, x1: 400, y1: 700 };
    const before = toy.id;
    expect(toy.press({ x: 300, y: 600 }, view)).toBe(false);
    expect(toy.press({ x: 40, y: 78 }, view)).toBe(true);
    expect(toy.id).not.toBe(before);
    toy.drop();
    expect(toy.group.children).toHaveLength(0);
  });
});
