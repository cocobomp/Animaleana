// Gestes d'une bête à l'arrêt (idleGestures.js) et encolure qui broute en marchant (grazeWalk.js).
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { GrazeNeck, partialClip } from '../src/game/models/grazeWalk.js';
import { GESTURE_TIME, IdleGestures, claimGesture } from '../src/game/models/idleGestures.js';

const wasCalm = gfx.calm;
afterEach(() => { gfx.calm = wasCalm; });

/** Bête d'essai : note de combien chaque os tourne. */
function beast(x = 0) {
  const bone = () => new THREE.Object3D();
  const root = new THREE.Object3D();
  root.position.x = x;
  root.updateMatrixWorld(true);
  const model = { root, neck: bone(), head: bone(), ears: [bone(), bone()] };
  return { model, turned: 0, turn(b, axis, angle) { this.turned = Math.max(this.turned, Math.abs(angle)); } };
}

/** Fait vivre la bête et renvoie ses gestes, dans l'ordre. */
function live(gestures, anim, { seconds = 120, isFree = true, dt = 1 / 30 } = {}) {
  const seen = [];
  for (let t = 0; t < seconds; t += dt) {
    const before = gestures.move;
    gestures.apply(anim, dt, isFree);
    if (gestures.move && gestures.move !== before) seen.push(gestures.move);
  }
  return seen;
}

describe('gestes au repos', () => {
  it('fait tous ses gestes, à intervalles variés', () => {
    const seen = live(new IdleGestures(), beast(1000), { seconds: 600 });
    expect(new Set(seen)).toEqual(new Set(Object.keys(GESTURE_TIME)));
    expect(seen.length).toBeGreaterThan(20);
  });

  it('commence et finit en douceur', () => {
    for (const kind of Object.keys(GESTURE_TIME)) {
      const gestures = new IdleGestures([kind]);
      gestures.wait = 0;
      const anim = beast(2000);
      gestures.apply(anim, 1 / 60, true);
      expect(gestures.move).toBe(kind);
      expect(anim.turned).toBeLessThan(0.02);
      for (let i = 0; i < 20; i++) gestures.apply(anim, 1 / 30, true);
      expect(anim.turned).toBeGreaterThan(0.1);
      gestures.t = GESTURE_TIME[kind] - 0.02;
      anim.turned = 0;
      gestures.apply(anim, 1 / 100, true);
      expect(anim.turned).toBeLessThan(0.02);
    }
  });

  it('ne copie jamais sa voisine au même moment', () => {
    const near = { move: 'shake' };
    expect(claimGesture('shake', near, { x: 0, z: 0 })).toBe(true);
    expect(claimGesture('shake', { move: null }, { x: 3, z: 0 })).toBe(false);
    near.move = null;
    expect(claimGesture('shake', { move: null }, { x: 3, z: 0 })).toBe(true);
  });

  it('un geste oublié par une bête partie ne bloque pas les autres', () => {
    const gone = { move: 'listen' };
    claimGesture('listen', gone, { x: 0, z: 0 });
    expect(claimGesture('listen', {}, { x: 1, z: 0 })).toBe(false);
    expect(claimGesture('listen', {}, { x: 1, z: 0 })).toBe(true);
  });

  it('ne fait rien quand elle est occupée, ni si l’on préfère moins de mouvement', () => {
    expect(live(new IdleGestures(), beast(3000), { isFree: false })).toEqual([]);
    gfx.calm = true;
    expect(live(new IdleGestures(), beast(4000))).toEqual([]);
  });
});

describe('encolure qui broute en marchant', () => {
  const track = (name) => new THREE.QuaternionKeyframeTrack(name, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);
  const clip = new THREE.AnimationClip('graze', 1, ['neck1.quaternion', 'head.quaternion', 'foreL.quaternion'].map(track));

  it('ne garde que les os de l’encolure et de la tête', () => {
    expect(partialClip(clip, /^(neck|head|jaw)/).tracks.map((t) => t.name)).toEqual(['neck1.quaternion', 'head.quaternion']);
  });

  it('baisse la tête et la relève en douceur, ou la garde en bas si elle broutait déjà', () => {
    const neck = new GrazeNeck(new THREE.AnimationMixer(new THREE.Object3D()), clip, /^(neck|head|jaw)/);
    expect(neck.action.getEffectiveWeight()).toBe(0);
    neck.update(0.1, true);
    const first = neck.action.getEffectiveWeight();
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.2);
    for (let i = 0; i < 20; i++) neck.update(0.1, true);
    expect(neck.action.getEffectiveWeight()).toBeGreaterThan(4);
    for (let i = 0; i < 20; i++) neck.update(0.1, false);
    expect(neck.action.getEffectiveWeight()).toBe(0);
    neck.update(0.01, true, 1);
    expect(neck.action.getEffectiveWeight()).toBeGreaterThan(4);
  });
});
