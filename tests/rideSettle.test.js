// 🎥 En selle, la vue passe derrière le cheval d'un seul mouvement doux (src/game/rideSettle.js) : ni coup de fouet, ni
// joystick qui pousse ailleurs que là où l'on regarde.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { RideSettle } from '../src/game/rideSettle.js';

const FRAME = 1 / 60;
const PORTRAIT = 390 / 844;
const world = { insideBuilding: () => false, heightAt: () => 0 };
let P;

beforeAll(async () => {
  globalThis.window = globalThis.window ?? { addEventListener() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844 };
  globalThis.document = globalThis.document ?? {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } },
    getElementById: () => null, createElement: () => ({ getContext: () => null, style: {} }),
  };
  globalThis.matchMedia = globalThis.matchMedia ?? (() => ({ matches: true }));
  P = await import('../src/game/Player.js');
}, 60000);

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Une cavalière arrêtée, la vue à gap rad du cheval ; play(s, dx) joue s secondes et rend la plus forte secousse (m/s). */
function rideWith(gap) {
  const cam = new THREE.PerspectiveCamera(60, PORTRAIT, 0.1, 500);
  const rig = new P.CameraRig(cam);
  const player = { position: new THREE.Vector3(), eyeHeight: 2.6, heading: 0, speed: 0, auto: false, mount: null, avatar: { root: { visible: true } } };
  rig.yaw = gap;
  let last = null;
  let velocity = null;
  const play = (seconds, dx = 0) => {
    let jolt = 0;
    for (let i = 0; i < seconds / FRAME; i++) {
      rig.update(FRAME, { look: { dx, dy: 0 }, zoom: 0 }, player, world);
      const next = last && cam.position.clone().sub(last).divideScalar(FRAME);
      if (velocity) jolt = Math.max(jolt, next.distanceTo(velocity));
      velocity = next;
      last = cam.position.clone();
    }
    return jolt;
  };
  play(2); // (à pied, la vue posée)
  player.mount = { scale: 1, position: new THREE.Vector3() };
  return { rig, player, play, gap: () => Math.abs(wrap(rig.yaw - player.heading)) };
}

describe('la vue rejoint le cheval', () => {
  it("toute la distance, d'un départ et d'une arrivée en douceur", () => {
    const settle = new RideSettle();
    settle.start();
    let gap = 1;
    const steps = [];
    while (settle.isOn) {
      const part = settle.step(FRAME, gap);
      steps.push(gap * part);
      gap -= gap * part;
    }
    expect(gap).toBeCloseTo(0, 6);
    const fastest = Math.max(...steps);
    expect(steps[0]).toBeLessThan(fastest / 10);
    expect(steps.at(-1)).toBeLessThan(fastest / 10);
    expect(settle.step(FRAME, gap)).toBe(0);
  });

  it('un demi-tour prend plus de temps qu’un petit écart', () => {
    const timeOf = (gap) => {
      const settle = new RideSettle();
      settle.start();
      let seconds = 0;
      for (; settle.isOn; seconds += FRAME) settle.step(FRAME, gap);
      return seconds;
    };
    expect(timeOf(Math.PI)).toBeGreaterThan(timeOf(0.3) * 2);
    expect(timeOf(Math.PI)).toBeLessThan(2.5);
  });

  it("l'horloge d'un iPhone, arrondie au millième : la vue arrive toujours, sans jamais se perdre", () => {
    const tick = (s) => Math.round(s * 1000) / 1000;
    for (let start = 0; start < 400; start++) {
      const settle = new RideSettle();
      settle.start();
      let gap = 2;
      let now = start * 0.000371;
      for (let i = 0; i < 120; i++) {
        const next = now + FRAME + (((start * 7 + i * 13) % 10) - 5) * 0.0001;
        gap -= gap * settle.step(tick(next) - tick(now), gap);
        now = next;
      }
      expect(gap, `départ ${start}`).toBeCloseTo(0, 6);
    }
  });

  it("une valeur perdue ne garde pas l'écran noir : la vue repart derrière elle", () => {
    for (const lose of [(rig) => { rig.yaw = NaN; }, (rig) => { rig.pos.x = NaN; }, (rig) => { rig.aimAt.y = NaN; }]) {
      const ride = rideWith(0);
      lose(ride.rig);
      ride.play(1);
      expect(ride.gap()).toBeLessThan(0.01);
      expect(Number.isFinite(ride.rig.camera.position.length() + ride.rig.camera.quaternion.x)).toBe(true);
    }
  });

  it("on vient de monter, le cheval regardant ailleurs : pas de coup de fouet, et le joystick pousse là où il regarde", () => {
    const ride = rideWith(2.2);
    ride.rig.settle.start();
    expect(ride.play(2)).toBeLessThan(4);
    expect(ride.gap()).toBeLessThan(0.01);
    expect(ride.play(3)).toBeLessThan(2);
  });

  it("le doigt regarde son cheval de face, puis lâche : la vue revient sans secousse", () => {
    const ride = rideWith(0);
    ride.play(3);
    ride.play(1, -5);
    expect(ride.gap()).toBeGreaterThan(1.5);
    expect(ride.play(4)).toBeLessThan(8);
    expect(ride.gap()).toBeLessThan(0.01);
  });

  it('le doigt sur la vue pendant ce mouvement : elle est à lui', () => {
    const ride = rideWith(2.2);
    ride.rig.settle.start();
    ride.play(0.5);
    ride.play(FRAME, -1);
    expect(ride.rig.settle.isOn).toBe(false);
    const left = ride.gap();
    ride.play(1);
    expect(ride.gap()).toBeCloseTo(left, 5);
  });
});
