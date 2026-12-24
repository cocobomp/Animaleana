import { describe, expect, it } from 'vitest';

import { PLACES } from '../src/sim/places.js';
import { dustPuffs } from '../src/sim/rideFeel.js';
import { beachProfile, beachShare, coastHeight, PAW_WADE, SEA_LEVEL, SHORE_GLSL, shoreX, WADE } from '../src/sim/shore.js';

const { arrival } = PLACES.bretagne;
const depth = (x, z, home) => SEA_LEVEL - coastHeight(0, x, z, home);

describe('le bord de mer', () => {
  it('la plage descend jusqu\'à l\'eau, puis le fond s\'enfonce, sans marche', () => {
    let last = beachProfile(-40);
    for (let s = -40; s <= 200; s += 0.5) {
      const h = beachProfile(s);
      expect(h).toBeLessThanOrEqual(last + 1e-9);
      expect(last - h).toBeLessThan(0.12); // (moins d'un quart de pente)
      last = h;
    }
    expect(beachProfile(0)).toBe(0);
    expect(beachProfile(-24)).toBe(-SEA_LEVEL);
  });

  it('on arrive en haut de la plage, face à la mer, à moins de trente mètres de l\'eau', () => {
    const { x, z, turn } = arrival;
    expect(beachShare(x, z)).toBeGreaterThan(0);
    const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
    let walked = 0;
    while (depth(x + dx * walked, z + dz * walked) < 0 && walked < 100) walked += 0.5;
    expect(walked).toBeGreaterThan(12);
    expect(walked).toBeLessThan(32);
    // rien entre la caméra (derrière la joueuse) et l'eau : le sol ne remonte jamais au-dessus de ses pieds
    for (let d = -7; d < walked; d += 0.5) expect(coastHeight(0, x + dx * d, z + dz * d)).toBeLessThan(coastHeight(0, x, z) + 0.6);
  });

  it('on patauge avant d\'être arrêté : une bande d\'eau de quelques mètres, plus étroite pour les petites bêtes', () => {
    const z = 10;
    const width = (wade) => {
      let w = 0;
      for (let x = shoreX(z); depth(x, z) < wade; x += 0.1) w += 0.1;
      return w;
    };
    expect(width(WADE)).toBeGreaterThan(6);
    expect(width(WADE)).toBeLessThan(16);
    expect(width(PAW_WADE)).toBeLessThan(2.5);
  });

  it('à la ferme, rien ne bouge à l\'ouest de x = 38, et aucune dune ne cache la mer', () => {
    for (let z = -120; z <= 120; z += 6) {
      for (let x = -40; x <= 38; x += 6) expect(coastHeight(0.7, x, z, true)).toBe(0.7);
      if (Math.abs(z) < 50) for (let x = 38; x <= 60; x += 2) expect(coastHeight(0, x, z, true)).toBeLessThanOrEqual(0.01);
    }
  });

  it('la carte graphique lit la même plage', () => {
    const body = /float beachRise\(float s\) \{([\s\S]*?)\n\}/.exec(SHORE_GLSL)[1].replace('float h', 'let h').replaceAll('clamp(', 'clamp(');
    const rise = new Function('s', 'clamp', body);
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    for (let s = -9; s <= 45; s += 0.7) expect(rise(s, clamp)).toBeCloseTo(beachProfile(s), 2);
  });
});

describe('dans l\'eau du bord', () => {
  it('chaque sabot éclabousse, même au pas, même sous la pluie', () => {
    expect(dustPuffs('walk', 'water')).toBeGreaterThan(0);
    expect(dustPuffs('gallop', 'water', true)).toBeGreaterThan(dustPuffs('trot', 'water'));
    expect(dustPuffs('idle', 'water')).toBe(0);
  });
});
