// Les essais de l'animalerie et les jeux des jouets, déroulés sans rendu : chacun finit, l'animal garde les pattes au
// sol à la fin et reprend sa vie, le jouet reste par terre.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { showHeight } from '../src/game/town/petMarketPlan.js';
import { createAnimal } from '../src/sim/animal.js';
import { SHELVES, isShared, itemColors } from '../src/sim/petMarket.js';
import { PET_TOYS } from '../src/sim/petToys.js';

vi.setConfig({ testTimeout: 60000 });

const STEP = 1 / 30;
const LONGEST = 14; // (s) : un essai ne traîne pas
let m;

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
  m = {
    ...await import('../src/game/town/petMarketMoments.js'), ...await import('../src/game/town/petMarketTry.js'),
    ...await import('../src/game/town/petMarketShow.js'), ...await import('../src/game/petToyPlay.js'),
    ...await import('../src/game/models/petToyModels.js'), ...await import('../src/game/town/petMarketTouch.js'),
  };
}, 60000);

function shop() {
  const group = new THREE.Group();
  group.position.set(8.2, -0.13, -3);
  group.updateMatrixWorld(true);
  return { group, building: { model: { group } }, game: { world: { heightAt: () => 0, interiors: { petmarket: { model: { group } } } } } };
}

function pet(species, ageDays, scale) {
  const data = createAnimal({ species, breed: { dog: 'golden', cat: 'europeen', rabbit: 'belier' }[species], ageDays, name: 'Rosie', sex: 'f', location: 'maison', colorIndex: 0, seed: 3 });
  const root = new THREE.Group();
  root.position.set(8.2, 0, 1);
  return { data, root, model: {}, heading: 0, scale, speed: 0, pose() {}, snap() { root.position.y = 0; } };
}

/** Avance jusqu'à la fin ; renvoie la durée (s) et la plus grande hauteur. */
function run(moment, entity, state) {
  let [t, top] = [0, 0];
  while (!state.isDone && t < LONGEST) {
    moment.update(STEP);
    t += STEP;
    top = Math.max(top, entity.root.position.y);
    expect(Number.isFinite(entity.root.position.x + entity.root.position.y + entity.root.position.z)).toBe(true);
  }
  moment.stop();
  expect(entity.careHold).toBe(false);
  expect(entity.scripted).toBe(false);
  expect(entity.root.position.y).toBe(0);
  return { t, top };
}

const PETS = [['dog', 900, 1], ['dog', 9, 0.4], ['cat', 900, 1], ['rabbit', 900, 1]];

describe('le plateau', () => {
  it.each(Object.keys(SHELVES))('%s : chaque article est posé dessus, ni enfoncé ni en l’air, dans chaque couleur', (shelf) => {
    const { building } = shop();
    const dog = pet('dog', 9, 0.4).data;
    for (const item of SHELVES[shelf].items) {
      const show = new m.MarketShow(building);
      for (const color of Object.keys(itemColors(item))) {
        show.set(shelf, item, { color, a: isShared(item) ? null : dog });
        show.root.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(show.model.object);
        expect(box.min.y - building.model.group.position.y).toBeCloseTo(showHeight(shelf), 3);
      }
      show.dispose();
    }
    expect(building.model.group.children).toHaveLength(0);
  });
});

describe('l’essai des paniers', () => {
  it.each(SHELVES.beds.items.map((x) => x.id))('%s : il monte dedans, s’y couche, puis redescend', (id) => {
    const { game, building } = shop();
    for (const [species, age, scale] of PETS.slice(0, 3)) {
      const entity = pet(species, age, scale);
      const show = new m.MarketShow(building);
      show.set('beds', { kind: 'bed', id }, { a: entity.data });
      const state = {};
      const trial = new m.BedTrial({ game, entity, show, isLoved: true, onDone: () => { state.isDone = true; } });
      const { t, top } = run(trial, entity, state);
      expect(t).toBeLessThan(LONGEST);
      expect(top).toBeGreaterThan(0.1);
      show.dispose();
    }
    expect(building.model.group.children).toHaveLength(0);
  });
});

describe('les jouets', () => {
  it.each(Object.keys(PET_TOYS))('%s : chacun y joue à sa façon, jusqu’au bout', (id) => {
    const { game } = shop();
    for (const [species, age, scale] of PETS) {
      if (!PET_TOYS[id].species.includes(species)) continue;
      const entity = pet(species, age, scale);
      const state = {};
      const trial = new m.ToyTrial({ game, entity, shelf: 'toys', id, play: PET_TOYS[id].play, color: PET_TOYS[id].colors[0], onDone: () => { state.isDone = true; } });
      expect(run(trial, entity, state).t).toBeLessThan(LONGEST);
    }
  });

  it('tout seul dans la cour, il repose le jouet par terre, pas loin', () => {
    const entity = pet('dog', 900, 1);
    for (const id of ['squeakyBall', 'chewBone', 'knotRope', 'frisbee', 'plushDuck', 'treatToy']) {
      const scene = new THREE.Scene();
      const toy = m.petToyModel(id, PET_TOYS[id].colors[0]);
      toy.position.set(3, 0, 2);
      scene.add(toy);
      const state = {};
      const play = new m.ToyPlay({ entity, toy, id, stage: { x: 3, z: 2, turn: 0.4 }, heightAt: () => 0, isSolo: true, onDone: () => { state.isDone = true; } });
      expect(run(play, entity, state).t).toBeLessThan(LONGEST);
      expect(toy.position.y).toBeLessThan(0.02);
      expect(Math.hypot(toy.position.x - 3, toy.position.z - 2)).toBeLessThan(1.6);
    }
  });

  it.each(['mouse', 'bellBall', 'tunnel'])('%s : tout seul, le jouet de la cour ne saute pas d’un coup', (id) => {
    const entity = pet('cat', 900, 1);
    const toy = m.petToyModel(id, PET_TOYS[id].colors[0]);
    toy.position.set(3, 0, 2);
    toy.rotation.y = 2.5;
    new THREE.Scene().add(toy);
    const play = new m.ToyPlay({ entity, toy, id, stage: { x: 3, z: 2, turn: 0.4 }, heightAt: () => 0, isSolo: true, onDone: () => {} });
    const last = toy.position.clone();
    for (let t = 0; t < 1; t += STEP) {
      play.update(STEP);
      expect(toy.position.distanceTo(last)).toBeLessThan(0.2);
      last.copy(toy.position);
    }
    if (id === 'tunnel') expect(toy.rotation.y).toBeCloseTo(2.5, 5);
    play.stop();
  });
});

describe('le toucher', () => {
  it('une étagère touchée ouvre le bon article', () => {
    const at = (shelf, x, y, z) => SHELVES[shelf].items[m.stockedAt(shelf, { x, y, z })].id;
    expect(at('beds', 0, 0.5, -1)).toBe('cushion');
    expect(at('bowls', -6.4, 0.8, -4.5)).toBe('duo');
    expect(at('treats', -3.9, 1.3, -4.5)).toBe('biscuit');
    expect(at('wear', 6.5, 1.7, 1.6)).toBe('dogCoat');
    expect(at('wear', 6.5, 1.7, -1)).toBe('collar');
  });

  it('chaque panier de l’estrade se touche', () => {
    const { group } = shop();
    const touch = new m.MarketTouch(group);
    const shelves = new Set(touch.boxes.map((b) => b.userData.target.shelf));
    expect(shelves).toEqual(new Set(Object.keys(SHELVES)));
    expect(touch.boxes.filter((b) => b.userData.target.shelf === 'beds')).toHaveLength(SHELVES.beds.items.length);
    touch.dispose();
  });
});
