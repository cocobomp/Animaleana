// 🚗 La voiture, la route et la petite ville, construites pour de vrai mais sans image : formes saines, personne n'est
// jamais touché sur la route, chacun monte dans la voiture, la voiture trouve sa place dans la cour.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CAR_ACCENT, CAR_COLOR, carForms } from '../src/game/town/bakedCar.js';
import { ROAD_HALF } from '../src/game/road/roadGround.js';
import { Boarding } from '../src/game/town/Boarding.js';
import { catBackpack } from '../src/game/town/catBackpack.js';
import { findCarSpot, isFreeSpot } from '../src/game/town/carSpot.js';
import { clearest, wallsBetween } from '../src/game/town/clearView.js';
import { FarmCar } from '../src/game/town/FarmCar.js';
import { PetScript } from '../src/game/town/petScript.js';
import { CowCrossing } from '../src/game/town/roadCows.js';
import { DuckCrossing } from '../src/game/town/roadDucks.js';
import { SlowTractor } from '../src/game/town/roadTractor.js';
import { LevelCrossing } from '../src/game/town/roadTrain.js';
import { TownBatch } from '../src/game/town/townBatch.js';
import { SPREAD } from '../src/game/town/TownFolk.js';
import { TownCar } from '../src/game/town/TownCar.js';
import { TOWN_CAR, TOWN_DEFS, TOWN_START } from '../src/game/town/townPlaces.js';
import { TownRoad } from '../src/game/town/TownRoad.js';
import { buildStreet } from '../src/game/town/townStreet.js';
import { SEATS, STOPS, WAYS } from '../src/game/town/townWays.js';
import { ROAD_EVENTS, ROAD_SECONDS } from '../src/sim/town.js';
import { fakeDocument } from './fixtures/careCtx.js';
import { fakeGame, petOf, STEP } from './fixtures/townStage.js';

const EVENTS = { cows: CowCrossing, ducks: DuckCrossing, tractor: SlowTractor, train: LevelCrossing };

