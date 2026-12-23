// Tête du chat adulte, ajustée sur une sculpture réaliste (tools/chat/hd) : proportions de la face, yeux, raccord au cou.
import { beforeAll, describe, expect, it } from 'vitest';

import { deformCat, realCatBase } from '../src/game/models/catReal.js';
import { smoothOnMesh, weldedEdges } from '../src/game/models/meshSmooth.js';
import { CAT_BUILDS, catBuild } from '../src/sim/catLook.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';

let base;
beforeAll(async () => {
  base = realCatBase(await loadRealCatGltf('adult'), 'adult');
});

/** Bout du nez : le sommet du museau le plus en avant. */
const noseOf = (pos) => {
  let best = 0;
  for (let i = 0; i < pos.length / 3; i++) if (base.W.nose[i] > 0.5 && pos[i * 3 + 2] > pos[best * 3 + 2]) best = i;
  return [pos[best * 3], pos[best * 3 + 1], pos[best * 3 + 2]];
};

describe('tête du chat adulte', () => {
  it('globes : mêmes centre et rayon à gauche et à droite', () => {
    const [left, right] = base.eyes;
    expect(right.r).toBeCloseTo(left.r, 4);
    expect(right.c.z).toBeCloseTo(left.c.z, 4);
    expect(right.c.x).toBeCloseTo(-left.c.x, 4);
  });

  it('nez juste sous les yeux, pas au bout d’un museau de renard (moins des deux tiers de leur écart)', () => {
    const [left, right] = base.eyes;
    const [x, y] = noseOf(base.prims.coat.pos);
    expect(Math.abs(x)).toBeLessThan(0.002);
    expect((left.c.y - y) / (left.c.x - right.c.x)).toBeGreaterThan(0.3);
    expect((left.c.y - y) / (left.c.x - right.c.x)).toBeLessThan(0.66);
  });

  it('oreilles plantées sur les côtés du crâne, bouts plus écartés que les yeux', () => {
    const [left, right] = base.earTip;
    expect(left.x - right.x).toBeGreaterThan(2 * (base.eyes[0].c.x - base.eyes[1].c.x));
    expect(left.y).toBeGreaterThan(base.eyes[0].c.y + 0.04);
  });

  it('crâne bombé entre les oreilles, pas plat : le milieu dépasse les côtés', () => {
    const { pos } = deformCat(base, catBuild({ breed: 'europeen' }, 'adult'));
    const rest = base.prims.coat.pos;
    const { eyeX, eyeY, eyeZ } = base.land;
    const topAt = (from, to) => {
      let top = -Infinity;
      for (let i = 0; i < pos.length / 3; i++) {
        const side = Math.abs(rest[i * 3]) / eyeX;
        const isSkull = base.W.head[i] > 0.9 && base.W.ear[i * 2] + base.W.ear[i * 2 + 1] < 0.01 && rest[i * 3 + 1] > eyeY && rest[i * 3 + 2] > eyeZ - 3 * eyeX;
        if (isSkull && side >= from && side < to) top = Math.max(top, pos[i * 3 + 1]);
      }
      return top;
    };
    expect(topAt(0, 0.4) - topAt(1, 1.4)).toBeGreaterThan(0.1 * eyeX);
  });

  it('toutes les races gardent une peau finie et le nez entre les yeux et le sol', () => {
    for (const breed of Object.keys(CAT_BUILDS)) {
      const D = deformCat(base, catBuild({ breed }, 'adult'));
      expect(D.pos.every(Number.isFinite), breed).toBe(true);
      const [, y, z] = noseOf(D.pos);
      expect(y, breed).toBeLessThan(D.eyeCenters[0].y);
      expect(z, breed).toBeGreaterThan(D.eyeCenters[0].z);
    }
  });
});

describe('lissage sur la peau', () => {
  it('garde un champ constant, adoucit une pointe et ne sépare pas les coutures', () => {
    const { index, weld, net } = base.prims.coat;
    expect(weldedEdges(index, weld).edges.length).toBe(net.edges.length);
    const flat = smoothOnMesh(new Float32Array(weld.length).fill(2), 1, { weld, net, passes: 3 });
    expect(Math.max(...flat.map((v) => Math.abs(v - 2)))).toBeLessThan(1e-4);
    const spike = Float32Array.from(weld, (g) => (g === weld[100] ? 1 : 0));
    const soft = smoothOnMesh(spike, 1, { weld, net, passes: 4 });
    expect(soft[100]).toBeLessThan(0.6);
    const byGroup = new Map();
    soft.forEach((v, i) => {
      if (byGroup.has(weld[i])) expect(v).toBe(byGroup.get(weld[i]));
      byGroup.set(weld[i], v);
    });
  });
});
