// 🧱 Personne ne traverse un mur, même sur un téléphone lent (src/sim/bodyMove.js, World.resolveCollisions). Un mur fait
// 24 cm : à dix images par seconde, un cheval au galop passait d'un bond de l'autre côté.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { crossesRect } from '../src/sim/crossRect.js';
import { moveBody } from '../src/sim/bodyMove.js';

const SLOW = 0.1; // (s) dix images par seconde
const SMOOTH = 1 / 60;
const WALL = { x: 0, z: 0, hw: 6, hd: 0.12 };

let World;
let Player;
let walkStep;
let leadStep;
let callHere;

beforeAll(async () => {
  const noop = () => {};
  const ctx2d = new Proxy({}, {
    get: (o, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : String(k).startsWith('create') ? () => ({ addColorStop: noop }) : noop),
    set: () => true,
  });
  globalThis.localStorage ??= { getItem: () => null, setItem: noop, removeItem: noop, key: () => null, length: 0 };
  globalThis.window ??= { addEventListener: noop, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844, matchMedia: () => ({ matches: false }) };
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener: noop });
  globalThis.document ??= {
    addEventListener: noop, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add: noop, remove: noop } }, getElementById: () => null,
    createElement: () => ({ width: 1, height: 1, getContext: () => ctx2d, style: {} }),
  };
  ({ World } = await import('../src/game/World.js'));
  ({ Player } = await import('../src/game/Player.js'));
  ({ walkStep } = await import('../src/game/arriveWalk.js'));
  ({ leadStep } = await import('../src/game/leadStep.js'));
  ({ Game: { prototype: { callHere } } } = await import('../src/game/Game.js'));
}, 120000);

const worldWith = (...colliders) => ({
  colliders, resolveCollisions: World.prototype.resolveCollisions, isWater: () => false, heightAt: () => 0, standHeight: () => 0,
});

/** La joueuse en (x, z), qui va vers heading ; à cheval si isRiding. */
function playerAt(world, { x, z, heading, isRiding }) {
  const player = Object.create(Player.prototype);
  const data = { skills: { speed: 40 }, needs: { energy: 80 }, gear: { saddle: { item: 'saddle' } } };
  const mount = isRiding ? { data, scale: 1, position: new THREE.Vector3() } : null;
  Object.assign(player, { world, mount, heading, root: new THREE.Group(), speed: isRiding ? 11 : 6, gaitEnabled: false, animateWalk() {} });
  player.root.position.set(x, 0, z);
  return player;
}

const FULL = { move: { x: 0, y: 1 }, run: true };

describe('un mur ne se traverse pas', () => {
  it.each([['à cheval', SLOW], ['à pied', SLOW], ['à cheval', SMOOTH], ['à pied', SMOOTH]])('%s, une image toutes les %s s', (how, dt) => {
    const isRiding = how === 'à cheval';
    for (let start = 2; start < 4; start += 0.07) {
      const player = playerAt(worldWith(WALL), { x: 0, z: -start, heading: 0, isRiding });
      for (let i = 0; i < 2 / dt; i++) player.update(dt, FULL, 0, false);
      expect(player.position.z).toBeCloseTo(-(WALL.hd + (isRiding ? 0.9 : 0.35)), 3);
    }
  });

  it('en biais, on glisse le long du mur au lieu de s’arrêter', () => {
    const player = playerAt(worldWith(WALL), { x: -4, z: -2, heading: 0.9, isRiding: true });
    for (let i = 0; i < 8; i++) player.update(SLOW, FULL, 0.9, false);
    expect(player.position.x).toBeGreaterThan(0);
    expect(player.position.z).toBeLessThan(-0.9);
  });

  it('un abreuvoir tout contre la clôture ne pousse personne à travers', () => {
    const trough = { x: 0, z: -0.9, hw: 1, hd: 0.5 };
    const fence = { ...WALL, hw: 60, fence: true };
    for (let from = -3; from <= 3; from += 0.13) {
      const pos = { x: from, z: -2.2 };
      for (let i = 0; i < 60; i++) {
        const start = { ...pos };
        pos.x += Math.sin(i / 9) * 0.6;
        pos.z += 0.6;
        moveBody(pos, 0.69, { colliders: [trough, fence], from: start });
        expect(pos.z).toBeLessThan(0);
      }
    }
  });

  it('un visiteur qui arrive en courant, un animal qu’on appelle : devant le mur, pas derrière', () => {
    const who = { position: { x: 0, z: -1 }, heading: 0, speed: 8 };
    walkStep(who, { x: 0, z: 5 }, { dt: SLOW, world: worldWith(WALL), run: 8 });
    expect(who.position.z).toBeLessThan(0);
    const e = { position: new THREE.Vector3(), radius: 1.15, snap() {} };
    callHere.call({ entities: new Map([['a', e]]), player: { position: new THREE.Vector3(0, 0, -0.6), heading: 0 }, world: worldWith(WALL) }, { id: 'a' });
    expect(e.position.z).toBeLessThan(0);
  });
});

