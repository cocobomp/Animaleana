// 📷 Son vrai animal arrive (src/game/petWelcome.js) : à côté du joueur, jamais dans un mur, et la caméra le montre sans rien
// traverser.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { PetWelcome, petShot, placeBeside } from '../src/game/petWelcome.js';

const PLAYER = { x: 0, z: 0 };
const DOG = { length: 1, height: 0.6 };
const HORSE = { length: 2.4, height: 1.7 };
const worldWith = (colliders = [], isWater = () => false) => ({ colliders, isWater, heightAt: () => 0 });
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cameraBehind = (yaw = 0) => {
  const camera = new THREE.PerspectiveCamera(55, 390 / 844, 0.1, 100);
  camera.position.set(-Math.sin(yaw) * 5, 2.4, -Math.cos(yaw) * 5);
  return camera;
};

describe('sa place', () => {
  it('devant le joueur, un peu de côté, tourné vers lui ; un cheval un peu plus loin', () => {
    const dog = placeBeside({ world: worldWith(), player: PLAYER, yaw: 0, length: DOG.length });
    expect(dog.z).toBeGreaterThan(0.8);
    expect(Math.abs(dog.x)).toBeGreaterThan(0.5);
    expect(Math.sin(dog.heading) * far(dog, PLAYER)).toBeCloseTo(-dog.x);
    expect(Math.cos(dog.heading) * far(dog, PLAYER)).toBeCloseTo(-dog.z);
    expect(far(placeBeside({ world: worldWith(), player: PLAYER, yaw: 0, length: HORSE.length }), PLAYER)).toBeGreaterThan(far(dog, PLAYER) + 0.5);
  });

  it("là où la caméra regarde, d'où qu'elle regarde", () => {
    for (const yaw of [0, 1.2, 2.9, -2]) {
      const spot = placeBeside({ world: worldWith(), player: PLAYER, yaw, length: 1 });
      expect(spot.x * Math.sin(yaw) + spot.z * Math.cos(yaw), String(yaw)).toBeGreaterThan(0.8);
    }
  });

  it("jamais dans un mur, ni derrière, ni dans l'eau, ni sur un autre animal", () => {
    const wall = { x: 0, z: 1.4, hw: 6, hd: 0.2 };
    const behindWall = placeBeside({ world: worldWith([wall]), player: PLAYER, yaw: 0, length: 1 });
    expect(behindWall.z).toBeLessThan(1);
    const pond = placeBeside({ world: worldWith([], (x) => x > 0), player: PLAYER, yaw: 0, length: 1 });
    expect(pond.x).toBeLessThanOrEqual(0);
    const cat = { position: { ...placeBeside({ world: worldWith(), player: PLAYER, yaw: 0, length: 1 }) }, radius: 0.3 };
    expect(far(placeBeside({ world: worldWith(), player: PLAYER, yaw: 0, length: 1, others: [cat] }), cat.position)).toBeGreaterThan(0.7);
  });

  it('enfermé de partout : aucune place, il reste où il est', () => {
    expect(placeBeside({ world: worldWith([{ x: 0, z: 0, hw: 9, hd: 9 }]), player: PLAYER, yaw: 0, length: 1 })).toBe(null);
  });
});

