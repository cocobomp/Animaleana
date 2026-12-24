// 🧺 Le premier dodo dans son panier neuf (src/game/town/firstSleep.js), joué sans image : le bouton, la scène, la suite.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { FirstSleep } from '../src/game/town/firstSleep.js';
import { fakeDocument } from './fixtures/careCtx.js';
import { fakeGame, petOf, STEP } from './fixtures/townStage.js';

const panel = vi.hoisted(() => ({ words: null, done: null, isGone: false }));
vi.mock('../src/ui/townRide.js', () => ({
  showBedtime: (done) => {
    Object.assign(panel, { words: null, done, isGone: false });
    return { asleep: (words) => { panel.words = words; }, remove: () => { panel.isGone = true; } };
  },
}));

const BED = { model: 'donut', lx: 0.6, lz: -1.6, w: 0.9, d: 0.8, top: 0.12, turn: 0.2 };
const HOUSE = { x: -12, z: -17, d: 7, rot: 0 };
const ARRIVAL = { x: 9, z: -8 };

beforeAll(() => {
  fakeDocument();
  vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
});
afterAll(() => vi.unstubAllGlobals());

/** De retour dans la cour avec Perle (son panier est neuf) et Minou. */
function backHome({ dayLight = 1 } = {}) {
  const game = fakeGame();
  const rosie = petOf(game, 'dog', 'rosie');
  const minou = petOf(game, 'cat', 'minou');
  for (const e of [rosie, minou]) e.data.following = true;
  const group = new THREE.Group();
  group.position.set(HOUSE.x, 0, HOUSE.z);
  group.updateMatrixWorld(true);
  game.world.interiors = { pethouse: { ...HOUSE, model: { group, floorY: 0.1 } } };
  game.player.spawn = (x, z) => game.player.position.set(x, 0, z);
  game.player.position.set(ARRIVAL.x, 0, ARRIVAL.z);
  const petRoom = { refresh() {}, bedFor: (id) => (id === 'rosie' ? BED : null), spots: new Map([['rosie', { turn: 0.4 }]]) };
  Object.assign(game, {
    dayLight, rig: { mode: 'first', reset() {} }, save: vi.fn(), ui: { flushModals: vi.fn() },
    interiors: { inside: null, petRoom, toWorld: (b, lx, lz) => ({ x: b.x + lx, z: b.z + lz }) },
    townTrip: { showScene: (phase, open) => open(), end: vi.fn() },
  });
  return { game, rosie, minou, home: new FirstSleep(game) };
}

/** Joue la scène jusqu'à ce qu'elle dorme (s). */
function untilAsleep(home) {
  let t = 0;
  for (; !panel.words && t < 40; t += STEP) home.update(STEP);
  return t;
}

describe('🧺 le premier dodo à la maison', () => {
  it('le bouton est là en descendant de voiture, puis devant la maison des animaux ; pas ailleurs', () => {
    const { home, rosie } = backHome();
    expect(home.focusNear(ARRIVAL)).toBeNull();
    expect(home.offer(rosie.data)).toBe(true);
    expect(home.focusNear(ARRIVAL).label()).toContain('rosie');
    expect(home.focusNear({ x: HOUSE.x, z: HOUSE.z + HOUSE.d / 2 + 1 })).not.toBeNull();
    expect(home.focusNear({ x: 40, z: 40 })).toBeNull();
  });

  it("elle s'endort dans SON panier en moins de 12 s, son ami regarde", () => {
    const { game, rosie, minou, home } = backHome();
    home.offer(rosie.data);
    home.start();
    expect(home.active).toBe(true);
    expect(minou.posing).toBe('sit');
    expect(untilAsleep(home)).toBeLessThan(12);
    expect(panel.words).toContain('rosie');
    const bed = { x: HOUSE.x + BED.lx, z: HOUSE.z + BED.lz };
    expect(Math.hypot(rosie.position.x - bed.x, rosie.position.z - bed.z)).toBeLessThan(0.35);
    panel.done();
    expect(home.active).toBe(false);
    expect(panel.isGone).toBe(true);
    expect(rosie.data).toMatchObject({ housed: true, following: false });
    expect(minou.scripted).toBe(false);
    expect(game.rig.mode).toBe('first');
    expect(game.ui.flushModals).toHaveBeenCalled();
    expect(home.focusNear(ARRIVAL)).toBeNull(); // (vu une fois, le bouton ne revient pas)
  });

  it('le jour, elle repart avec toi quand tu sors ; la nuit, elle reste dormir', () => {
    for (const [dayLight, isAwake] of [[1, true], [0.1, false]]) {
      const { game, rosie, home } = backHome({ dayLight });
      home.offer(rosie.data);
      home.start();
      untilAsleep(home);
      panel.done();
      game.interiors.inside = 'pethouse';
      home.update(STEP);
      expect(rosie.data.housed).toBe(true);
      game.interiors.inside = null;
      home.update(STEP);
      expect(rosie.data).toMatchObject({ housed: !isAwake, following: isAwake });
    }
  });

  it('on peut passer la scène ; sans maison des animaux, pas de bouton', () => {
    const { rosie, home } = backHome();
    home.offer(rosie.data);
    home.start();
    panel.done();
    expect(rosie.data.housed).toBe(true);
    const bare = backHome();
    delete bare.game.world.interiors.pethouse;
    expect(bare.home.offer(bare.rosie.data)).toBe(false);
  });
});
