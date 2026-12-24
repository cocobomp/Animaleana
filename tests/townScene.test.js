// 🚗 La voiture, la route et la petite ville, construites pour de vrai mais sans image : formes saines, personne n'est
// jamais touché sur la route, chacun monte dans la voiture, la voiture trouve sa place dans la cour.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimalEntity } from '../src/game/AnimalEntity.js';
import { CAR_ACCENT, CAR_COLOR, carForms } from '../src/game/town/bakedCar.js';
import { Boarding } from '../src/game/town/Boarding.js';
import { buildAvatar } from '../src/game/models/avatarModel.js';
import { catBackpack } from '../src/game/town/catBackpack.js';
import { CatPack } from '../src/game/town/CatPack.js';
import { findCarSpot, isFreeSpot } from '../src/game/town/carSpot.js';
import { clearest, wallsBetween } from '../src/game/town/clearView.js';
import { DogPark } from '../src/game/town/DogPark.js';
import { FarmCar } from '../src/game/town/FarmCar.js';
import { PetScript } from '../src/game/town/petScript.js';
import { CowCrossing } from '../src/game/town/roadCows.js';
import { DuckCrossing } from '../src/game/town/roadDucks.js';
import { SlowTractor } from '../src/game/town/roadTractor.js';
import { LevelCrossing } from '../src/game/town/roadTrain.js';
import { TownBatch } from '../src/game/town/townBatch.js';
import { SPREAD, TownFolk } from '../src/game/town/TownFolk.js';
import { TownCar } from '../src/game/town/TownCar.js';
import { DOG_PARK, TOWN_CAR, TOWN_DEFS, TOWN_START } from '../src/game/town/townPlaces.js';
import { TownRoad } from '../src/game/town/TownRoad.js';
import { buildStreet } from '../src/game/town/townStreet.js';
import { SEATS, STOPS, WAYS } from '../src/game/town/townWays.js';
import { createAnimal } from '../src/sim/animal.js';
import { ROAD_EVENTS, ROAD_SECONDS } from '../src/sim/town.js';
import { fakeDocument } from './fixtures/careCtx.js';

// (la bulle est de la page : ici, on retient seulement ce qui se dit)
const said = vi.hoisted(() => []);
vi.mock('../src/ui/townTalk.js', () => ({
  sayBubble: (o) => {
    const b = { ...o, place() {}, bye() { b.isAnswered = true; }, close() { b.isClosed = true; } };
    said.push(b);
    return b;
  },
}));

const STEP = 1 / 30; // (s)
const EVENTS = { cows: CowCrossing, ducks: DuckCrossing, tractor: SlowTractor, train: LevelCrossing };

beforeAll(() => {
  fakeDocument();
  vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
});
afterAll(() => vi.unstubAllGlobals());

function fakeGame() {
  const scene = new THREE.Scene();
  const light = () => new THREE.Object3D();
  const world = {
    heightAt: () => 0, isWater: () => false, colliders: [], interactables: [], fences: [], group: new THREE.Group(), resolveCollisions() {}, insideBuilding: () => false,
    sky: light(), clouds: { mesh: light() }, hemi: light(), sun: Object.assign(light(), { target: light() }), moon: light(), stars: light(), updateSky: () => ({ day: 1 }), updateClouds() {}, structureHomes: new Map(),
  };
  const player = { root: new THREE.Object3D(), heading: 0, speed: 0, get position() { return this.root.position; } };
  return { scene, world, player, camera: new THREE.PerspectiveCamera(), season: 'summer', weather: 'clear', ui: {}, hour: 12, temperature: 20, profile: { clock: 720, settings: {} }, entities: new Map() };
}

const petOf = (game, species, id) => {
  const e = new AnimalEntity({ ...createAnimal({ species, sex: 'f', ageDays: 900, seed: 4, name: id }), id }, game.world, game.scene);
  game.entities.set(id, e);
  return e;
};

const finite = (root) => root.traverse((o) => {
  if (o.isMesh) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) throw new Error('position invalide');
});