beforeAll(() => {
  fakeDocument();
  vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
});
afterAll(() => vi.unstubAllGlobals());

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

  it('le troupeau et le vacher traversent sur l\'enrobé, jamais dedans', () => {
    const event = new CowCrossing({ game: fakeGame(), scene: new THREE.Scene() });
    const onRoad = (e) => Math.abs(e.position.x) < ROAD_HALF;
    const SOLE = 0.02; // (m) : le vacher monte sur la route en douceur
    let crossed = 0;
    for (let t = 0; t < 14; t += STEP) {
      event.update(STEP, 10, 0);
      for (const e of [...event.cows, event.herder].filter(onRoad)) {
        crossed++;
        expect(Math.abs(e.position.y)).toBeLessThan(SOLE);
      }
    }
    expect(crossed).toBeGreaterThan(0);
    event.dispose();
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
  const IN_TRUNK = -1.65; // (m, le long de la voiture) : plus loin que là où il atterrit
  const board = (...pets) => {
    const game = fakeGame();
    const list = pets.map((s, i) => petOf(game, s, `${s}${i}`));
    const car = new TownCar(game, { x: 7.5, z: -14.5, heading: Math.PI });
    const scene = new Boarding(game, car, list);
    let t = 0;
    let ghosts = 0; // (images où un animal marche dans le coffre et garde son ombre au sol)
    for (; !scene.isDone && t < 30; t += STEP) {
      scene.update(STEP);
      for (const e of list) {
        expect(Number.isFinite(e.position.x + e.position.y + e.position.z)).toBe(true);
        const { z } = car.root.worldToLocal(e.root.getWorldPosition(new THREE.Vector3()));
        if (z > IN_TRUNK && !e.isAboard) ghosts++;
      }
    }
    return { game, car, list, t, ghosts };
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

  it('dans le coffre, son ombre ne reste pas par terre derrière la voiture', () => {
    const { car, ghosts } = board('dog', 'cat');
    expect(ghosts).toBe(0);
    car.dispose();
  });

  it('toute seule : le coffre reste fermé, elle va droit au volant', () => {
    const spy = vi.spyOn(TownCar.prototype, 'setOpen');
    const { car, t } = board();
    expect(spy).not.toHaveBeenCalled();
    expect(t).toBeLessThan(5);
    spy.mockRestore();
    car.dispose();
  });

  it('un grand chien se couche : sa tête reste sous le toit, au coffre comme à la fenêtre', () => {
    const ROOF = 1.45; // (m) : le bord du toit
    const crownOf = (car, e) => car.neckOf(e).y + e.scale * 0.165; // (le haut du crâne, mesuré sur les vrais modèles)
    for (const [breed, poses] of [['saint_bernard', ['down', 'sit']], ['chihuahua', ['sit', 'sit']]]) {
      const game = fakeGame();
      const dog = petOf(game, 'dog', 'd', { breed });
      const car = new TownCar(game, { x: 7.5, z: -14.5, heading: Math.PI });
      const scene = new Boarding(game, car, [dog]);
      for (let t = 0; !scene.isDone && t < 30; t += STEP) scene.update(STEP);
      const inTrunk = dog.posing;
      car.settle(dog);
      expect(crownOf(car, dog), breed).toBeLessThan(ROOF);
      car.release();
      car.seatAll([dog]);
      expect([inTrunk, dog.posing], breed).toEqual(poses);
      expect(crownOf(car, dog), breed).toBeLessThan(ROOF);
      car.dispose();
    }
  });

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
  const yard = (extra = {}) => ({ solid: [{ x: 0, z: -16, hw: 5, hd: 4 }], doors: [], paths: [], heightAt: () => 0, isWater: () => false, isHidden: () => false, ...extra });

  it('se gare près de la maison, jamais sur une construction, une porte ou un chemin', () => {
    const spot = findCarSpot(yard());
    expect(Math.hypot(spot.x, spot.z + 16)).toBeLessThan(14);
    const busy = yard({ solid: [...yard().solid, { x: spot.x, z: spot.z, hw: 1.5, hd: 1.5 }] });
    expect(isFreeSpot(spot, busy)).toBe(false);
    expect(isFreeSpot(findCarSpot(busy), busy)).toBe(true);
    expect(isFreeSpot(spot, yard({ doors: [{ x: spot.x, z: spot.z }] }))).toBe(false);
    expect(isFreeSpot(spot, yard({ paths: [{ x0: spot.x - 5, z0: spot.z, x1: spot.x + 5, z1: spot.z }] }))).toBe(false);
  });

  it('se gare où on la voit de la cour, même un peu plus loin ; derrière un mur seulement s\'il n\'y a rien d\'autre', () => {
    const isBehind = (x) => x > 8;
    const spot = findCarSpot(yard({ isHidden: isBehind }));
    expect(isBehind(findCarSpot(yard()).x)).toBe(true);
    expect(isBehind(spot.x)).toBe(false);
    expect(findCarSpot(yard({ isHidden: () => true }))).not.toBe(null);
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

  it('à l\'embarquement, aucun mur ne cache la voiture, elle, ni ceux qui attendent ; en rentrant, elle descend en vue', () => {
    const game = { ...fakeGame(), isHome: true };
    Object.assign(game.world, { insideBuilding: wall, colliders: [{ ...house }] });
    const car = new TownCar(game, spot);
    const board = new Boarding(game, car, []);
    const waiting = ['cat', 'dog'].flatMap((species) => [0, 1, 2, 3].map((i) => board.waitSpot(species, i)));
    const scene = [game.player.position, board.at(0, -2), ...waiting.map(({ x, z }) => board.at(x, z))];
    for (const width of [390, 1200]) {
      window.innerWidth = width;
      board.viewCamera();
      for (const p of scene) expect(wallsBetween(game.world, game.camera.position, p), `${width} px`).toBe(0);
    }
    expect(game.camera.position.x, 'en largeur, de côté : pas côté maison').toBeGreaterThan(spot.x);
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
