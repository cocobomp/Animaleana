// Nos mains à la traite : entières (avant-bras et manche), chacune de son côté, le poing autour du trayon. Et la chèvre
// n'a que deux trayons (le gabarit d'origine en avait quatre : on trayait ceux du fond, cachés par les autres).
import * as THREE from 'three';
import { describe, it, expect } from 'vitest';

import { liftLongHair } from '../src/game/care/locks.js';
import { milkHands } from '../src/game/care/milkHands.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';
import { realGoatBase } from '../src/game/models/goatReal.js';

const COLORS = { skin: 0xf0c29a, sleeve: 0x3f7fd0 };

/** Sommets d'une main, dans le monde. */
function worldPoints(hand) {
  hand.updateMatrixWorld(true);
  const points = [];
  hand.traverse((o) => {
    const pos = o.geometry?.attributes.position;
    for (let i = 0; pos && i < pos.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
  });
  return points;
}

describe('les mains de la traite', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 0.6, 1.2);
  camera.updateMatrixWorld(true);
  const { hands, place } = milkHands((x) => x, { colors: COLORS, held: 0.0135 });

  it.each([['L', -1], ['R', 1]])('main %s : le bras vient de son côté et vers nous, les doigts entourent le trayon', (side, sign) => {
    const at = new THREE.Vector3(0.05 * sign, 0.5, 0);
    place(side, at, { camera, press: 0 });
    const points = worldPoints(hands[side]);
    const far = points.reduce((best, p) => (p.distanceTo(at) > best.distanceTo(at) ? p : best));
    expect((far.x - at.x) * sign).toBeGreaterThan(0.3);
    expect(far.z).toBeGreaterThan(0.3);
    expect(far.distanceTo(at)).toBeGreaterThan(0.7);
    const around = points.filter((p) => Math.abs(p.y - at.y) < 0.02 && Math.hypot(p.x - at.x, p.z - at.z) < 0.04);
    const sectors = new Set(around.map((p) => Math.floor(((Math.atan2(p.z - at.z, p.x - at.x) / Math.PI + 1) / 2) * 7.999)));
    expect(sectors.size).toBeGreaterThanOrEqual(6);
  });

  it('presser referme les doigts', () => {
    const at = new THREE.Vector3(0.05, 0.5, 0);
    const spread = (press) => {
      place('R', at, { camera, press });
      return worldPoints(hands.R).filter((p) => p.distanceTo(at) < 0.06).reduce((s, p, _, all) => s + Math.hypot(p.x - at.x, p.z - at.z) / all.length, 0);
    };
    expect(spread(1)).not.toBeCloseTo(spread(0), 4);
  });
});

describe('la mamelle et le long poil', () => {
  it('chèvre : deux trayons, un de chaque côté, au même niveau de l\'avant à l\'arrière', async () => {
    const base = realGoatBase(await loadRealGoatGltf());
    const udder = base.index.get('udder');
    const { pos, si, sw, count } = base.prim;
    const tips = [];
    for (let i = 0; i < count; i++) {
      let share = 0;
      for (let k = 0; k < 4; k++) if (si[i * 4 + k] === udder) share += sw[i * 4 + k];
      if (share > 0.5 && pos[i * 3 + 1] < 0.29) tips.push([pos[i * 3], pos[i * 3 + 2]]);
    }
    expect(tips.some(([x]) => x > 0.02) && tips.some(([x]) => x < -0.02)).toBe(true);
    const zs = tips.map(([, z]) => z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(0.05);
  });

  it('le long poil se relève, puis retombe ; celui déjà caché le reste', () => {
    const root = new THREE.Group();
    const [shown, hidden, body] = ['goat_hair', 'cow_hair', 'goat_coat'].map((name) => Object.assign(new THREE.Object3D(), { name }));
    hidden.visible = false;
    root.add(shown, hidden, body);
    const drop = liftLongHair({ root });
    expect([shown.visible, hidden.visible, body.visible]).toEqual([false, false, true]);
    drop();
    expect([shown.visible, hidden.visible, body.visible]).toEqual([true, false, true]);
  });
});