const still = { move: { x: 0, y: 0 }, look: { dx: 0, dy: 0 }, zoom: 0 };
const pads = { 'sans rien toucher': { x: 0, y: 0 }, 'à fond et penchée': { x: 1, y: 1 }, 'tout doucement': { x: -1, y: -1 } };

describe('🛣️ la route', () => {
  it('chaque rencontre a sa scène', () => {
    expect(Object.keys(EVENTS).sort()).toEqual([...ROAD_EVENTS].sort());
    for (const [kind, Event] of Object.entries(EVENTS)) {
      const scene = new THREE.Scene();
      const event = new Event({ game: fakeGame(), scene });
      finite(scene);
      event.dispose();
      expect(scene.children, kind).toHaveLength(0);
    }
  });

  for (const kind of ROAD_EVENTS) {
    for (const [how, pad] of Object.entries(pads)) {
      it(`${kind}, ${how} : on s'arrête à temps, puis on arrive`, () => {
        const game = fakeGame();
        const car = new TownCar(game, { x: 0, z: 0, heading: 0 });
        car.seatAll([petOf(game, 'dog', 'd'), petOf(game, 'cat', 'c')]);
        const road = new TownRoad(game, car, { from: 'maison', to: 'ville', kind });
        let t = 0;
        while (!road.isArrived && t < 150) {
          road.drive(STEP, still, pad);
          t += STEP;
          if (road.event.isBlocking() && road.event.wall.at > -1) expect(road.event.wall.at, `${kind} à ${t.toFixed(1)} s`).toBeGreaterThan(2.35);
        }
        expect(road.isArrived).toBe(true);
        expect(t).toBeLessThan(ROAD_SECONDS * (pad.y < 0 ? 2.6 : 1.5));
        expect(Math.abs(car.root.position.x + 1.9)).toBeLessThan(1.8); // (jamais hors de la route)
        road.dispose();
        car.dispose();
        expect(game.entities.get('d').root.parent).toBe(game.scene);
      });
    }
  }
});

describe("🚗 l'embarquement", () => {
  const board = (...pets) => {
    const game = fakeGame();
    const list = pets.map((s, i) => petOf(game, s, `${s}${i}`));
    const car = new TownCar(game, { x: 7.5, z: -14.5, heading: Math.PI });
    const scene = new Boarding(game, car, list);
    let t = 0;
    for (; !scene.isDone && t < 30; t += STEP) {
      scene.update(STEP);
      for (const e of list) expect(Number.isFinite(e.position.x + e.position.y + e.position.z)).toBe(true);
    }
    return { game, car, list, t };
  };

  for (const pets of [['dog'], ['dog', 'dog', 'cat'], ['cat', 'cat', 'cat'], []]) {
    it(`${pets.join(', ') || 'personne'} : tout le monde est dedans en moins de 13 s`, () => {
      const { car, list, t } = board(...pets);
      expect(t).toBeLessThan(13);
      expect(car.passengers.size).toBe(list.length);
      const inside = new THREE.Box3(new THREE.Vector3(-0.95, 0.4, -2.4), new THREE.Vector3(0.95, 1.5, 2.4));
      car.root.updateMatrixWorld(true);
      for (const e of list) expect(inside.containsPoint(car.root.worldToLocal(e.root.getWorldPosition(new THREE.Vector3())))).toBe(true);
      car.dispose();
    });
  }

  it('un pas après l\'autre : marcher, sauter, se tourner', () => {
    const who = { position: new THREE.Vector3(), heading: 0, speed: 0 };
    const s = new PetScript(who).walk({ x: 0, z: 2 }, 2).jump(new THREE.Vector3(0, 0.6, 3), { seconds: 0.4, high: 0.3 }).turn(Math.PI / 2);
    let top = 0;
    for (let t = 0; t < 5 && !s.isDone; t += STEP) {
      s.update(STEP);
      top = Math.max(top, who.position.y);
    }
    expect(s.isDone).toBe(true);
    expect(who.position.y).toBeCloseTo(0.6, 3);
    expect(top).toBeGreaterThan(0.65);
    expect(who.heading).toBeCloseTo(Math.PI / 2, 1);
  });
});

