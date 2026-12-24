// L'oreille repliée du jack russell (dogReal.js, partOfBreed) : tout le lambeau est de l'oreille, pour qu'une oreille noire
// soit noire en entier ; la nuque et la joue n'en sont pas.
import { beforeAll, describe, expect, it } from 'vitest';

import { markShape, zonesOf } from '../src/game/models/markZones.js';
import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { resolveLook } from '../src/sim/baseLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const EAR = 0.5;
/** Le bas du lambeau, sous sa racine (m) : plus bas, c'est la joue ou la nuque. */
const LOWEST = 0.056;

describe('l\'oreille repliée du jack russell', () => {
  let gltf;
  const skinOf = (breed) => buildRealDogModel({ ...resolveLook('dog', breed, 0), marks: [] }, breed, gltf).markSkin();
  const earOf = (skin) => {
    const points = [];
    for (let i = 0; i < skin.rest.count; i++) if (skin.partAt(i)[0] > EAR) points.push([skin.rest.getX(i), skin.rest.getY(i), skin.rest.getZ(i)]);
    return points;
  };
  beforeAll(async () => { gltf = await loadRealDogGltf('jack'); }, 120000);

  it('compte le lambeau entier, bien plus large que ce que le squelette en pèse', () => {
    const skin = skinOf('jack_russell');
    const depth = earOf(skin).filter(([x]) => x > 0).map((p) => p[2]);
    expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(0.06);
  });

  it('s\'arrête avant la joue et la nuque', () => {
    const heights = earOf(skinOf('jack_russell')).map((p) => p[1]);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(LOWEST * 2);
  });

  it('« une oreille noire » la couvre toute, d\'un seul côté', () => {
    const skin = skinOf('jack_russell');
    const { at, r } = markShape(skin, { zone: 'ear', side: 'left', color: 0x1b1817, size: 'm' });
    const far = (p) => Math.hypot(...p.map((v, k) => (v - at[k]) / r[k]));
    const [left, right] = [earOf(skin).filter(([x]) => x > 0), earOf(skin).filter(([x]) => x < 0)];
    expect(left.length).toBeGreaterThan(100);
    expect(left.every((p) => far(p) < 1)).toBe(true);
    expect(right.some((p) => far(p) < 1)).toBe(false);
  });

  it('un petit chien aux oreilles dressées ou pendantes garde les siennes', () => {
    for (const breed of ['chihuahua', 'cavalier']) expect(zonesOf(skinOf(breed)).ear, breed).toBeDefined();
  });
});