describe('un cheval mené en main', () => {
  const FENCE = { x: 0, z: 0, hw: 0.12, hd: 60, fence: true };
  const horseAt = (x, z) => ({
    world: worldWith(FENCE), position: new THREE.Vector3(x, 0, z), target: new THREE.Vector3(), heading: 0, radius: 1.15, scale: 1,
    data: {}, sp: { runSpeed: 7 }, leadSlot: { side: 1, mounted: false, rank: 0 }, leadSize: { halfWidth: 0.36, halfLength: 0.75 },
  });
  const led = (e, player) => leadStep(e, { game: { player: { heading: 0, speed: 1.9, ...player } } }, SMOOTH);

  it('on longe une clôture, elle est à sa droite : la longe ne le tire pas de l’autre côté', () => {
    const e = horseAt(1.6, -2);
    for (let z = 0; z < 12; z += 1.9 * SMOOTH) {
      led(e, { position: { x: 0.6, z } });
      expect(e.position.x).toBeGreaterThan(FENCE.hw);
    }
    expect(e.position.z).toBeGreaterThan(8); // (et il suit)
  });

  it('une clôture entre eux : il attend de son côté, et la rejoint si elle s’en va loin', () => {
    const e = horseAt(2, 0);
    led(e, { position: { x: -2, z: 3 } });
    expect(e.position.x).toBeGreaterThan(FENCE.hw);
    led(e, { position: { x: -2, z: 14 } });
    expect(e.position.x).toBeLessThan(-FENCE.hw);
    expect(Math.hypot(e.position.x + 2, e.position.z - 14)).toBeLessThan(2);
  });
});

describe('ce qui ne change pas', () => {
  it('sans rien autour, on va où l’on veut', () => {
    const pos = { x: 3, z: 4 };
    moveBody(pos, 0.4, { colliders: [WALL], from: { x: 3, z: 3 } });
    expect(pos).toEqual({ x: 3, z: 4 });
  });

  it('les petits passent sous les barrières, un cheval monté saute les obstacles', () => {
    const cross = (what, who) => {
      const pos = { x: 0, z: 1 };
      moveBody(pos, 0.3, { colliders: [{ ...WALL, ...what }], from: { x: 0, z: -1 }, ...who });
      return pos.z > 0;
    };
    expect(cross({ fence: true }, { small: true })).toBe(true);
    expect(cross({ fence: true }, {})).toBe(false);
    expect(cross({ jump: true }, { mounted: true })).toBe(true);
    expect(cross({ jump: true }, {})).toBe(false);
    expect(cross({}, { small: true, mounted: true })).toBe(false);
  });

  it('posé dans un obstacle, on en sort par le plus court ; on passe toujours une porte', () => {
    const inside = { x: 2.8, z: 0 };
    moveBody(inside, 0.4, { colliders: [{ x: 0, z: 0, hw: 3, hd: 3 }] });
    expect(inside.x).toBeCloseTo(3.4);
    const door = [{ x: -3.8, z: 0, hw: 3, hd: 0.12 }, { x: 3.8, z: 0, hw: 3, hd: 0.12 }];
    const pos = { x: 0, z: -2 };
    for (let i = 0; i < 20; i++) moveBody(pos, 0.35, { colliders: door, from: { x: pos.x, z: pos.z - 0.2 } });
    for (let i = 0; i < 20; i++) {
      const from = { ...pos };
      pos.z += 0.2;
      moveBody(pos, 0.35, { colliders: door, from });
    }
    expect(pos.z).toBeGreaterThan(1.5);
  });

  it('un trajet coupe un rectangle, ou passe à côté', () => {
    const rect = { x: 0, z: 0, hw: 1, hd: 1 };
    expect(crossesRect({ x: -3, z: 0 }, { x: 3, z: 0 }, rect)).toBe(true);
    expect(crossesRect({ x: -3, z: 1.5 }, { x: 3, z: 1.5 }, rect)).toBe(false);
    expect(crossesRect({ x: -3, z: 1.5 }, { x: 3, z: 1.5 }, rect, 0.6)).toBe(true);
    expect(crossesRect({ x: 0, z: 2.5 }, { x: 2.5, z: 0 }, rect)).toBe(false); // (en biais, devant le coin)
    expect(crossesRect({ x: -3, z: 0 }, { x: -2, z: 0 }, rect)).toBe(false);
  });
});