describe('🅿️ la voiture dans la cour', () => {
  const yard = (extra = {}) => ({ solid: [{ x: 0, z: -16, hw: 5, hd: 4 }], doors: [], paths: [], heightAt: () => 0, isWater: () => false, ...extra });

  it('se gare près de la maison, jamais sur une construction, une porte ou un chemin', () => {
    const spot = findCarSpot(yard());
    expect(Math.hypot(spot.x, spot.z + 16)).toBeLessThan(12);
    const busy = yard({ solid: [...yard().solid, { x: spot.x, z: spot.z, hw: 1.5, hd: 1.5 }] });
    expect(isFreeSpot(spot, busy)).toBe(false);
    expect(isFreeSpot(findCarSpot(busy), busy)).toBe(true);
    expect(isFreeSpot(spot, yard({ doors: [{ x: spot.x, z: spot.z }] }))).toBe(false);
    expect(isFreeSpot(spot, yard({ paths: [{ x0: spot.x - 5, z0: spot.z, x1: spot.x + 5, z1: spot.z }] }))).toBe(false);
  });

  it('une cour pleine : pas de voiture plutôt qu\'une voiture dans un mur', () => {
    expect(findCarSpot(yard({ solid: [{ x: 0, z: 0, hw: 200, hd: 200 }] }))).toBe(null);
  });
});

