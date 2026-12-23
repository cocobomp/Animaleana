// La lumière renvoyée par le sol (src/game/groundLight.js) : jamais un vert franc, un blanc bleuté sur la neige.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { groundLight } from '../src/game/groundLight.js';

const GRASS = 0x6f9a44;
const spread = (c) => (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / Math.max(c.r, c.g, c.b);

describe('lumière renvoyée par le sol', () => {
  it('un pré renvoie une lumière bien moins verte que lui, aussi forte', () => {
    const grass = new THREE.Color(GRASS);
    const light = groundLight(new THREE.Color(), GRASS);
    expect(spread(light)).toBeLessThan(spread(grass) * 0.7);
    expect(light.g).toBeGreaterThan(light.b);
    expect(light.r * 0.2126 + light.g * 0.7152 + light.b * 0.0722).toBeCloseTo(grass.r * 0.2126 + grass.g * 0.7152 + grass.b * 0.0722, 2);
  });

  it('la neige renvoie un blanc à peine bleu, plus clair que le pré', () => {
    const snow = groundLight(new THREE.Color(), GRASS, 1);
    expect(spread(snow)).toBeLessThan(0.3);
    expect(snow.b).toBeGreaterThan(snow.r);
    expect(snow.g).toBeGreaterThan(groundLight(new THREE.Color(), GRASS).g);
  });

  it('une neige à moitié fondue est entre les deux ; hors bornes, elle est bornée', () => {
    const [bare, half, full] = [0, 0.5, 1].map((s) => groundLight(new THREE.Color(), GRASS, s).b);
    expect(half).toBeGreaterThan(bare);
    expect(half).toBeLessThan(full);
    expect(groundLight(new THREE.Color(), GRASS, 3).b).toBeCloseTo(full, 5);
  });
});
