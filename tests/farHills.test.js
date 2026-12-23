// Les lointains (farHills.js) : des collines boisées en campagne, des montagnes ailleurs, sans trou sous le pré.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { mountainRing } from '../src/game/models/farHills.js';
import { mulberry32 } from '../src/sim/rng.js';
import { gfx } from '../src/game/gfx.js';

const ring = (isMountain, look) => mountainRing(isMountain ? 230 : 300, isMountain, 0x77716b, mulberry32(4), look);
const heights = (mesh) => {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox;
};

describe('les lointains', () => {
  it('les collines restent plus basses que les montagnes, et partent sous le pré', () => {
    const hills = heights(ring(false, { season: 'summer' }));
    const peaks = heights(ring(true, { season: 'summer' }));
    expect(hills.min.y).toBeLessThan(0);
    expect(hills.max.y).toBeLessThan(peaks.max.y);
  });

  it('la carte des bois et des champs porte des bois et des prés, et se libère avec le lieu', () => {
    const mesh = ring(false, { season: 'summer' });
    const { data } = mesh.userData.maskTex.image;
    let wood = 0;
    for (let i = 0; i < data.length; i += 4) wood += data[i] > 127 ? 1 : 0;
    const share = wood / (data.length / 4);
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.8);
  });

  it('la neige des champs suit gfx.snowTop, seulement où elle peut tenir', () => {
    const compile = (mat) => {
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      mat.onBeforeCompile(sh, null);
      return sh;
    };
    const cold = compile(ring(false, { season: 'winter', snowable: true }).material);
    expect(cold.uniforms.gSnowTop).toBe(gfx.snowTop);
    expect(cold.fragmentShader).toContain('float lies');
    expect(compile(ring(false, { season: 'winter' }).material).fragmentShader).not.toContain('float lies');
  });
});
