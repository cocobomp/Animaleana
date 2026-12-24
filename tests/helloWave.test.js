// 👋 Le bonjour de la main (src/game/helloWave.js) : court, coude plié, main à hauteur de la tête ; puis le bras redescend
// et ne se relève pas de sitôt. On ne salue que de près, et on regarde celle qu'on salue.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { HELLO_NEAR, HELLO_TIME, HelloWave, raised, turnToSee } from '../src/game/helloWave.js';
import { animateAvatarWalk, buildAvatar, updateAvatarLife } from '../src/game/models/avatarModel.js';

gfx.quality = 'low'; // (la qualité haute peint un relief sur une toile de navigateur)
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = globalThis.document ?? { createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }) };
const LOOK = { skin: 0xe8b796, hair: 0x3b2a20, hairStyle: 'short', top: 0x3f7cc4, bottom: 0x2b3550, shoes: 0x3b2a1e };
const DT = 1 / 60;

/** Quelqu'un debout ; step : une image d'attente, la joueuse à distance m. */
function greeter(hand = 1) {
  const a = buildAvatar({ ...LOOK }, 5);
  const hello = new HelloWave(hand);
  const at = new THREE.Vector3();
  const step = (distance, isWaiting = true) => {
    hello.update(DT, isWaiting, distance);
    animateAvatarWalk(a, 0, 0);
    updateAvatarLife(a, DT, { speed: 0, noGestures: true, busy: hello.isOn });
    hello.pose(a);
    a.root.updateMatrixWorld(true);
    return a.hands[hand].getWorldPosition(at).clone();
  };
  return { a, hello, step };
}

describe('👋 bonjour de la main', () => {
  it('dure moins de deux secondes : le bras monte et redescend en douceur', () => {
    expect(HELLO_TIME).toBeGreaterThan(1);
    expect(HELLO_TIME).toBeLessThanOrEqual(2);
    expect(raised(0)).toBe(0);
    expect(raised(HELLO_TIME / 2)).toBe(1);
    expect(raised(HELLO_TIME)).toBe(0);
    for (let t = DT; t < HELLO_TIME; t += DT) expect(Math.abs(raised(t) - raised(t - DT))).toBeLessThan(0.09);
  });

  it('la main arrive près de la tête, coude plié, puis le bras pend de nouveau, pendant dix secondes au moins', () => {
    for (const hand of [0, 1]) {
      const { a, hello, step } = greeter(hand);
      const eyes = 1.45;
      let highest = 0;
      let bend = 0;
      while (!hello.isOn) step(4);
      while (hello.isOn) {
        const { y } = step(4);
        if (y > highest) [highest, bend] = [y, -a.elbows[hand].rotation.x];
      }
      expect(highest).toBeGreaterThan(eyes - 0.12);
      expect(highest).toBeLessThan(eyes + 0.2); // (pas un bras tendu vers le ciel)
      expect(bend).toBeGreaterThan(1.2);
      for (let t = 0; t < 10; t += DT) expect(step(4).y, `${t.toFixed(1)} s après`).toBeLessThan(1);
    }
  });

  it('le bras ne saute jamais, même si on le salue une deuxième fois ou s\'il s\'en va', () => {
    const { hello, step } = greeter();
    let last = step(4);
    for (let i = 0; i < 400; i++) {
      if (i === 60) hello.greet();
      if (i === 100) hello.stop();
      const now = step(4);
      expect(now.distanceTo(last), `image ${i}`).toBeLessThan(0.075);
      last = now;
    }
  });

  it('seulement de près, et seulement s\'il attend', () => {
    const far = greeter();
    const busy = greeter();
    for (let i = 0; i < 300; i++) {
      far.step(HELLO_NEAR + 1);
      busy.step(3, false);
    }
    expect(far.hello.isOn || busy.hello.isOn).toBe(false);
    expect(far.hello.t).toBe(Infinity);
    for (let i = 0; i < 5; i++) far.step(HELLO_NEAR - 1);
    expect(far.hello.isOn).toBe(true);
  });
});

describe('👀 il regarde celle qu\'il salue', () => {
  it('la tête suffit pour un petit écart ; au-delà, le corps se tourne sans dépasser', () => {
    const who = { position: { x: 0, z: 0 }, heading: 0 };
    expect(turnToSee(who, { x: 1, z: 3 }, DT)).toBeCloseTo(Math.atan2(1, 3), 5);
    expect(who.heading).toBe(0);
    const p = { x: -3, z: -1 };
    for (let i = 0; i < 120; i++) turnToSee(who, p, DT);
    const off = Math.atan2(p.x, p.z) - who.heading;
    expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.15);
  });
});
