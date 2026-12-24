// ⛅ Les nuages du ciel : la planche découpée, ce que chaque météo montre, l'ordre de dessin, un autre ciel chaque jour.
import fs from 'node:fs';

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import { CLOUD_SHEET, CLOUDS } from '../src/game/cloudAtlas.js';
import { createClouds, STARS_ORDER } from '../src/game/cloudSprites.js';
import { dullWeather, paintDullSky } from '../src/game/dullSky.js';

vi.mock('../src/game/textures.js', async (importOriginal) => ({ ...(await importOriginal()), terrainDetail: () => null }));

const color = (v) => ({ value: new THREE.Color(v, v, v) });
const skyUniforms = () => ({
  skyTop: color(0.2), skyLow: color(0.8), cloudLit: color(1), cloudShade: color(0.5), hazeColor: color(0.6),
  envTop: color(0.2), envLow: color(0.8), skyFall: { value: 4 }, hazeFall: { value: 13 },
  cloudTime: { value: 0 }, cloudCrowd: { value: 0.4 }, hazeAmount: { value: 0.1 }, sunPosition: { value: new THREE.Vector3(0, 1, 0) },
});
const NIGHT = { lit: new THREE.Color(0.14, 0.17, 0.26), shade: new THREE.Color(0.05, 0.06, 0.1) };
const brightness = (c) => c.r + c.g + c.b;

describe('la planche des nuages', () => {
  it('chaque nuage tient dans la planche, sans en toucher un autre', () => {
    const cells = Object.values(CLOUDS);
    for (const c of cells) {
      expect(c.u).toBeGreaterThanOrEqual(0);
      expect(c.v).toBeGreaterThanOrEqual(0);
      expect(c.u + c.w).toBeLessThanOrEqual(1);
      expect(c.v + c.h).toBeLessThanOrEqual(1);
    }
    for (const [i, a] of cells.entries()) {
      for (const b of cells.slice(i + 1)) {
        const apart = a.u + a.w <= b.u || b.u + b.w <= a.u || a.v + a.h <= b.v || b.v + b.h <= a.v;
        expect(apart).toBe(true);
      }
    }
  });

  it('existe en deux tailles : ordinateur et téléphone', () => {
    const size = (file) => fs.statSync(`public/textures/${file}`).size;
    expect(size('ciel-nuages-1024.webp')).toBeLessThan(size(CLOUD_SHEET));
    expect(size('ciel-nuages-1024.webp')).toBeLessThan(250_000); // (un téléphone la télécharge avant la ferme)
  });
});

describe('les nuages dans le ciel', () => {
  it('sont un seul objet, devant la lune et les étoiles, derrière tout le reste', () => {
    const { mesh } = createClouds(skyUniforms());
    expect(mesh.geometry.instanceCount).toBeGreaterThan(20);
    expect(mesh.renderOrder).toBeGreaterThan(STARS_ORDER);
    expect(mesh.renderOrder).toBeLessThan(0);
    expect(mesh.material.depthWrite).toBe(false);
  });

  it('suivent les réglages du ciel, sans copie', () => {
    const sky = skyUniforms();
    const { uniforms } = createClouds(sky).mesh.material;
    for (const name of ['cloudTime', 'cloudCrowd', 'cloudLit', 'cloudShade', 'hazeColor', 'sunPosition']) expect(uniforms[name]).toBe(sky[name]);
  });

  it('changent chaque jour, et restent les mêmes toute la journée', () => {
    const clouds = createClouds(skyUniforms());
    const { cloudTurn } = clouds.mesh.material.uniforms;
    clouds.startDay(3);
    const third = cloudTurn.value;
    clouds.startDay(4);
    expect(cloudTurn.value).not.toBeCloseTo(third, 1);
    clouds.startDay(3);
    expect(cloudTurn.value).toBe(third);
  });
});

describe('le ciel des mauvais jours', () => {
  it('l\'orage est plus sombre que la pluie, la pluie que la neige', () => {
    const skyOf = (weather) => {
      const u = skyUniforms();
      paintDullSky(u, weather, { fog: {}, day: 1, night: NIGHT });
      return brightness(u.skyTop.value) + brightness(u.cloudShade.value);
    };
    expect(skyOf('storm')).toBeLessThan(skyOf('rain'));
    expect(skyOf('rain')).toBeLessThan(skyOf('snow'));
    expect(dullWeather('storm').light).toBeLessThan(dullWeather('rain').light);
  });

  it('ne touche pas au beau temps', () => {
    for (const weather of ['clear', 'cloudy']) {
      const u = skyUniforms();
      paintDullSky(u, weather, { fog: {}, day: 1, night: NIGHT });
      expect(u.cloudCrowd.value).toBe(0.4);
      expect(dullWeather(weather)).toMatchObject({ haze: null, light: 1 });
    }
  });

  it('la nuit, les nuages prennent les couleurs de la nuit', () => {
    const u = skyUniforms();
    paintDullSky(u, 'rain', { fog: {}, day: 0, night: NIGHT });
    expect(u.cloudLit.value.equals(NIGHT.lit)).toBe(true);
  });

  it('sous la pluie, on devine encore les collines ; dans le brouillard, plus rien', () => {
    expect(dullWeather('rain').far).toBeGreaterThan(300);
    expect(dullWeather('fog').far).toBeLessThan(100);
  });
});
