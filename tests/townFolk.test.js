// 🚶 Les gens de la petite ville, le doigt (ce qui est devant gagne), le parc à chiens et le sac des chats, sans image.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildAvatar } from '../src/game/models/avatarModel.js';
import { CatPack } from '../src/game/town/CatPack.js';
import { DogPark } from '../src/game/town/DogPark.js';
import { FarmCar } from '../src/game/town/FarmCar.js';
import { TownBatch } from '../src/game/town/townBatch.js';
import { TownFolk } from '../src/game/town/TownFolk.js';
import { DOG_PARK } from '../src/game/town/townPlaces.js';
import { buildStreet } from '../src/game/town/townStreet.js';
import { fakeDocument } from './fixtures/careCtx.js';
import { fakeGame, petOf, STEP } from './fixtures/townStage.js';

// (la bulle est de la page : ici, on retient seulement ce qui se dit)
const said = vi.hoisted(() => []);
vi.mock('../src/ui/townTalk.js', () => ({
  sayBubble: (o) => {
    const b = { ...o, place() {}, bye() { b.isAnswered = true; }, close() { b.isClosed = true; } };
    said.push(b);
    return b;
  },
}));

beforeAll(() => {
  fakeDocument();
  vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
});
afterAll(() => vi.unstubAllGlobals());

const FEET = 0.1; // (m)

describe('👆 toucher sa voiture : ce qui est devant gagne', () => {
  const box = (w, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, w));
    mesh.position.set(0, 0.8, z);
    mesh.updateMatrixWorld(true);
    return mesh;
  };
  /** Le doigt sur la voiture, la caméra à dix mètres. */
  const touchCar = ({ dogAt = null, wallAt = null, leavesAt = null, inside = null, isFaded = false, whiskersAt = null } = {}) => {
    const game = Object.assign(fakeGame(), { interiors: { inside }, walkTo: vi.fn() });
    const { world } = game;
    if (dogAt !== null) game.entities.set('jazz', { root: box(0.6, dogAt) });
    if (wallAt !== null) world.insideBuilding = (x, y, z) => Math.abs(z - wallAt) < 1;
    for (const z of [wallAt, leavesAt]) if (z !== null) world.group.add(box(2, z));
    if (isFaded) game.faded = new Set(world.group.children);
    if (whiskersAt !== null) {
      const line = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.5, 0.8, whiskersAt), new THREE.Vector3(0.6, 0.8, whiskersAt)]);
      game.entities.set('pixel', { root: new THREE.Group().add(new THREE.LineSegments(line)) });
    }
    const car = new FarmCar(game);
    Object.assign(car, { spot: { x: 0, z: 0, heading: 0 }, group: new THREE.Group().add(box(2, 0)) });
    game.scene.add(car.group);
    const eye = new THREE.Vector3(0, 1.4, 10);
    const isTaken = car.onTap(new THREE.Raycaster(eye, new THREE.Vector3(0, 0.8, 0).sub(eye).normalize()));
    expect(game.walkTo).toHaveBeenCalledTimes(isTaken ? 1 : 0);
    return isTaken;
  };

  it('rien devant, ou seulement un feuillage : elle y va', () => {
    expect(touchCar()).toBe(true);
    expect(touchCar({ leavesAt: 4 })).toBe(true);
  });

  it("un animal ou un mur devant : ce n'est pas la voiture qu'on touche", () => {
    expect(touchCar({ dogAt: 4 })).toBe(false);
    expect(touchCar({ wallAt: 4 })).toBe(false);
  });

  it("ce qu'on voit au travers ne la cache pas : un toit effacé par la caméra, les moustaches d'un chat à côté", () => {
    expect(touchCar({ wallAt: 4, isFaded: true })).toBe(true);
    expect(touchCar({ whiskersAt: 4 })).toBe(true);
  });

  it('un animal ou un mur derrière elle ne compte pas ; dans la maison, elle ne répond pas', () => {
    expect(touchCar({ dogAt: -4 })).toBe(true);
    expect(touchCar({ wallAt: -4 })).toBe(true);
    expect(touchCar({ inside: 'house' })).toBe(false);
  });
});

