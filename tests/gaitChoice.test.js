// 🐴 L'allure choisie au bouton est tenue (src/sim/gaitChoice.js, Player.update) : un seul bouton allumé, et le joystick ne
// fait que la moduler.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { litGait, wantedGait } from '../src/sim/gaitChoice.js';

const DT = 1 / 60;
let Player;
let Input;

beforeAll(async () => {
  const noop = () => {};
  globalThis.localStorage ??= { getItem: () => null, setItem: noop, removeItem: noop, key: () => null, length: 0 };
  globalThis.window ??= { addEventListener: noop, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844, matchMedia: () => ({ matches: false }) };
  globalThis.document ??= {
    addEventListener: noop, documentElement: { lang: 'fr' }, body: { classList: { add: noop, remove: noop } }, getElementById: () => null,
    createElement: () => ({ width: 1, height: 1, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop: noop }), set: () => true }), style: {} }),
  };
  ({ Player } = await import('../src/game/Player.js'));
  ({ Input } = await import('../src/game/Input.js'));
}, 120000);

/** En selle, sur un grand pré vide, comme juste après Player.ride. */
function rider() {
  const player = Object.create(Player.prototype);
  const data = { skills: { speed: 40, obedience: 90 }, needs: { energy: 90, hunger: 90, thirst: 90, grooming: 90 }, gear: { saddle: { item: 'saddle' } }, personality: 'calm' };
  const world = { resolveCollisions() {}, isWater: () => false, heightAt: () => 0, standHeight: () => 0 };
  Object.assign(player, {
    world, mount: { data, scale: 1, position: new THREE.Vector3() }, heading: 0, speed: 0, gait: 'walk', gaitNow: 'walk',
    root: new THREE.Group(), animateWalk() {}, rideStep() {},
  });
  return player;
}

/** Quelques secondes de joystick (y : 0 à 1), avec ou sans Maj. */
function push(player, { y = 1, isRunHeld = false, seconds = 4 } = {}) {
  const ctrl = { move: { x: 0, y }, run: isRunHeld || y > 0.95, isRunHeld };
  for (let t = 0; t < seconds; t += DT) player.update(DT, ctrl, 0, false);
  return { lit: litGait(player.gait, player.gaitNow), speed: player.speed };
}

describe('la règle', () => {
  it('sans choix, courir passe au grand galop ; avec un choix, seulement Maj ou 🏃', () => {
    expect(wantedGait({ gait: 'walk', run: true })).toBe('gallop');
    expect(wantedGait({ gait: 'walk', isChosen: true, run: true })).toBe('walk');
    expect(wantedGait({ gait: 'walk', isChosen: true, run: true, isRunHeld: true })).toBe('gallop');
    expect(wantedGait({ gait: 'halt', run: true, isRunHeld: true })).toBe('halt');
  });

  it('un seul bouton allumé : « Galop » pour le grand galop, sinon celui de l’allure', () => {
    expect(litGait('walk', 'gallop')).toBe('canter');
    expect(litGait('walk', 'walk')).toBe('walk');
    expect(litGait('trot', 'trot')).toBe('trot');
  });
});

describe('en selle', () => {
  it.each([['walk', 1.6], ['trot', 3], ['canter', 5.6]])('« %s » choisi, joystick à fond : il y reste', (gait, top) => {
    const player = rider();
    player.setGait(gait, { isChosen: true });
    const { lit, speed } = push(player);
    expect(player.gaitNow).toBe(gait);
    expect(lit).toBe(gait);
    expect(speed).toBeGreaterThan(top * 0.85);
    expect(speed).toBeLessThan(top * 1.02);
  });

  it('le joystick à moitié le fait aller plus doucement, à la même allure', () => {
    const player = rider();
    player.setGait('trot', { isChosen: true });
    expect(push(player, { y: 0.5 }).speed).toBeCloseTo(1.5, 1);
    expect(player.gaitNow).toBe('trot');
  });

  it('Maj ou 🏃 : au grand galop tant qu’on appuie, puis il reprend l’allure choisie', () => {
    const player = rider();
    player.setGait('walk', { isChosen: true });
    const fast = push(player, { isRunHeld: true });
    expect(fast.lit).toBe('canter');
    expect(fast.speed).toBeGreaterThan(7);
    expect(push(player).lit).toBe('walk');
  });

  it('rien choisi : le joystick au bord galope, comme avant, et seul « Galop » s’allume', () => {
    const player = rider();
    const fast = push(player);
    expect(player.gaitNow).toBe('gallop');
    expect(fast.lit).toBe('canter');
    expect(push(player, { y: 0.6 }).lit).toBe('walk');
  });

  it('l’allure posée par le jeu (un départ de cross) n’est pas un choix', () => {
    const player = rider();
    player.setGait('canter');
    push(player);
    expect(player.gaitNow).toBe('gallop');
  });

  it('« Arrêt » touché en avançant : il s’arrête ; il repart au pas quand on pousse de nouveau', () => {
    const player = rider();
    player.setGait('trot', { isChosen: true });
    push(player);
    player.setGait('halt', { isChosen: true });
    expect(push(player)).toEqual({ lit: 'halt', speed: 0 });
    push(player, { y: 0, seconds: 0.1 });
    expect(push(player, { y: 0.8 }).lit).toBe('walk');
    expect(player.speed).toBeGreaterThan(1);
  });

  it('« Arrêt » touché pendant « aller vers » : il s’arrête en route', () => {
    const player = rider();
    player.goTo(new THREE.Vector3(0, 0, 90), 1, () => {});
    push(player, { y: 0, seconds: 1.5 });
    expect(player.speed).toBeGreaterThan(5);
    player.setGait('halt', { isChosen: true });
    expect(push(player, { y: 0 })).toEqual({ lit: 'halt', speed: 0 });
    expect(player.position.z).toBeLessThan(55); // (sans s'arrêter, il serait déjà plus loin)
  });

  it('« aller vers » : au pas s’il est au pas', () => {
    const player = rider();
    player.setGait('walk', { isChosen: true });
    player.goTo(new THREE.Vector3(0, 0, 30), 1, () => {});
    push(player, { y: 0, seconds: 3 });
    expect(player.position.z).toBeGreaterThan(2);
    expect(player.speed).toBeLessThan(1.7);
  });
});

describe('les commandes', () => {
  it('Maj et 🏃 se distinguent du joystick poussé au bord', () => {
    const input = Object.create(Input.prototype);
    Object.assign(input, { enabled: true, keys: new Set(), joy: { x: 0, y: 1 }, move: { x: 0, y: 0 }, look: { dx: 0, dy: 0 }, btnLook: 0, btnRun: false, zoom: 0 });
    expect(input.poll()).toMatchObject({ run: true, isRunHeld: false });
    input.keys.add('ShiftLeft');
    expect(input.poll()).toMatchObject({ run: true, isRunHeld: true });
    input.keys.clear();
    input.btnRun = true;
    expect(input.poll()).toMatchObject({ run: true, isRunHeld: true });
    input.enabled = false;
    expect(input.poll()).toMatchObject({ run: false, isRunHeld: false });
  });
});
