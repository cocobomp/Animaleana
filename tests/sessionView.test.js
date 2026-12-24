// 🎥 Après un spectacle, une course de lapins ou un concours de beauté, la vue d'avant revient (src/game/Activities.js).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { installFakeDom } from './helpers/fakeDom.js';

installFakeDom({ width: 390, height: 844 });
globalThis.window.removeEventListener ??= () => {};
const { ActivitySession } = await import('../src/game/Activities.js');

describe('la vue après une séance', () => {
  it('retrouve sa hauteur et son recul d’avant', () => {
    const rig = { yaw: 1, pitch: 0.2, dist: 7 };
    const game = { profile: { place: 'countryside' }, scene: new THREE.Scene(), rig, ui: { root: document.createElement('div'), refresh() {} } };
    const session = new ActivitySession({ game, session: null }, 'show', {});
    Object.assign(rig, { yaw: 2, pitch: 0.5, dist: 5 });
    session.end();
    expect(rig).toEqual({ yaw: 2, pitch: 0.2, dist: 7 });
  });
});
