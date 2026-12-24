// 🌲 Le tronc couché (src/game/models/fallenLog.js) : à la hauteur et à la longueur que le saut attend, posé sur le sol,
// fermé aux deux bouts, et léger (quatre troncs à la ferme, dessinés aussi sur téléphone).
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { LOG } from '../src/sim/freeJumps.js';

const PEN = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
let log;
beforeAll(async () => {
  globalThis.document = { createElement: () => ({ getContext: () => PEN }) };
  const { fallenLog } = await import('../src/game/models/fallenLog.js');
  log = fallenLog(LOG);
});

describe('le tronc couché', () => {
  it('a la longueur et la hauteur du saut, et touche le sol', () => {
    const box = new THREE.Box3().setFromObject(log.children[1]).union(new THREE.Box3().setFromObject(log.children[0]));
    expect(box.max.x - box.min.x).toBeCloseTo(LOG.width, 1);
    expect(box.min.y).toBeLessThan(0.02);
    expect(box.min.y).toBeGreaterThan(-0.09);
    const trunkTop = LOG.height * 1.15; // (les moignons dépassent un peu : c'est le bois qui compte)
    const positions = log.children[0].geometry.attributes.position;
    const tall = Array.from({ length: positions.count }, (_, i) => positions.getY(i)).filter((y) => y > trunkTop).length;
    expect(tall / positions.count).toBeLessThan(0.06);
  });

  it('se dessine en deux appels, sous 2000 triangles, et ses bouts regardent dehors', () => {
    expect(log.children).toHaveLength(2);
    const triangles = log.children.reduce((sum, m) => sum + m.geometry.index.count / 3, 0);
    expect(triangles).toBeLessThan(2000);
    const { position, normal } = log.children[1].geometry.attributes;
    const wrong = Array.from({ length: position.count }, (_, i) => i).filter((i) => Math.abs(position.getX(i)) > LOG.width / 2 - 0.01 && position.getX(i) * normal.getX(i) < 0);
    expect(wrong).toEqual([]);
  });
});
