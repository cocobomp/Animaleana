// L'enrobé de la ville (townTar.js), de la même famille que celui de la route (roadGround.js).
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { tarMaterial } from '../src/game/road/roadGround.js';
import { townTarMaterial } from '../src/game/town/townTar.js';
import { fakeDocument } from './fixtures/careCtx.js';

/** Les codes et les uniformes d'une matière après ses greffes, sur ceux de three. */
const compiled = (material) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(sh);
  return sh;
};

beforeAll(fakeDocument);

describe("l'enrobé de la ville", () => {
  it('laisse voir les lignes blanches posées dessus, et prend la neige des pavés', () => {
    const tar = townTarMaterial();
    expect(tar.polygonOffset).toBe(false);
    expect(tar.userData.snow).toBeGreaterThan(0);
    expect(tar.userData.snow).toBeLessThan(1);
    expect(tar.defines).toMatchObject({ STANDARD: '', PLAIN_TAR: '', MIST_PER_PIXEL: '' });
  });

  it('ne brille que sous la pluie, sans blanchir', () => {
    const { fragmentShader, uniforms } = compiled(townTarMaterial());
    expect(uniforms.gWet).toBe(gfx.wet);
    expect(fragmentShader).toContain('roughnessFactor = mix(0.92, 0.42, gWet);');
    expect(fragmentShader).toContain('float wetKept');
    expect(fragmentShader).not.toContain('uBeam');
  });

  it('a ses propres réglages : la route du voyage garde les siens et ses phares', () => {
    const [road, rest, town] = [tarMaterial(), tarMaterial({ marks: false }), townTarMaterial()];
    expect(new Set([road, rest, town].map((m) => m.customProgramCacheKey())).size).toBe(3);
    expect(compiled(road).fragmentShader).toContain('vec3(0.105, 0.106, 0.109)');
    expect(compiled(rest).fragmentShader).toContain('uBeam');
    expect(compiled(town).fragmentShader).not.toContain('vec3(0.105, 0.106, 0.109)');
  });

  it('ses fissures suivent les bandes, sans les boucles de celles de la route', () => {
    const [road, town] = [tarMaterial(), townTarMaterial()].map((m) => compiled(m).fragmentShader);
    expect(road).not.toContain('seamAt');
    expect(town).toContain('abs(x - seamAt)');
    expect(town.match(/float crack =/g)).toHaveLength(1);
  });
});
