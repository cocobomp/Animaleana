// Le mode photo (src/sim/photoMode.js) : focale, limites de la caméra, filtres, cadres, nom du fichier.
import { describe, it, expect } from 'vitest';
import {
  fovOf, zoomLens, LENS, clampCamera, REACH, filterCss, developPixels, FILTERS, cropOf, FRAMES, photoFileName,
} from '../src/sim/photoMode.js';

describe('objectif', () => {
  it('une longue focale serre le cadre, un grand-angle l\'ouvre', () => {
    expect(fovOf(35)).toBeCloseTo(37.8, 1);
    expect(fovOf(18)).toBeGreaterThan(fovOf(35));
    expect(fovOf(135)).toBeLessThan(11);
  });

  it('la molette reste entre les butées', () => {
    expect(zoomLens(35, -100)).toBe(LENS.max);
    expect(zoomLens(35, 100)).toBe(LENS.min);
    expect(zoomLens(35, -1)).toBeGreaterThan(35);
  });

  it('la caméra ne s\'éloigne pas trop et ne passe pas sous le sol', () => {
    const p = clampCamera({ x: 300, y: -5, z: 0 }, { x: 0, z: 0 }, () => 2);
    expect(p).toEqual({ x: REACH.far, y: 2 + REACH.low, z: 0 });
    expect(clampCamera({ x: 1, y: 3, z: 1 }, { x: 0, z: 0 }, () => 0)).toEqual({ x: 1, y: 3, z: 1 });
  });
});

describe('filtres', () => {
  const dev = (id, rgb) => [...developPixels(new Uint8ClampedArray([...rgb, 255]), id)];

  it('sans filtre, rien ne change', () => {
    expect(dev('none', [12, 130, 250])).toEqual([12, 130, 250, 255]);
    expect(filterCss('none')).toBe('none');
  });

  it('noir et blanc : les trois couleurs égales ; l\'opacité ne bouge pas', () => {
    const [r, g, b, a] = dev('mono', [200, 80, 40]);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(1);
    expect(a).toBe(255);
  });

  it('une heure dorée est plus chaude que l\'original', () => {
    const [r, , b] = dev('golden', [128, 128, 128]);
    expect(r).toBeGreaterThan(b + 10);
  });

  it('l\'aperçu et l\'image viennent des mêmes réglages', () => {
    for (const f of FILTERS) for (const [k, v] of f.steps) expect(filterCss(f.id)).toContain(`${k}(${v})`);
  });
});

describe('cadres et fichier', () => {
  it('chaque cadre tient dans l\'écran, au milieu', () => {
    for (const [w, h] of [[1280, 720], [390, 844]]) {
      for (const f of FRAMES) {
        const c = cropOf(f.id, w, h);
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x * 2 + c.w).toBeCloseTo(w);
        if (f.ratio) expect(c.w / c.h).toBeCloseTo(f.ratio);
      }
    }
  });

  it('un nom de fichier simple', () => {
    expect(photoFileName('Étoile d\'Or', new Date(2026, 11, 19, 9, 5, 7))).toBe('ferme-etoile-d-or-2026-12-19-090507.jpg');
    expect(photoFileName(null, new Date(2026, 0, 2, 3, 4, 5))).toBe('ferme-2026-01-02-030405.jpg');
  });
});
