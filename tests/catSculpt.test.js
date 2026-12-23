// Tête sculptée et paupières en amande des chats (catSculpt.js), globes centrés des deux côtés.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { deformCat, realCatBase } from '../src/game/models/catReal.js';
import { almondOf, almondRim } from '../src/game/models/catSculpt.js';
import { catBuild } from '../src/sim/catLook.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';

const rimOf = (side, sharp = 0.75) => {
  const points = [];
  const tris = almondRim({ side, yaw: 0.32, sharp, push: (dir, radius) => points.push(dir.clone().multiplyScalar(radius)) });
  return { points, tris };
};

describe('paupières en amande', () => {
  it('plus large que haute, coin externe plus haut que le coin interne', () => {
    const { points } = rimOf(1);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.32);
    const edge = points.slice(0, 28).map((p) => p.clone().applyQuaternion(turn));
    const [outer, inner] = [edge.reduce((a, b) => (b.x > a.x ? b : a)), edge.reduce((a, b) => (b.x < a.x ? b : a))];
    const height = Math.max(...edge.map((p) => p.y)) - Math.min(...edge.map((p) => p.y));
    expect(outer.x - inner.x).toBeGreaterThan(height * 1.2);
    expect(outer.y).toBeGreaterThan(inner.y);
  });

  it('les deux yeux en miroir, faces vers le dehors', () => {
    const left = rimOf(1);
    const right = rimOf(-1);
    left.points.forEach((p, i) => expect(right.points[i].x).toBeCloseTo(-p.x, 6));
    for (const { points, tris } of [left, right]) {
      const [a, b, c] = tris.slice(0, 3).map((i) => points[i]);
      expect(b.clone().sub(a).cross(c.clone().sub(a)).dot(a)).toBeGreaterThan(0);
    }
  });

  it('siamois plus étiré que british et persan', () => {
    const almond = (breed) => almondOf(catBuild({ breed }, 'adult'));
    expect(almond('siamois')).toBeGreaterThan(almond('europeen'));
    expect(almond('europeen')).toBeGreaterThan(almond('british'));
    expect(almond('british')).toBeGreaterThan(almond('persan'));
  });
});

describe('tête sculptée', () => {
  let base;
  beforeAll(async () => {
    base = realCatBase(await loadRealCatGltf('adult'), 'adult');
  });

  it('globes : mêmes centre et rayon à gauche et à droite', () => {
    const [left, right] = base.eyes;
    expect(right.r).toBeCloseTo(left.r, 4);
    expect(right.c.z).toBeCloseTo(left.c.z, 4);
  });

  it('nez plus près des yeux que sur le modèle, creux entre les yeux', () => {
    const D = deformCat(base, catBuild({ breed: 'europeen' }, 'adult'));
    const drop = (pos, eyes) => (eyes[0].y - pos[base.noseVertex * 3 + 1]) / Math.abs(eyes[0].x - eyes[1].x);
    expect(drop(D.pos, D.eyeCenters)).toBeLessThan(drop(base.prims.coat.pos, base.eyes.map((e) => e.c)));
    expect(D.pos.every(Number.isFinite)).toBe(true);
  });
});
