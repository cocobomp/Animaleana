// La robe vue de loin (src/game/models/farCoat.js, farNoise.js) : une texture de bruit qui se répète sans couture, des
// réglages par espèce, un contour en brins seulement quand l'image est anticrénelée, rien de peint dans les gros plans.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { addFarCoat, FAR_COATS, farUniforms, hasFringe, isLightCoat, withFringe } from '../src/game/models/farCoat.js';
import { FAR_NOISE_SIZE, farNoiseData, farNoiseTexture, tileNoise } from '../src/game/models/farNoise.js';

const VERTEX = '#include <common>\n#include <begin_vertex>';
const FRAGMENT = [
  '#include <common>', '#include <normal_pars_fragment>', 'void main() {', '#include <clipping_planes_fragment>',
  '#include <normal_fragment_maps>', '#include <emissivemap_fragment>', '#include <opaque_fragment>', '}',
].join('\n');
const compile = (opts) => {
  const sh = { uniforms: {}, vertexShader: VERTEX, fragmentShader: FRAGMENT };
  addFarCoat(sh, opts);
  return sh;
};

describe('bruit de la robe de loin', () => {
  const at = (values, x, y, z) => values[(z * FAR_NOISE_SIZE + y) * FAR_NOISE_SIZE + x];

  it('se répète sans couture : pas plus de saut au bord qu\'au milieu', () => {
    const noise = tileNoise(8, 1);
    const last = FAR_NOISE_SIZE - 1;
    let inside = 0;
    let seam = 0;
    for (let y = 0; y < FAR_NOISE_SIZE; y++) {
      for (let z = 0; z < FAR_NOISE_SIZE; z++) {
        seam = Math.max(seam, Math.abs(at(noise, last, y, z) - at(noise, 0, y, z)));
        for (let x = 1; x < FAR_NOISE_SIZE; x++) inside = Math.max(inside, Math.abs(at(noise, x, y, z) - at(noise, x - 1, y, z)));
      }
    }
    expect(seam).toBeLessThanOrEqual(inside);
  });

  it('a autant de clair que de foncé dans chaque canal, toujours pareil', () => {
    const data = farNoiseData();
    expect(data).toEqual(farNoiseData());
    for (let k = 0; k < 4; k++) {
      let sum = 0;
      for (let i = k; i < data.length; i += 4) sum += data[i];
      expect(sum / (data.length / 4) / 255).toBeCloseTo(0.5, 1);
    }
  });

  it('ne pèse pas : une seule petite texture pour toutes les bêtes, gardée d\'une scène à l\'autre', () => {
    const texture = farNoiseTexture();
    expect(farNoiseTexture()).toBe(texture);
    expect(texture.userData.shared).toBe(true);
    expect(texture.image.data.byteLength).toBeLessThan(200 * 1024);
    for (const species of Object.keys(FAR_COATS)) expect(farUniforms(species).fcTex.value).toBe(texture);
  });
});

describe('contour en brins', () => {
  const was = { quality: gfx.quality, msaa: gfx.msaa };
  afterEach(() => Object.assign(gfx, was));

  it('sur ordinateur seulement : une matière percée coûterait trop à un téléphone', () => {
    expect(hasFringe('low')).toBe(false);
    expect(hasFringe('high')).toBe(true);
    Object.assign(gfx, { quality: 'low', msaa: true });
    expect(withFringe(new THREE.MeshStandardMaterial()).alphaToCoverage).toBe(false);
  });

  it('ne change ni les faces dessinées, ni l\'ombre portée', () => {
    gfx.quality = 'high';
    const mat = withFringe(new THREE.MeshStandardMaterial());
    expect(mat.alphaToCoverage).toBe(true);
    expect(mat.side).toBe(THREE.FrontSide);
    expect(mat.shadowSide).toBe(null);
  });

  it('aucun brin sur les poils ras (cheval, vache, chèvre), et le duvet reste sous 2 cm partout', () => {
    for (const species of ['horse', 'cow', 'goat']) expect(FAR_COATS[species].fringe).toBe(0);
    for (const { puff, fringe } of Object.values(FAR_COATS)) {
      expect(puff).toBeLessThan(0.02);
      expect(fringe).toBeLessThan(0.5);
    }
  });
});

