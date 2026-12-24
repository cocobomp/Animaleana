// 🌤️ Le ciel des beaux jours et l'air des lointains : profond en haut, pâle à l'horizon, la brume de la même couleur.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { airFragment, CLEAR_AIR } from '../src/game/airLight.js';
import { matchFog, paintFairSky } from '../src/game/fairSky.js';
import { skyTone } from '../src/game/gfx.js';

const color = () => ({ value: new THREE.Color() });
const skyUniforms = () => ({ skyTop: color(), skyLow: color(), sunAir: color(), skyFall: { value: 0 }, hazeFall: { value: 0 } });
const NOON = { winter: 0, gold: 0, day: 1, morning: 0, overcast: 0 };
const light = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

/** Le ciel et la brume à un moment : { u, haze, fog }. */
function skyAt(at = {}) {
  const [u, fog, haze] = [skyUniforms(), new THREE.Fog(0), new THREE.Color(0.01, 0.02, 0.04)];
  paintFairSky(u, { fog, haze, ...NOON, ...at });
  matchFog(fog, haze, at.day ?? 1);
  return { u, haze, fog };
}

describe('le ciel des beaux jours', () => {
  it('est profond en haut, pâle et presque blanc à l\'horizon', () => {
    const { u, haze } = skyAt();
    expect(light(u.skyTop.value)).toBeLessThan(light(haze) * 0.25);
    expect(haze.b / haze.r).toBeLessThan(1.5);
    expect(u.skyTop.value.b / u.skyTop.value.r).toBeGreaterThan(5);
  });

  it('se dore à l\'horizon le soir, et reste bleu en haut', () => {
    const { u, haze } = skyAt({ gold: 1 });
    expect(haze.r).toBeGreaterThan(haze.b);
    expect(u.skyTop.value.b).toBeGreaterThan(u.skyTop.value.r * 2);
  });

  it('ne change pas la couleur de la nuit', () => {
    const { haze, fog } = skyAt({ day: 0 });
    expect(haze.toArray()).toEqual([0.01, 0.02, 0.04]);
    expect(fog.color.toArray()).toEqual(haze.toArray());
  });
});

describe('l\'air des lointains', () => {
  it('a la couleur de l\'horizon à l\'écran, la courbe de tons comprise', () => {
    const { haze, fog } = skyAt();
    expect(fog.color.toArray()).toEqual(skyTone(haze.clone()).toArray());
  });

  it('commence après la cour, et s\'épaissit le matin', () => {
    expect(skyAt().fog.near).toBe(CLEAR_AIR.near);
    expect(CLEAR_AIR.near).toBeGreaterThan(20);
    expect(skyAt({ morning: 1 }).fog.far).toBeLessThan(skyAt().fog.far);
  });

  it('remplace la brume de three.js dans toutes les matières', () => {
    expect(THREE.ShaderChunk.fog_fragment).toBe(airFragment());
    // (le matin compris, la brume de beau temps se reconnaît à sa portée)
    const clearFrom = Number(airFragment().match(/fogFar > ([\d.]+)/)[1]);
    expect(skyAt({ morning: 1 }).fog.far).toBeGreaterThan(clearFrom);
  });
});

describe('la courbe de tons du ciel, en JS', () => {
  it('garde les gris gris et l\'ordre des clartés, sans dépasser le blanc', () => {
    const greys = [0.02, 0.1, 0.3, 0.7, 2].map((v) => skyTone(new THREE.Color(v, v, v)));
    greys.forEach((c, i) => {
      expect(Math.max(...c.toArray()) - Math.min(...c.toArray())).toBeLessThan(0.05);
      if (i) expect(light(c)).toBeGreaterThan(light(greys[i - 1]));
      expect(c.r).toBeLessThanOrEqual(1);
    });
  });
});
