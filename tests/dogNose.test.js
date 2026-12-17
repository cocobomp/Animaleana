import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { noseColor, paintNose } from '../src/game/models/dogNose.js';
import { reliefParams } from '../src/game/models/dogRelief.js';
import { dogBuild } from '../src/sim/dogLook.js';

const sphere = () => ({ s: new THREE.Vector4(0, 0.4, 0.5, 0.032), l: 0.3 });
const uniforms = () => ({ cNose: { value: new THREE.Vector4() }, cNoseC: { value: new THREE.Color() } });

describe('truffe peinte des chiens', () => {
  it('noire sur les robes claires ou noires, brune sur les robes chocolat', () => {
    const black = noseColor(0xd9b47a, 0);
    expect(noseColor(0x1a1716, 0)).toBe(black);
    expect(noseColor(0x5a3621, 0)).not.toBe(black);
  });

  it('plus petite sur les museaux courts et chez les chiots, sans garder la tache de la texture', () => {
    const paint = (opts) => {
      const u = uniforms();
      const s = sphere();
      paintNose(u, s, { keepNose: [0.032, 0.3], ringlets: 0, coat: 0xd9b47a, ...opts });
      expect(s.l).toBe(0);
      return u.cNose.value.w;
    };
    const adult = paint({});
    expect(paint({ snout: 0.28 })).toBeLessThan(adult * 0.8);
    expect(paint({ puppy: true })).toBeLessThan(adult);
  });
});

describe('relief du poil', () => {
  it('plus marqué sur le poil long, moindre sur le poil ras, le poil frisé et le modèle du jack', () => {
    const h = (breed, puppy = false) => reliefParams(dogBuild({ breed }, puppy))[0];
    expect(h('samoyede')).toBeGreaterThan(h('golden'));
    expect(h('golden')).toBeGreaterThan(h('dalmatien'));
    expect(h('caniche')).toBeLessThan(h('golden'));
    expect(h('jack_russell')).toBeLessThan(h('golden'));
  });

  it('poil ras du labrador lisse : à peine de relief et de creux (pas une couette ondulée)', () => {
    const [h, cavity] = reliefParams(dogBuild({ breed: 'labrador' }));
    const [hGolden, cavityGolden] = reliefParams(dogBuild({ breed: 'golden' }));
    expect(h).toBeLessThan(hGolden * 0.25);
    expect(cavity).toBeLessThan(cavityGolden * 0.5);
  });

  it('les chiots ont de grands yeux, les adultes non', () => {
    expect(dogBuild({ breed: 'labrador' }, true).eyeBig).toBeGreaterThan(0.2);
    expect(dogBuild({ breed: 'labrador' }).eyeBig).toBe(0);
  });
});
