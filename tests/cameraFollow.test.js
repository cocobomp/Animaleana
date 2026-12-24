// 🎥 La vue revient derrière le personnage quand on marche (src/game/cameraFollow.js) ; joystick tiré vers soi, elle ne bouge
// pas : le cap suit la vue, et elle tournait sans fin (impossible de sortir de la maison).
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { followPull } from '../src/game/cameraFollow.js';

const FRAME = 1 / 30;
const world = { insideBuilding: () => false, heightAt: () => 0 };
let P;

beforeAll(async () => {
  globalThis.window = globalThis.window ?? { addEventListener() {}, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600 };
  globalThis.document = globalThis.document ?? {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } },
    getElementById: () => null, createElement: () => ({ getContext: () => null, style: {} }),
  };
  globalThis.matchMedia = globalThis.matchMedia ?? (() => ({ matches: true }));
  P = await import('../src/game/Player.js');
}, 60000);

/** Marche `seconds` s, le joystick tenu à `stick` rad de la vue (π : vers soi) ; renvoie de combien la vue a tourné (rad). */
function turned(stick, seconds = 5) {
  const rig = new P.CameraRig(new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 500));
  const p = { position: new THREE.Vector3(), eyeHeight: 1.5, heading: 0, speed: 3, auto: false, mount: null, avatar: { root: { visible: true } } };
  rig.yaw = 0;
  let total = 0;
  for (let i = 0; i < seconds / FRAME; i++) {
    p.heading = rig.yaw + stick;
    const before = rig.yaw;
    rig.update(FRAME, { look: { dx: 0, dy: 0 }, zoom: 0 }, p, world);
    total += Math.abs(rig.yaw - before);
  }
  return total;
}

describe('🎥 la vue derrière le personnage', () => {
  it('joystick tiré vers soi (droit, ou un peu de travers) : la vue ne tourne pas toute seule', () => {
    expect(turned(Math.PI)).toBeLessThan(0.01);
    expect(turned(-Math.PI)).toBeLessThan(0.01);
    expect(turned(Math.PI - 0.2)).toBeLessThan(0.7);
  });

  it('en marchant de côté, elle tourne avec lui ; tout droit, elle reste', () => {
    expect(turned(Math.PI / 2)).toBeGreaterThan(1.5);
    expect(turned(0)).toBe(0);
  });

  it('un petit écart se rattrape comme avant ; une séance à cheval suit l\'écart entier', () => {
    expect(followPull(0.2)).toBeCloseTo(0.2, 2);
    expect(followPull(-0.2)).toBeCloseTo(-0.2, 2);
    expect(followPull(2.4, 1)).toBeCloseTo(2.4, 6);
  });
});
