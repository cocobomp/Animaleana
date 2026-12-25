// Les programmes de la robe de loin (src/game/models/farBodyShader.js, farBodyCoat.js), tirés du texte de la robe calculée de
// chaque espèce. Si une espèce réécrit sa robe, ces tests disent quel repère s'est perdu avant qu'une bête ne change d'air.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { coatText } from '../src/game/models/farBodyCoat.js';
import { FAR_KINDS } from '../src/game/models/farBodyKinds.js';
import { LAYER, farPaint, isKnownCoat } from '../src/game/models/farBodyShader.js';
import { loadBeasts } from './fixtures/beasts.js';

const BREEDS = { horse: 'selle_francais', cow: 'normande', sheep: 'merinos', goat: 'alpine', dog: 'golden', cat: 'europeen', rabbit: 'belier' };
const START = '#include <logdepthbuf_fragment>';
const LIGHT = '#include <emissivemap_fragment>';
const count = (text, part) => text.split(part).length - 1;
/** Le calcul de la robe : ce qui se trouve entre le début du programme et sa lumière. */
const coatPart = ({ fragmentShader: f }) => f.slice(f.indexOf(START), f.indexOf(LIGHT));

describe('les programmes de la robe de loin', () => {
  const { quality } = gfx;
  let build;
  const beasts = {};
  beforeAll(async () => {
    gfx.quality = 'low';
    build = await loadBeasts();
    for (const [species, breed] of Object.entries(BREEDS)) beasts[species] = build(species, breed);
  }, 120000);
  afterAll(() => {
    gfx.quality = quality;
    for (const model of Object.values(beasts)) model.dispose();
  });
  const each = (see) => { for (const [species, model] of Object.entries(beasts)) see(species, coatText(model.far.coat), coatText(model.far.far)); };

  it('la robe calculée sait se peindre, sous une condition que l\'image ordinaire ne remplit jamais', () => {
    expect(farPaint.value.x).toBe(LAYER.none);
    each((species, { vertexShader, fragmentShader, uniforms }) => {
      expect(isKnownCoat({ vertexShader, fragmentShader }), species).toBe(true);
      expect(uniforms.farPaint, species).toBe(farPaint);
      expect(count(vertexShader, 'if (farPaint.x > 0.5) {'), species).toBe(1);
      expect(count(fragmentShader, 'if (farPaint.x > 0.5) {'), species).toBe(1);
      expect(fragmentShader.indexOf('gl_FragColor = vec4(sqrt('), species).toBeLessThan(fragmentShader.indexOf(LIGHT));
    });
  });

  it('elle se peint comme vue de loin et de face, dans toutes les espèces', () => {
    each((species, { fragmentShader: f }) => {
      expect(f, species).toMatch(/far = farPaint\.x > 0\.5 \? 1\.0 : max\(farSoon, smoothstep\(/);
      for (const [from, to] of FAR_KINDS[species].painted ?? []) expect(f, `${species} ${from}`).toContain(to);
      if (species !== 'sheep') expect(count(f, 'farWidth(length(fwidth('), species).toBeGreaterThan(0);
      expect(f, species).toContain(`varying vec3 ${FAR_KINDS[species].rest};`);
    });
  });

  it('la robe lue ne calcule plus la robe, et garde la lumière de l\'espèce mot pour mot', () => {
    each((species, calculated, read) => {
      expect(coatPart(read).length, species).toBeLessThan(coatPart(calculated).length * 0.6);
      const lightOf = ({ fragmentShader: f }) => f.slice(f.indexOf(LIGHT));
      expect(lightOf(read), species).toBe(lightOf(calculated));
    });
  });

  it('ce que l\'espèce garde existe encore dans sa robe', () => {
    each((species, calculated, read) => {
      const source = coatPart(calculated);
      for (const [name] of FAR_KINDS[species].keep.join(' ').matchAll(/[a-z][A-Za-z]{3,}/g)) expect(source, `${species} ${name}`).toMatch(new RegExp(`\\b${name}\\b`));
      for (const line of FAR_KINDS[species].live ?? []) expect(coatPart(read), `${species} ${line}`).toMatch(line);
    });
  });

  it('la lumière n\'attend rien de la robe que la robe lue ne lui donne', () => {
    // (ne servent que de près, ou qu'au contour percé de brins, absent au téléphone : leur valeur de départ suffit)
    const UNUSED = { cow: ['cUnder'], goat: ['ruUnder'], dog: ['fcEdge'], cat: ['fcEdge'], rabbit: ['fcEdge'] };
    const TYPE = '(?:float|int|bool|[iu]?vec[234]|mat[34])';
    const NAME = '([A-Za-z]\\w{2,})';
    const SET = '(?:\\.[xyzwrgba]+)?\\s*[-+*/]?=(?!=)';
    const has = (text, ...patterns) => patterns.some((p) => new RegExp(`\\b${p}`).test(text));
    each((species, calculated, read) => {
      const [coat, readCoat] = [calculated, read].map(coatPart);
      const light = calculated.fragmentShader.slice(calculated.fragmentShader.indexOf(LIGHT));
      const set = [`${TYPE}\\s+${NAME}`, `${NAME}${SET}`].flatMap((p) => [...coat.matchAll(new RegExp(`\\b${p}`, 'g'))].map((m) => m[1]));
      const handed = [...new Set(set)].filter((name) => has(light, `${name}\\b`) && !has(light, `${TYPE}\\s+${name}\\b`));
      expect(handed, species).toContain('diffuseColor');
      expect(handed.filter((name) => !has(readCoat, `${name}${SET}`, `${TYPE}\\s+${name}\\b`)), species).toEqual(UNUSED[species] ?? []);
    });
  });

  it('deux robes d\'une espèce à la même lumière partagent un programme ; deux espèces jamais', () => {
    const keyOf = (model) => model.far.far.customProgramCacheKey();
    const paint = build('horse', 'paint');
    expect(paint.far.coat.customProgramCacheKey()).not.toBe(beasts.horse.far.coat.customProgramCacheKey());
    expect(keyOf(paint)).toBe(keyOf(beasts.horse));
    expect(new Set(Object.values(beasts).map(keyOf)).size).toBe(Object.keys(BREEDS).length);
    paint.dispose();
  });

  it('les réglages de la bête valent pour ses deux robes', () => {
    const { coat, far } = beasts.horse.far;
    const { hSatin } = coat.userData.horseUniforms;
    expect(coatText(coat).uniforms.hSatin).toBe(hSatin);
    expect(coatText(far).uniforms.hSatin).toBe(hSatin);
  });
});
