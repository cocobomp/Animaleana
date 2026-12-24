// Les essais de l'animalerie et les jeux des jouets, déroulés sans rendu : chacun finit, l'animal garde les pattes au
// sol à la fin et reprend sa vie, le jouet reste par terre.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { FLOOR, SHELF_PLAN, SINK, showHeight } from '../src/game/town/petMarketPlan.js';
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
    ...await import('../src/game/town/petMarketToyTrial.js'), ...await import('../src/game/models/avatarModel.js'),
  };
}, 60000);

function shop() {
  const group = new THREE.Group();
  group.position.set(8.2, -0.13, -3);
  group.updateMatrixWorld(true);
  return { group, building: { model: { group } }, game: { player: girl(), world: { heightAt: () => 0, interiors: { petmarket: { model: { group } } } } } };
}

/** La joueuse : son vrai avatar, qui fait ses gestes (move : une image). */
function girl() {
  const avatar = m.buildAvatar({ skin: 0xe3b08c, hair: 0x5a3520, hairStyle: 'long', top: 0x3f7a74, bottom: 0x3a4152, shoes: 0x4a372a, hat: false, body: 'woman' }, 1);
  const root = new THREE.Group();
  root.add(avatar.root);
  const move = (dt) => {
    root.rotation.y = player.heading;
    m.animateAvatarWalk(avatar, 0, 0);
    m.updateAvatarLife(avatar, dt, { speed: 0, riding: false, carry: false });
  };
  const player = { avatar, position: root.position, heading: 0, auto: {}, move };
  return player;
}