describe('🚶 les gens de la ville', () => {
  const town = (...pets) => {
    const game = fakeGame();
    const plain = new THREE.MeshBasicMaterial();
    buildStreet(new TownBatch(new Proxy({}, { get: () => plain, ownKeys: () => [] })), game.world, 'summer');
    const solid = (p, m) => game.world.colliders.find((c) => Math.abs(p.x - c.x) < c.hw + m && Math.abs(p.z - c.z) < c.hd + m);
    game.player.avatar = buildAvatar({ skin: 0xe0ac86, hair: 0x4a3222, hairStyle: 'long', top: 0x4f7a8c, bottom: 0x3a3f4a, shoes: 0x3b2a20, hat: false }, 1);
    game.player.root.add(game.player.avatar.root);
    game.player.position.set(-1.4, 0, 9);
    Object.assign(game, { interiors: { inside: null }, town: { isFirstVisit: false }, ui: { isBlocking: () => false, panel: null }, animalsHere: () => [...game.entities.values()].map((e) => e.data) });
    const list = pets.map((s, i) => petOf(game, s, `${s}${i}`));
    list.forEach((e, i) => e.position.set(-1.4 + (i + 1) * 0.8, 0, 9));
    Object.assign(game, { camera: new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 500) });
    game.camera.position.set(-1.4, 3.4, 15.5); // (derrière elle, comme en jeu)
    game.camera.lookAt(-1.4, 1.2, 9);
    game.camera.updateMatrixWorld();
    return { game, list, solid };
  };

  it('ils se promènent deux minutes sans entrer dans rien, et l\'un vient parler', () => {
    said.length = 0;
    const { game, list, solid } = town('dog');
    const folk = new TownFolk(game);
    expect(folk.people.length).toBeGreaterThanOrEqual(6);
    let moved = 0;
    const from = folk.people.map((w) => w.position.clone());
    const heard = new Set();
    for (let t = 0; t < 120; t += STEP) {
      folk.update(STEP);
      for (const w of folk.people) if (!w.seat) expect(solid(w.position, 0.05), `${t.toFixed(1)} s`).toBeUndefined();
      const { now } = folk.talk;
      if (now && !heard.has(now)) {
        const head = now.who.position.clone().setY(1.7).project(game.camera);
        expect(Math.abs(head.x) < 1 && Math.abs(head.y) < 1 && head.z < 1, 'on le voit').toBe(true);
        heard.add(now);
        folk.talk.answer();
      }
    }
    folk.people.forEach((w, i) => { moved += w.position.distanceTo(from[i]) > 2 ? 1 : 0; });
    expect(moved).toBeGreaterThan(1);
    expect(said.length).toBeGreaterThan(0);
    expect(said.length).toBeLessThan(5); // (jamais envahissant)
    expect(list[0].happyFor).toBeGreaterThan(0);
    folk.dispose();
    expect(folk.people).toHaveLength(0);
  });

  it("un passant touché du doigt s'arrête, se tourne vers elle et répond ; si elle ne vient pas, il s'en va", () => {
    said.length = 0;
    const { game } = town('dog');
    game.walkTo = vi.fn();
    const folk = new TownFolk(game);
    const run = (seconds) => { for (let t = 0; t < seconds; t += STEP) folk.update(STEP); };
    const who = folk.people.find((w) => !w.seat && !w.dog);
    const p = who.position;
    const touch = (beside = 0, high = 1) => { // (le doigt, vu d'une caméra derrière elle ; à côté de lui, à quelle hauteur, en m)
      const eye = new THREE.Vector3(p.x, 3.4, p.z + 14);
      const finger = new THREE.Raycaster(eye, new THREE.Vector3(p.x + beside, high, p.z).sub(eye).normalize());
      return folk.onTap(Object.assign(finger, { camera: game.camera }));
    };
    const standAt = (dz) => game.player.position.set(p.x, 0, p.z + dz);
    who.walk([new THREE.Vector3(p.x, 0, p.z - 30)]); // (il lui tourne le dos et s'éloigne)
    run(1);
    standAt(8);
    expect(touch(1.2)).toBe(false);
    const dog = game.entities.get('dog0');
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 0.4));
    wall.position.set(p.x, 2, p.z + 5);
    wall.updateMatrixWorld();
    game.world.group.add(wall);
    game.world.insideBuilding = (x, y, z) => Math.abs(z - wall.position.z) < 0.5;
    expect(touch(), 'un mur devant lui').toBe(false);
    game.world.group.remove(wall);
    dog.position.set(p.x, 0, p.z + 1.2);
    dog.root.updateMatrixWorld(true);
    expect(touch(0, FEET), 'son chien devant lui').toBe(false);
    dog.position.set(p.x + 4, 0, p.z);
    dog.root.updateMatrixWorld(true);
    expect(touch(0.3)).toBe(true);
    run(2);
    const stop = p.clone();
    run(1);
    expect(p.distanceTo(stop)).toBeLessThan(0.05);
    expect(Math.abs(Math.sin(who.heading)), 'il la regarde').toBeLessThan(0.2);
    expect(Math.cos(who.heading)).toBeGreaterThan(0.9);
    expect(said).toHaveLength(0); // (encore loin : il l'attend)
    standAt(4);
    run(0.2);
    expect(said).toHaveLength(1);
    folk.talk.close();
    standAt(8);
    touch();
    run(10);
    expect(said).toHaveLength(1);
    expect(who.isHeld).toBe(false);
    expect(p.distanceTo(stop)).toBeGreaterThan(0.3); // (il a repris son chemin)
    folk.dispose();
  });

  it('le petit parc : les chiens entrent, courent sans sortir de la clôture, et reviennent quand on les rappelle', () => {
    for (const names of [['dog'], ['dog', 'dog', 'dog']]) {
      const { game, list } = town(...names);
      const p = game.player.position.set(DOG_PARK.gate, 0, DOG_PARK.z0 - 1);
      list.forEach((e, i) => e.position.set(p.x - 0.7 + i * 0.7, 0, p.z - 0.4));
      const park = new DogPark(game, list);
      expect(!!park.friend).toBe(names.length === 1); // (un seul chien : un copain l'attend)
      park.toggle();
      let farthest = 0;
      let highest = 0;
      for (let t = 0; t < 14; t += STEP) {
        park.update(STEP);
        if (t < 4) continue;
        for (const e of list) {
          const { x, y, z } = e.position;
          expect(x > DOG_PARK.x0 + 0.3 && x < DOG_PARK.x1 - 0.3 && z > DOG_PARK.z0 + 0.3 && z < DOG_PARK.z1 - 0.3, `${t.toFixed(1)} s : ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
          farthest = Math.max(farthest, Math.abs(x - p.x));
          highest = Math.max(highest, y);
        }
      }
      expect(farthest).toBeGreaterThan(3); // (ils ont couru)
      expect(highest).toBeGreaterThan(0.3); // (et sauté la barre)
      expect(list.every((e) => e.scripted && !e.data.leashed)).toBe(true);
      p.set(4, 0, 30); // (elle s'en va : ils la rattrapent)
      for (let t = 0; t < 9; t += STEP) park.update(STEP);
      expect(list.every((e) => !e.scripted && e.data.following && e.data.leashed && e.position.distanceTo(p) < 1.6)).toBe(true);
      expect(park.isPlaying).toBe(false);
      park.dispose();
    }
  });

  it('les chats restent dans le sac, et descendent dans une boutique', () => {
    const { game, list } = town('cat', 'cat', 'cat');
    const pack = new CatPack(game, list);
    const p = game.player.position;
    const far = () => Math.max(...list.map((e) => Math.hypot(e.position.x - p.x, e.position.z - p.z)));
    for (let i = 0; i < 20; i++) {
      p.x += 0.1;
      pack.update(STEP);
    }
    expect(far()).toBeLessThan(0.6);
    expect(Math.min(...list.map((e) => e.position.y))).toBeGreaterThan(0.6);
    expect(list.every((e) => e.bagged && !e.data.following)).toBe(true);
    game.interiors.inside = 'petmarket';
    for (let i = 0; i < 60; i++) pack.update(STEP);
    expect(list.every((e) => !e.bagged && !e.scripted && e.data.following && e.position.y < 0.01)).toBe(true);
    game.interiors.inside = null;
    pack.update(STEP);
    expect(list.every((e) => e.bagged)).toBe(true);
    pack.dispose();
    expect(list.every((e) => !e.bagged && !e.scripted)).toBe(true);
  });
});