describe('🏘️ la rue', () => {
  const street = (season = 'summer') => {
    const plain = new THREE.MeshBasicMaterial();
    const b = new TownBatch(new Proxy({}, { get: () => plain, ownKeys: () => [] }));
    const world = { colliders: [], heightAt: () => 0 };
    const out = buildStreet(b, world, season);
    return { ...out, walls: world.colliders };
  };
  const hits = (walls, p, m) => walls.find((c) => Math.abs(p.x - c.x) < c.hw + m && Math.abs(p.z - c.z) < c.hd + m);
  const market = Object.values(TOWN_DEFS).map((d) => ({ x: d.x, z: d.z, hw: d.w / 2, hd: d.d / 2 }));

  it('les passants ne traversent ni étal, ni arbre, ni façade ; on arrive et on se gare au large', () => {
    const { walls, tack, lamps } = street();
    const all = [...walls, ...market];
    for (const [id, a] of Object.entries(WAYS)) {
      for (const to of a.to) {
        const b = WAYS[to];
        for (let k = 0; k <= 1; k += 0.02) expect(hits(all, { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, 0.75), `${id} vers ${to}`).toBeUndefined();
      }
    }
    for (const s of STOPS) {
      const from = WAYS[s.by];
      for (let k = 0; k <= 1; k += 0.05) expect(hits(all, { x: s.x + (from.x - s.x) * k, z: s.z + (from.z - s.z) * k }, 0.2), `arrêt ${s.x}, ${s.z}`).toBeUndefined();
    }
    // (de l'arrêt au carrefour suivant, sans repasser par le premier ; chacun marche un peu à côté des autres)
    for (const s of STOPS.filter((o) => !o.isApart)) {
      for (const to of WAYS[s.by].to) {
        for (const [ox, oz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
          const b = { x: WAYS[to].x + ox * SPREAD, z: WAYS[to].z + oz * SPREAD };
          for (let k = 0; k <= 1; k += 0.02) expect(hits(all, { x: s.x + (b.x - s.x) * k, z: s.z + (b.z - s.z) * k }, 0.1), `arrêt ${s.x}, ${s.z} vers ${to}`).toBeUndefined();
        }
      }
    }
    expect(hits(all, TOWN_START, 0.8)).toBeUndefined();
    expect(hits(all, TOWN_CAR, 0.9)).toBeUndefined();
    expect(hits(all, { x: tack.x + tack.face * 1.4, z: tack.z }, 0.3)).toBeUndefined(); // (devant la sellerie)
    expect(lamps.length).toBeGreaterThan(6);
    expect(SEATS.every((s) => Number.isFinite(s.x + s.z + s.heading) && s.y > 0.4)).toBe(true);
  });

  it('chaque saison a sa rue', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter']) expect(street(season).walls.length).toBeGreaterThan(20);
  });

  it("la voiture d'un autre est la même, moins l'habitacle qu'on ne voit pas", () => {
    const weigh = (forms) => Object.values(forms).reduce((n, g) => n + g.attributes.position.count, 0);
    const [hers, passing] = [carForms(), carForms(CAR_COLOR, CAR_ACCENT, { isPassing: true })];
    expect(weigh(passing)).toBeLessThan(weigh(hers) * 0.85);
    for (const kind of ['glass', 'plate']) expect(weigh({ only: passing[kind] })).toBe(weigh({ only: hers[kind] }));
    const size = (forms) => { forms.shiny.computeBoundingBox(); return forms.shiny.boundingBox.getSize(new THREE.Vector3()).toArray(); };
    size(passing).forEach((v, i) => expect(v).toBeCloseTo(size(hers)[i], 4));
  });

  it('le sac à dos des chats', () => {
    for (const n of [1, 2, 4]) finite(catBackpack(n));
  });
});

describe('🎥 une vue dégagée', () => {
  const house = { x: 0, z: -10, hw: 5, hd: 6, top: 7 }; // la maison, à gauche de la voiture
  const wall = (x, y, z) => Math.abs(x - house.x) < house.hw && Math.abs(z - house.z) < house.hd && y < house.top;
  const spot = { x: 7.5, z: -12.5, heading: Math.PI };

  it('elle choisit ce qui ne passe pas dans un mur, sinon le premier choix', () => {
    const world = { insideBuilding: wall };
    const eye = { x: 0, y: 2, z: 4 };
    expect(wallsBetween(world, eye, { x: 0, y: 1, z: -12 })).toBeGreaterThan(0);
    expect(wallsBetween(world, eye, { x: 9, y: 1, z: 4 })).toBe(0);
    const view = (x) => ({ eye: { x, y: 2, z: 4 }, targets: [{ x, y: 1, z: -12 }] });
    expect(clearest(world, [0, 9, 12], view)).toBe(9);
    expect(clearest({ insideBuilding: () => true }, [0, 9], view)).toBe(0);
  });

  it('l\'embarquement se regarde du côté sans maison ; en rentrant, elle descend en vue', () => {
    const game = { ...fakeGame(), isHome: true };
    Object.assign(game.world, { insideBuilding: wall, colliders: [{ ...house }] });
    const car = new TownCar(game, spot);
    const board = new Boarding(game, car, []);
    for (const width of [390, 1200]) {
      window.innerWidth = width;
      board.viewCamera();
      expect(game.camera.position.x, `${width} px`).toBeGreaterThan(spot.x);
    }
    window.innerWidth = 390;
    car.dispose();
    const farmCar = new FarmCar(game);
    farmCar.spot = spot;
    const start = farmCar.homeStart();
    expect(Math.abs(start.x - house.x) > house.hw + 0.4 || Math.abs(start.z - house.z) > house.hd + 0.4).toBe(true);
    const { eye, targets } = farmCar.homeView(start, start.look);
    expect(wallsBetween(game.world, eye, targets[0])).toBe(0);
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
    const touch = (beside = 0) => { // (le doigt, vu d'une caméra derrière elle ; beside : à côté de lui, en m)
      const eye = new THREE.Vector3(p.x, 3.4, p.z + 14);
      return folk.onTap(new THREE.Raycaster(eye, new THREE.Vector3(p.x + beside, 1, p.z).sub(eye).normalize()));
    };
    const standAt = (dz) => game.player.position.set(p.x, 0, p.z + dz);
    who.walk([new THREE.Vector3(p.x, 0, p.z - 30)]); // (il lui tourne le dos et s'éloigne)
    run(1);
    standAt(8);
    expect(touch(1.2)).toBe(false);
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
