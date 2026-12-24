// Un programme de robe par bête, sans les détails qu'elle n'a pas (src/game/models/coatTrim.js, coatFeatures.js).
import { describe, expect, it } from 'vitest';

import { catTrim, horseTrim, rabbitTrim } from '../src/game/models/coatFeatures.js';
import { coatTrimmer } from '../src/game/models/coatTrim.js';

const value = (v) => ({ value: v });
const SOURCE = 'uniform float cSpot;\nuniform float cPat;\nuniform vec4 cHair;\nif (cPat < 0.5) c = a; else if (cSpot > 0.0) c = cSpotC * cHair.x + cHair.y;';
const trimmer = coatTrimmer([['taches', 'cSpot'], ['poil', 'cHair.x', 'cHair.y']], [['motif', 'cPat']]);

describe('tri des détails de robe', () => {
  it('écrit 0.0 à la place d\'un détail absent, sans toucher aux déclarations ni aux noms plus longs', () => {
    const u = { cSpot: value(0), cPat: value(2), cHair: value({ x: 0, y: 0 }) };
    expect(trimmer.keyOf(u)).toBe('motif2');
    expect(trimmer.trim(SOURCE, u)).toBe('uniform float cSpot;\nuniform float cPat;\nuniform vec4 cHair;\nif (2.0 < 0.5) c = a; else if (0.0 > 0.0) c = cSpotC * 0.0 + 0.0;');
  });

  it('garde un détail porté, et un groupe entier dès qu\'un de ses réglages sert', () => {
    const u = { cSpot: value(0.4), cPat: value(0), cHair: value({ x: 0, y: 0.2 }) };
    expect(trimmer.keyOf(u)).toBe('motif0+taches+poil');
    expect(trimmer.trim(SOURCE, u)).toContain('if (cSpot > 0.0) c = cSpotC * cHair.x + cHair.y;');
  });

  it('deux bêtes au source différent n\'ont jamais la même clé', () => {
    const cats = [0, 1, 6].flatMap((pattern) => [0, 1].flatMap((curly) => [0, 3].map((white) => ({
      cPat: value(pattern), cHair: value({ x: 0, y: curly, z: 0, w: 0 }), cStub: value(0), cWhiteT: value(white),
    }))));
    const source = 'cPat cHair.x cHair.y cHair.z cHair.w cStub cWhiteT';
    const sources = new Map();
    for (const u of cats) sources.set(catTrim.keyOf(u), catTrim.trim(source, u));
    expect(sources.size).toBe(cats.length);
    expect(new Set(sources.values()).size).toBe(cats.length);
  });

  it('un cheval bai sans marque perd le gris, les taches et les balzanes ; un lapin garde son motif', () => {
    const none = ['hGrey', 'hDun', 'hRoan', 'hPinto', 'hLeopard', 'hBlanket', 'hMealy', 'hFlea', 'hFace', 'hSkinMot', 'hHoofStripe', 'hGold', 'hGoldDap'];
    const bay = { ...Object.fromEntries(none.map((k) => [k, value(0)])), hPoints: value(1), hSocks: value({ x: 0, y: 0, z: 0, w: 0 }) };
    expect(horseTrim.keyOf(bay)).toBe('pointes');
    expect(horseTrim.trim('hGrey + hSocks.z * hPoints', bay)).toBe('0.0 + 0.0 * hPoints');
    expect(rabbitTrim.keyOf({ cPat: value(3), cHair: value({ x: 0, y: 0, z: 0 }) })).toBe('motif3');
  });
});
