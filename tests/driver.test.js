// 🚗 Le personnage au volant : les deux mains restent sur le cercle quand il tourne, la tête tient sous le toit, et vu de
// ses propres yeux sa tête s'efface puis revient.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { RIG } from '../src/game/models/avatarRig.js';
import { car, towCar } from '../src/game/models/vehicles.js';
import { Driver } from '../src/game/road/driver.js';
import { fakeDocument } from './fixtures/careCtx.js';

const LOOK = { skin: 0xf1c7a3, hair: 0x5a3a22, hairStyle: 'ponytail', top: 0x3f7a4f, bottom: 0x3a4a6a, shoes: 0x444444 };
const VEHICLES = {
  'la voiture de la ville': { make: () => car(undefined, undefined, { isPlain: true }), roof: 1.43 },
  'le 4x4': { make: () => towCar(), roof: 1.84 },
};
const PALM_TO_RIM = 0.06; // (m) : la paume contre le cercle, les doigts autour
const HEAD_TOP = 0.2; // (m) : du bas du crâne au sommet

beforeAll(() => {
  fakeDocument();
  vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
});
afterAll(() => vi.unstubAllGlobals());

/** Distance de la main i au cercle du volant (m). */
function palmToRim(driver, main, i) {
  main.group.updateWorldMatrix(true, true);
  const elbow = driver.avatar.elbows[i];
  const palm = main.steering.worldToLocal(elbow.localToWorld(new THREE.Vector3(0, -RIG.fore, 0)));
  return Math.hypot(Math.hypot(palm.x, palm.y) - main.wheelRadius, palm.z);
}

describe('🚗 au volant', () => {
  for (const [name, { make, roof }] of Object.entries(VEHICLES)) {
    it(`${name} : les deux mains tiennent le volant, même tourné`, () => {
      const main = make();
      const driver = new Driver(LOOK, main);
      for (const turn of [0, 0.5, -0.5]) {
        main.steering.rotation.z = turn;
        driver.update(1 / 60);
        for (const i of [0, 1]) expect(palmToRim(driver, main, i), `volant à ${turn}`).toBeLessThan(PALM_TO_RIM);
      }
    });

    it(`${name} : la tête tient sous le toit, les yeux sont dans la tête`, () => {
      const main = make();
      const { avatar } = new Driver(LOOK, main);
      main.group.updateWorldMatrix(true, true);
      const head = main.group.worldToLocal(avatar.head.getWorldPosition(new THREE.Vector3()));
      expect(head.y + HEAD_TOP * main.driverSeat.scale).toBeLessThan(roof);
      expect(main.eye.distanceTo(head)).toBeLessThan(0.16);
      expect(main.eyePortrait.y).toBeLessThan(roof - 0.05);
    });
  }

  it("vu de ses yeux, sa tête s'efface ; dehors elle revient ; il s'en va sans rien laisser", () => {
    const main = car();
    const before = main.group.children.length;
    const driver = new Driver(LOOK, main);
    const { x } = driver.avatar.head.scale;
    driver.setInside(true);
    expect(driver.avatar.head.scale.x).toBeLessThan(0.01);
    driver.setInside(false);
    expect(driver.avatar.head.scale.x).toBe(x);
    driver.dispose();
    expect(main.group.children).toHaveLength(before);
  });
});