describe('le plan', () => {
  const spotOf = (length) => placeBeside({ world: worldWith(), player: PLAYER, yaw: 0, length });
  const lensOf = ({ at, heading, yaw, pitch, dist }) => ({ x: at.x + Math.sin(heading + yaw) * Math.cos(pitch) * dist, z: at.z + Math.cos(heading + yaw) * Math.cos(pitch) * dist });

  it('lui tout entier : plus loin pour un cheval, et sur un écran étroit', () => {
    const camera = cameraBehind();
    const shot = (size) => petShot({ world: worldWith(), player: PLAYER, spot: spotOf(size.length), size, camera });
    const half = Math.tan((camera.fov * Math.PI) / 360);
    expect(shot(HORSE).dist * half * camera.aspect * 2).toBeGreaterThan(HORSE.length);
    expect(shot(HORSE).dist).toBeGreaterThan(shot(DOG).dist);
    expect(shot(DOG).at.y).toBeCloseTo(DOG.height / 2);
  });

  it("le joueur n'est jamais entre lui et la caméra", () => {
    for (const size of [DOG, HORSE, { length: 0.3, height: 0.2 }]) {
      const spot = spotOf(size.length);
      const lens = lensOf(petShot({ world: worldWith(), player: PLAYER, spot, size, camera: cameraBehind() }));
      const along = Math.max(0, Math.min(1, ((PLAYER.x - spot.x) * (lens.x - spot.x) + (PLAYER.z - spot.z) * (lens.z - spot.z)) / far(lens, spot) ** 2));
      expect(far(PLAYER, { x: spot.x + (lens.x - spot.x) * along, z: spot.z + (lens.z - spot.z) * along }), JSON.stringify(size)).toBeGreaterThan(0.6);
    }
  });

  it('un mur à la place de la caméra : elle passe de l\'autre côté ; des murs partout : pas de plan', () => {
    const spot = spotOf(1);
    const o = { player: PLAYER, spot, size: DOG, camera: cameraBehind() };
    const free = petShot({ world: worldWith(), ...o });
    const lens = lensOf(free);
    const moved = petShot({ world: worldWith([{ ...lens, hw: 0.4, hd: 0.4 }]), ...o });
    expect(far(lensOf(moved), lens)).toBeGreaterThan(0.5);
    const box = [{ x: spot.x, z: spot.z + 1.2, hw: 9, hd: 0.1 }, { x: spot.x, z: spot.z - 1.2, hw: 9, hd: 0.1 }, { x: spot.x + 1.2, z: spot.z, hw: 0.1, hd: 9 }, { x: spot.x - 1.2, z: spot.z, hw: 0.1, hd: 9 }];
    expect(petShot({ world: worldWith(box), ...o })).toBe(null);
  });
});

describe('son arrivée', () => {
  const STILL = { x: 0, y: 0 };
  let game;
  let entity;

  beforeEach(() => {
    const root = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 1));
    entity = { data: { id: 'nova' }, model: { root }, position: new THREE.Vector3(13, 0, -18), heading: 0, snap: vi.fn(), speak: vi.fn(), emit: vi.fn(), waitingReal: false };
    game = {
      entities: new Map([['nova', entity]]), world: worldWith(), camera: cameraBehind(),
      player: { position: { x: 0, z: 0 }, heading: 0, mount: null }, rig: { mode: 'third', yaw: 0, focus: null },
      activities: { active: false }, ui: { isBlocking: () => false },
    };
  });
  const arrive = () => {
    const welcome = new PetWelcome(game);
    welcome.start({ id: 'nova' });
    return welcome;
  };

  it('il est près du joueur, ils se regardent, la caméra le montre puis revient', () => {
    const welcome = arrive();
    welcome.update(0.016, STILL);
    expect(far(entity.position, game.player.position)).toBeLessThan(2.5);
    expect(Math.cos(game.player.heading - entity.heading)).toBeCloseTo(-1);
    expect(game.rig.focus.shot.at.x).toBeCloseTo(entity.position.x);
    for (let t = 0; t < 4; t += 0.1) {
      game.rig.focus = null;
      welcome.update(0.1, STILL);
    }
    expect(game.rig.focus).toBe(null);
  });

  it("il attend que l'écran soit libre, et que son modèle soit là", () => {
    game.ui.isBlocking = () => true;
    const welcome = arrive();
    welcome.update(0.1, STILL);
    expect(entity.position.x).toBe(13);
    game.ui.isBlocking = () => false;
    entity.isComing = true;
    welcome.update(0.1, STILL);
    expect(entity.position.x).toBe(13);
    entity.isComing = false;
    welcome.update(0.1, STILL);
    expect(entity.position.x).not.toBe(13);
  });

  it('le pouce part : la caméra le suit tout de suite', () => {
    const welcome = arrive();
    welcome.update(0.1, STILL);
    game.rig.focus = null;
    welcome.update(0.1, { x: 0, y: -1 });
    expect(game.rig.focus).toBe(null);
    welcome.update(0.1, STILL);
    expect(game.rig.focus).toBe(null);
  });

  it('à cheval, en activité ou en vue « par ses yeux » : il vient, la caméra ne bouge pas', () => {
    const cases = [() => { game.player.mount = {}; }, () => { game.player.mount = null; game.activities.active = true; }, () => { game.activities.active = false; game.rig.mode = 'first'; }];
    for (const set of cases) {
      set();
      entity.position.x = 13;
      arrive().update(0.1, STILL);
      expect(entity.position.x).not.toBe(13);
      expect(game.rig.focus).toBe(null);
    }
  });

  it("parti en voyage ou vendu entre-temps : rien ne casse", () => {
    const welcome = arrive();
    game.entities.clear();
    expect(() => welcome.update(0.1, STILL)).not.toThrow();
    expect(welcome.entity).toBe(null);
  });
});
