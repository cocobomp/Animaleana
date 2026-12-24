// Les joints des portières (src/game/models/doorSeams.js) : posés sur la tôle, jamais devant la roue.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { doorSeams, seamPaths } from '../src/game/models/doorSeams.js';

const DOORS = { front: 0.86, middle: -0.45, back: -1.2, sill: 0.46, belt: 0.985, arch: { z: -1.4, y: 0.38, r: 0.52 } };

describe('joints des portières', () => {
  it('le trait arrière contourne la roue : jamais à moins de 5 cm du passage de roue', () => {
    const wheelArch = 0.46;
    for (const p of seamPaths(DOORS).flat()) {
      expect(Math.hypot(p.x - DOORS.arch.z, p.y - DOORS.arch.y)).toBeGreaterThan(wheelArch + 0.05);
      expect(p.y).toBeGreaterThanOrEqual(DOORS.sill - 1e-6);
      expect(p.y).toBeLessThanOrEqual(DOORS.belt + 1e-6);
    }
  });

  it('des traits de moins de 1 cm, tournés vers le dehors des deux côtés', () => {
    const { position, normal } = doorSeams(new THREE.MeshStandardMaterial(), 0.92, DOORS).geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      expect(Math.abs(position.getX(i))).toBeCloseTo(0.922, 5);
      expect(Math.sign(normal.getX(i))).toBe(Math.sign(position.getX(i)));
      expect(Math.abs(normal.getX(i))).toBeCloseTo(1, 5);
    }
    const middle = Array.from({ length: position.count }, (_, i) => position.getZ(i)).filter((z) => Math.abs(z - DOORS.middle) < 0.02);
    expect(Math.max(...middle) - Math.min(...middle)).toBeLessThan(0.01);
  });
});

describe('sur la voiture', () => {
  let carForms;
  beforeAll(async () => {
    const ctx2d = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 40 }) : () => ctx2d) });
    globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }) };
    ({ carForms } = await import('../src/game/town/bakedCar.js'));
  });

  it('rien ne flotte à côté des portières : tout tient à moins d’un centimètre de la tôle', () => {
    const { dull, shiny } = carForms();
    const isOnDoor = (y, z) => y > 0.42 && y < 0.98 && z > -0.86 && z < 0.96;
    const widest = (geo) => {
      const at = geo.attributes.position;
      let x = 0;
      for (let i = 0; i < at.count; i++) if (isOnDoor(at.getY(i), at.getZ(i))) x = Math.max(x, Math.abs(at.getX(i)));
      return x;
    };
    expect(widest(dull)).toBeGreaterThan(0.9); // (les joints y sont)
    expect(widest(dull)).toBeLessThan(0.93);
    expect(widest(shiny)).toBeLessThan(0.96); // (les poignées, posées sur la portière)
  });
});

describe('sur le 4x4 qui tire le van', () => {
  it('aucun trait noir ne flotte à côté des portières, ni devant la roue arrière', async () => {
    const { towCar } = await import('../src/game/models/vehicles.js');
    const { group, P } = towCar();
    const HALF_WIDE = 0.96;
    const onSide = ({ x, y, z }) => (y > 0.5 && y < 1.17 && z > -1.25 && z < 0.86 ? Math.abs(x) : 0);
    const isOnFlare = ({ y, z }) => Math.hypot(z + 1.42, y - 0.44) < 0.6; // (le bord noir de l'aile, autour de la roue)
    const at = new THREE.Vector3();
    let out = 0;
    group.updateMatrixWorld(true);
    group.traverse(({ material, geometry, matrixWorld }) => {
      if (material !== P.black) return;
      const { position } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        at.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
        if (!isOnFlare(at)) out = Math.max(out, onSide(at));
      }
    });
    expect(out).toBeGreaterThan(HALF_WIDE - 0.01); // (les joints y sont)
    expect(out).toBeLessThan(HALF_WIDE + 0.01);
  });
});
