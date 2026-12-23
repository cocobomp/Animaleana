// Regard des chiens (src/game/models/dogEyes.js) : paupières rondes ou en amande selon la race, posées sur le globe.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { almondOf, markLids } from '../src/game/models/dogEyes.js';
import { deformDog, realDogBase } from '../src/game/models/dogReal.js';
import { dogBuild } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

vi.setConfig({ testTimeout: 180000, hookTimeout: 180000 });

describe('regard des chiens', () => {
  let base;
  let rim;
  beforeAll(async () => {
    base = realDogBase(await loadRealDogGltf('shiba'), 'shiba');
    const { count, pos } = base.prims.coat;
    const marks = new Float32Array(count * 2);
    markLids(base, marks);
    // (bord visible de l'œil gauche : ce qui est marqué en plein, hors du globe)
    rim = [...Array(count).keys()].filter((i) => marks[i * 2 + 1] > 0.99 && pos[i * 3] > 0 && away(pos, i, base.land) > 0.0208);
  });
  const away = (P, i, c) => Math.hypot(P[i * 3] - c.eyeX, P[i * 3 + 1] - c.eyeY, P[i * 3 + 2] - c.eyeZ);
  /** Hauteur de l'ouverture rapportée à celle du globe. */
  const opening = (B) => {
    const { pos } = deformDog(base, B);
    const [u0, v0, u1, v1] = base.cfg.keep.uv[0];
    const { uv, count } = base.prims.coat;
    const globe = [...Array(count).keys()].filter((i) => base.prims.coat.pos[i * 3] > 0 && uv[i * 2] >= u0 && uv[i * 2] <= u1 && uv[i * 2 + 1] >= v0 && uv[i * 2 + 1] <= v1);
    const span = (list) => Math.max(...list.map((i) => pos[i * 3 + 1])) - Math.min(...list.map((i) => pos[i * 3 + 1]));
    return span(rim) / span(globe);
  };

  it('rond chez les retrievers et les courants, en amande chez les bergers et les spitz, plus rond chez le chiot', () => {
    const almond = (breed, puppy) => almondOf(dogBuild({ breed }, puppy));
    for (const breed of ['golden', 'labrador', 'beagle', 'boxer', 'cavalier']) expect(almond(breed), breed).toBeLessThan(0.1);
    for (const breed of ['berger_allemand', 'husky', 'shiba', 'akita']) expect(almond(breed), breed).toBe(1);
    expect(almond('husky', true)).toBeLessThan(0.5);
  });

  it('un vrai tour d\'œil est marqué ; il s\'ouvre bien plus que celui du modèle', () => {
    expect(rim.length).toBeGreaterThan(8);
    const { pos } = base.prims.coat;
    const model = (Math.max(...rim.map((i) => pos[i * 3 + 1])) - Math.min(...rim.map((i) => pos[i * 3 + 1]))) / 0.0404;
    const round = opening(dogBuild({ breed: 'labrador' }));
    const almond = opening(dogBuild({ breed: 'berger_allemand' }));
    expect(almond).toBeGreaterThan(model * 1.1);
    expect(round).toBeGreaterThan(almond);
    expect(round).toBeLessThan(0.85);
  });

  it('les paupières glissent sur le globe : ni enfoncées dedans, ni décollées', () => {
    const B = dogBuild({ breed: 'shiba' });
    const { pos } = deformDog(base, B);
    const open = deformDog(base, { ...B, eyeOpen: 1, key: 'yeux ouverts' }).pos;
    const eye = { eyeX: 0, eyeY: 0, eyeZ: 0 };
    const centre = deformDog(base, B).heads[base.index.get('eyeL')];
    Object.assign(eye, { eyeX: centre.x, eyeY: centre.y, eyeZ: centre.z });
    for (const i of rim) expect(Math.abs(away(open, i, eye) - away(pos, i, eye))).toBeLessThan(0.0012);
  });
});
