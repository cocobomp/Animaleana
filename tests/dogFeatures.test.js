import { describe, expect, it } from 'vitest';
import { makeCoatUniforms } from '../src/game/models/dogCoat.js';
import { coatFeatures, trimCoat } from '../src/game/models/dogFeatures.js';
import { NOISE_SIZE, noiseData, noiseTexture } from '../src/game/models/dogNoise.js';

const SOURCE = 'uniform float cTick;\nuniform vec3 cTickC;\nif (cTick > 0.0) c = mix(c, cTickC, cTick);\nfloat w = cNose.w + cCurl.z;';

describe('détails de robe compilés par chien', () => {
  it('retire les détails absents sans toucher aux déclarations ni aux noms plus longs', () => {
    const u = makeCoatUniforms();
    expect(coatFeatures(u)).toBe('face+joues');
    expect(trimCoat(SOURCE, u)).toBe('uniform float cTick;\nuniform vec3 cTickC;\nif (0.0 > 0.0) c = mix(c, cTickC, 0.0);\nfloat w = 0.0 + 0.0;');
  });

  it('garde les détails portés, et change de clé avec eux', () => {
    const u = makeCoatUniforms();
    u.cTick.value = 0.6;
    u.cCurl.value.z = 1;
    expect(coatFeatures(u)).toBe('bouclettes+mouchetures+face+joues');
    expect(trimCoat(SOURCE, u)).toContain('if (cTick > 0.0) c = mix(c, cTickC, cTick);');
    expect(trimCoat(SOURCE, u)).toContain('cCurl.z');
  });

  it('les boucles ne lisent que les sphères et les rectangles du modèle', () => {
    const u = { ...makeCoatUniforms(), cKeepN: { value: { x: 1, y: 2 } } };
    expect(coatFeatures(u)).toBe('spheres1+rectangles2+face+joues');
    expect(trimCoat('uniform vec2 cKeepN;\ni < int(cKeepN.x); i < int(cKeepN.y);', u)).toBe('uniform vec2 cKeepN;\ni < int(1.0); i < int(2.0);');
  });
});

describe('texture de bruit de la robe', () => {
  it('le second canal est la tranche suivante du premier (bruit continu en profondeur)', () => {
    const data = noiseData();
    const at = (x, y, c) => data[(((y % NOISE_SIZE) * NOISE_SIZE) + (x % NOISE_SIZE)) * 2 + c];
    for (const [x, y] of [[0, 0], [12, 200], [250, 255], [255, 17]]) expect(at(x, y, 1)).toBe(at(x + 37, y + 239, 0));
  });

  it('une seule texture pour tous les chiens, 128 Ko', () => {
    expect(noiseTexture()).toBe(noiseTexture());
    expect(noiseTexture().image.data.byteLength).toBe(128 * 1024);
  });
});