describe('shader de la robe de loin', () => {
  it('lit la normale lissée après sa déclaration, et ne perce le contour qu\'avec la couverture alpha', () => {
    const { fragmentShader: f } = compile({ species: 'cow' });
    expect(f.indexOf('float fcCover(')).toBeGreaterThan(f.indexOf('#include <normal_pars_fragment>'));
    expect(f.lastIndexOf('#ifdef ALPHA_TO_COVERAGE')).toBeLessThan(f.indexOf('fcCover(fcNv'));
    expect(f.indexOf('fcCover(fcNv')).toBeLessThan(f.indexOf('#include <opaque_fragment>'));
  });

  it('peint à la place demandée', () => {
    const slot = '#include <normal_fragment_maps>';
    const painted = compile({ species: 'goat', slot }).fragmentShader;
    expect(painted).toContain('fcPaint(diffuseColor.rgb);');
    expect(painted).not.toContain(slot);
  });

  it('ne tire le relief que du bruit : le bord d\'une robe ne fait pas de bosse, ni de points clairs dans les plis', () => {
    const { fragmentShader: f } = compile({ species: 'dog' });
    const height = f.match(/float fcH = [^;]+;/)[0];
    expect(height).not.toMatch(/fcFar|fcBody/);
    expect(f).toContain('float fcFace = fcFar * clamp(fcBody.x, 0.0, 1.0)');
  });
});

describe('robe allégée des petites bêtes', () => {
  const was = { quality: gfx.quality };
  afterEach(() => Object.assign(gfx, was));
  const SMALL = ['dog', 'curly', 'cat', 'rabbit'];
  const reads = (glsl) => glsl.match(/= texture\(fcTex/g).length;

  it('sur téléphone : une seule lecture du bruit et pas de relief, mais toujours des touffes et de la poussière', () => {
    gfx.quality = 'low';
    for (const species of SMALL) {
      const { fragmentShader: f } = compile({ species });
      expect(reads(f)).toBe(1);
      expect(f).not.toContain('float fcH =');
      expect(f).toContain('fcLook.x * t');
      expect(f).toContain('fcTone.y * body.y');
    }
  });

  it('sur téléphone : les bosses du contour ne grossissent pas la bête, et un chat ou un lapin n\'en a pas', () => {
    gfx.quality = 'low';
    for (const species of ['dog', 'curly']) {
      const [, from, to] = compile({ species, puff: '1.0' }).vertexShader.match(/mix\((-?[\d.]+), ([\d.]+), fcTuft\)/);
      expect(Number(from) + Number(to)).toBe(0);
    }
    for (const species of ['cat', 'rabbit']) expect(compile({ species, puff: '1.0' }).vertexShader).not.toContain('fcTuft');
  });

  it('les grandes bêtes gardent tout sur téléphone, et les petites sur ordinateur', () => {
    gfx.quality = 'low';
    for (const species of ['horse', 'cow', 'goat', 'sheep']) expect(isLightCoat(species)).toBe(false);
    gfx.quality = 'high';
    for (const species of SMALL) {
      const { fragmentShader: f, vertexShader: v } = compile({ species, puff: '1.0' });
      expect(reads(f)).toBe(2);
      expect(f).toContain('float fcH =');
      expect(v).toContain('fcTuft');
    }
  });

  it('garde ses variables dans main() : globales, elles coûtaient un tiers de plus sur iPhone', () => {
    const { fragmentShader: f } = compile({ species: 'horse' });
    for (const name of ['vec4 fcBody', 'vec4 fcA', 'vec4 fcB', 'float fcFar']) expect(f.indexOf(`${name} =`)).toBeGreaterThan(f.indexOf('void main() {'));
  });
});