function pet(species, ageDays, scale) {
  const data = createAnimal({ species, breed: { dog: 'golden', cat: 'europeen', rabbit: 'belier' }[species], ageDays, name: 'Perle', sex: 'f', location: 'maison', colorIndex: 0, seed: 3 });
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
      const colors = Object.keys(itemColors(item));
      for (const color of colors.length ? colors : [undefined]) { // (une friandise n'a pas de couleur)
        show.set(shelf, item, { color, a: isShared(item) ? null : dog });
        show.root.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(show.model.object);
        expect(box.min.y - building.model.group.position.y).toBeCloseTo(showHeight(shelf), 3);
      }
      show.update(1);
      const { visible, position, scale } = show.shadow.mesh;
      expect([visible, position.y]).toEqual([true, showHeight(shelf)]); // (son ombre, sur le plateau)
      expect(Math.max(scale.x, scale.z)).toBeCloseTo(show.radius, 1);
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

/** La caméra de l'essai, sur un téléphone tenu debout. shot : ce que donne ToyTrial.shot(). */
function phoneCamera({ at, heading, dist, pitch }) {
  const cam = new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 60);
  cam.position.copy(at).add(new THREE.Vector3(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)).multiplyScalar(dist));
  cam.lookAt(at);
  cam.updateMatrixWorld(true);
  return cam;
}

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

  it('le plumeau reste dans sa main, les plumes à portée du chat ; après, elle est devant le rayon', () => {
    const { game, group } = shop();
    const { player } = game;
    const entity = pet('cat', 900, 1);
    let isDone = false;
    const trial = new m.ToyTrial({ game, entity, shelf: 'cats', id: 'featherWand', play: 'wand', color: 'mint', onDone: () => { isDone = true; } });
    let nearest = Infinity;
    for (let t = 0; !isDone && t < LONGEST; t += STEP) {
      player.move(STEP);
      trial.update(STEP);
      const grip = trial.toy.localToWorld(new THREE.Vector3(-0.21, 0, 0));
      expect(grip.distanceTo(player.avatar.hands[1].getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.01);
      const feathers = trial.toy.localToWorld(new THREE.Vector3(0.24, 0, 0));
      expect(feathers.y).toBeGreaterThan(0.1);
      nearest = Math.min(nearest, feathers.distanceTo(trial.play.actor.mouth(new THREE.Vector3())));
    }
    expect(isDone).toBe(true);
    expect(nearest).toBeLessThan(0.16);
    trial.stop();
    expect(player.auto).toBeNull();
    const [x, z] = SHELF_PLAN.cats.stand;
    expect(Math.hypot(player.position.x - group.position.x - x, player.position.z - group.position.z - z)).toBeLessThan(0.01);
  });

  it.each(Object.keys(PET_TOYS))('%s : à la fin le magasin range tout au milieu de l’image, et l’animal est vraiment libre', (id) => {
    const { game, group } = shop();
    const { species: [species], play } = PET_TOYS[id];
    const entity = pet(species, 900, 1);
    let isDone = false;
    const trial = new m.ToyTrial({ game, entity, shelf: play === 'wand' ? 'cats' : 'toys', id, play, color: PET_TOYS[id].colors[0], onDone: () => { trial.stop(); isDone = true; } });
    for (let t = 0; !isDone && t < LONGEST; t += STEP) {
      game.player.move(STEP);
      trial.update(STEP);
    }
    expect(isDone).toBe(true);
    expect([entity.careHold, entity.posing, entity.lookAt]).toEqual([false, null, null]);
    expect(group.children).toHaveLength(0);
  });

  it.each([['wear', null], ['treats', 'biscuit']])('%s : après le collier ou la friandise, il est libre aussi', (shelf, treat) => {
    const { game } = shop();
    const entity = pet('dog', 900, 1);
    let isDone = false;
    const moment = new m.PetMoment({ game, entity, shelf, treat, onDone: () => { moment.stop(); isDone = true; } });
    for (let t = 0; !isDone && t < LONGEST; t += STEP) moment.update(STEP);
    expect(isDone).toBe(true);
    expect([entity.careHold, entity.posing]).toEqual([false, null]);
  });

  it('elle lance d’à côté de la caméra : on ne la voit pas à moitié dans l’image', () => {
    const { game } = shop();
    for (const shelf of ['toys', 'cats']) {
      const trial = new m.ToyTrial({ game, entity: pet('dog', 900, 1), shelf, id: 'plushDuck', play: 'fetch', color: 'cream', onDone() {} });
      const cam = phoneCamera(trial.shot());
      for (const y of [0, 0.8, 1.6]) {
        const p = game.player.position.clone().setY(y).project(cam);
        expect(Math.abs(p.x) > 1.5 || p.z > 1).toBe(true);
      }
      trial.stop();
    }
  });

  it('l’ombre du jouet reste au sol sous lui, et pâlit quand il s’envole', () => {
    const { game, group } = shop();
    const trial = new m.ToyTrial({ game, entity: pet('dog', 900, 1), shelf: 'toys', id: 'squeakyBall', play: 'fetch', color: 'red', onDone() {} });
    const seen = [];
    for (let t = 0; t < 6; t += STEP) {
      trial.update(STEP);
      const { position, material } = trial.shadow.mesh;
      expect(Math.hypot(position.x - trial.toy.position.x, position.z - trial.toy.position.z)).toBeLessThan(0.001);
      expect(group.localToWorld(position.clone()).y).toBeCloseTo(FLOOR - SINK, 3);
      seen.push({ up: trial.toy.position.y - position.y, dark: material.opacity });
    }
    seen.sort((a, b) => a.up - b.up);
    expect(seen[0].dark).toBeGreaterThan(0.5);
    expect(seen.at(-1).dark).toBeLessThan(0.1);
    trial.stop();
  });

  it('avant le lancer, il se plante devant nous, tout entier dans l’image', () => {
    const { game } = shop();
    const entity = pet('dog', 900, 1);
    entity.root.position.copy(game.world.interiors.petmarket.model.group.localToWorld(new THREE.Vector3(-3.2, 0, 1.6)));
    const trial = new m.ToyTrial({ game, entity, shelf: 'toys', id: 'plushDuck', play: 'fetch', color: 'cream', onDone() {} });
    trial.update(STEP);
    const held = trial.toy.position.clone();
    for (let t = 0; trial.toy.position.distanceTo(held) < 0.01 && t < LONGEST; t += STEP) trial.update(STEP);
    const { heading } = entity;
    const cam = phoneCamera(trial.shot());
    for (const along of [-0.5, 0.52]) {
      const end = entity.root.position.clone().add(new THREE.Vector3(Math.sin(heading) * along, 0.6, Math.cos(heading) * along)).project(cam);
      expect(Math.abs(end.x)).toBeLessThan(0.9);
    }
    expect(Math.cos(heading - trial.turn)).toBeGreaterThan(0.9);
    trial.stop();
  });

  it('il suit des yeux le jouet qui bouge, dans son repère à lui', () => {
    const entity = pet('dog', 900, 1);
    entity.heading = Math.PI / 2; // (il regarde vers +x)
    const actor = new m.ToyPlay({ entity, toy: new THREE.Object3D(), id: 'frisbee', stage: { x: 0, z: 0, turn: 0 }, heightAt: () => 0 }).actor;
    actor.watch(actor.mouth(new THREE.Vector3()).add(new THREE.Vector3(2, 0.5, 0)));
    expect(entity.lookAt.x).toBeCloseTo(0, 5);
    expect(entity.lookAt.y).toBeCloseTo(0.5, 5);
    expect(entity.lookAt.z).toBeCloseTo(2, 5);
    actor.watch(null);
    expect(entity.lookAt).toBeNull();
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
