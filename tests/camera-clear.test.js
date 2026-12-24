// 🎥 Le personnage et l'horizon restent en vue (CameraRig, src/game/Player.js).
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

const PHONE = 390 / 844;

let CameraRig;
let WALK_PITCH;
beforeAll(async () => {
  const mem = new Map();
  globalThis.localStorage = globalThis.localStorage ?? {
    getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: () => null, length: 0,
  };
  globalThis.window = globalThis.window ?? { addEventListener() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844 };
  globalThis.document = globalThis.document ?? {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } }, getElementById: () => null, createElement: () => ({ getContext: () => null, style: {} }),
  };
  globalThis.matchMedia = globalThis.matchMedia ?? (() => ({ matches: true }));
  ({ CameraRig, WALK_PITCH } = await import('../src/game/Player.js'));
}, 60000);

const free = { insideBuilding: () => false, heightAt: () => 0 };
const still = () => ({ look: { dx: 0, dy: 0 }, zoom: 0 });
const walker = (over = {}) => ({
  position: new THREE.Vector3(), eyeHeight: 1.5, heading: 0, speed: 0, auto: false, mount: null, avatar: { root: { visible: true } }, ...over,
});
/** La caméra derrière elle (elle regarde vers +z) après s secondes. */
function play({ world = free, player = walker(), s = 6 }) {
  const rig = new CameraRig(new THREE.PerspectiveCamera(60, PHONE, 0.1, 500));
  rig.yaw = 0;
  for (let i = 0; i < s * 30; i++) rig.update(1 / 30, still(), player, world);
  return rig;
}
/** Un point à l'écran : x et y de −1 (gauche, bas) à 1 (droite, haut). */
const onScreen = (rig, x, y, z) => {
  rig.camera.updateMatrixWorld();
  return new THREE.Vector3(x, y, z).project(rig.camera);
};

describe('à pied, au téléphone', () => {
  it('on voit l\'horizon et le personnage en entier : le sol ne remplit plus l\'écran', () => {
    const rig = play({});
    expect(rig.pitch).toBe(WALK_PITCH);
    const horizon = onScreen(rig, 0, rig.camera.position.y, 400);
    expect(horizon.y).toBeLessThan(0.5); // (le quart du haut au moins : le ciel et les collines)
    expect(onScreen(rig, 0, 0, 0).y).toBeGreaterThan(-0.4); // (ses pieds : au-dessus du bouton d'action et du joystick)
    expect(onScreen(rig, 0, 1.75, 0).y).toBeLessThan(0.3);
  });
});
