import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { MARK_ZONES, addMark } from '../src/sim/ownMarks.js';
import { touchedMark, touchedZone } from '../src/game/models/markTouch.js';
import { GATES, markShape, measureSkin, zonesOf } from '../src/game/models/markZones.js';
import { makeMarkUniforms, setMarks } from '../src/game/models/ownMarks.js';

const BLACK = 0x1b1817;
const LAND = { midX: 0, hipZ: -0.3, shZ: 0.3, bellyY: 0.4, topY: 0.8, eye: [0.08, 1.02, 0.56] };

/** Huit coins d'une boîte, tous de la même partie du corps [oreille, queue, tête, membres]. */
const corners = ([x0, x1], [y0, y1], [z0, z1], parts) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => ({ p: [x, y, z], parts }))));

/** Une bête en boîtes : tronc, tête, oreilles, queue et quatre membres. */
function boxAnimal({ hasTail = true } = {}) {
  const legs = [-0.12, 0.08].flatMap((x) => [-0.32, 0.28].flatMap((z) => corners([x, x + 0.04], [0, 0.4], [z, z + 0.05], [0, 0, 0, 1])));
  const ears = [-0.11, 0.07].flatMap((x) => corners([x, x + 0.04], [1.1, 1.25], [0.42, 0.45], [1, 0, 1, 0]));
  const points = [
    ...corners([-0.18, 0.18], [0.4, 0.8], [-0.4, 0.4], [0, 0, 0, 0]),
    ...corners([-0.1, 0.1], [0.85, 1.12], [0.4, 0.75], [0, 0, 1, 0]),
    ...legs, ...ears,
    ...(hasTail ? corners([-0.02, 0.02], [0.5, 0.78], [-0.6, -0.41], [0, 1, 0, 0]) : []),
  ];
  const rest = new THREE.Float32BufferAttribute(points.flatMap((v) => v.p), 3);
  return measureSkin({ rest, partAt: (i) => points[i].parts, land: LAND });
}

const mark = (zone, side = 'both', size = 'm') => ({ zone, side, size, color: BLACK });
const isInside = (shape, p) => shape.r.reduce((sum, r, k) => sum + ((p[k] - shape.at[k]) / r) ** 2, 0) <= 1;

describe("les zones d'un animal", () => {
  it('donne une forme à chaque zone nommée', () => {
    const skin = boxAnimal();
    for (const zone of Object.keys(MARK_ZONES)) {
      const shape = markShape(skin, mark(zone));
      expect(shape, zone).not.toBeNull();
      expect([...shape.at, ...shape.r].every(Number.isFinite), zone).toBe(true);
      expect(Math.min(...shape.r), zone).toBeGreaterThan(0);
    }
  });

  it("met la droite et la gauche de l'animal du bon côté", () => {
    const skin = boxAnimal();
    expect(markShape(skin, mark('ear', 'left')).at[0]).toBeGreaterThan(0);
    expect(markShape(skin, mark('ear', 'right')).at[0]).toBeLessThan(0);
    expect(markShape(skin, mark('ear', 'both')).isMirrored).toBe(true);
    expect(markShape(skin, mark('back')).isMirrored).toBe(false);
  });

  it("l'œil est dans sa tache, et la tache s'arrête avant le milieu de la face", () => {
    const skin = boxAnimal();
    for (const size of ['s', 'm', 'l']) {
      const shape = markShape(skin, mark('eye', 'left', size));
      expect(isInside(shape, LAND.eye), size).toBe(true);
      expect(shape.at[0] - shape.r[0], size).toBeGreaterThan(-0.005);
    }
  });

  it('une chaussette part du sol, une petite tache de patte reste sur son côté dehors', () => {
    const skin = boxAnimal();
    const paw = markShape(skin, mark('forepaw', 'left'));
    expect(paw.at[1]).toBe(0);
    expect(paw.r[1]).toBeLessThan(0.2);
    expect(markShape(skin, mark('foreleg', 'left')).r[1]).toBeGreaterThan(0.3);
    const spot = markShape(skin, mark('foreleg', 'left', 's'));
    expect(spot.at[0] - spot.r[0]).toBeGreaterThan(0.08);
  });

  it("une tache plus grande couvre plus, et peint la partie du corps qu'elle nomme", () => {
    const skin = boxAnimal();
    for (const zone of ['ear', 'side', 'tail', 'muzzle', 'head']) {
      const [s, m, l] = ['s', 'm', 'l'].map((size) => markShape(skin, mark(zone, 'left', size)).r[1]);
      expect(s, zone).toBeLessThan(m);
      expect(m, zone).toBeLessThan(l);
    }
    expect(zonesOf(skin).tailTip.gate).toBe(GATES.tail);
    expect(zonesOf(skin).head.gate).toBe(GATES.headAndEars);
  });

  it('sans queue dans son maillage, la tache se pose au bout de la croupe', () => {
    const { tail } = zonesOf(boxAnimal({ hasTail: false }));
    expect(tail.gate).toBe(GATES.trunk);
    expect(tail.at[2]).toBeCloseTo(-0.4);
  });

  it('un point posé du doigt reste où le doigt était', () => {
    const skin = boxAnimal();
    const [placed] = addMark([], { ...mark('side', 'left'), at: [0.05, 0.1, -0.2] });
    const center = zonesOf(skin).side.at;
    const shape = markShape(skin, placed);
    expect(shape.at[1]).toBeCloseTo(center[1] + 0.1 * skin.length);
    expect(shape.at[2]).toBeCloseTo(center[2] - 0.2 * skin.length);
    expect(shape.r[0]).toBe(shape.r[1]);
  });
});

describe('les réglages envoyés au pelage', () => {
  const skin = boxAnimal();
  const set = (look, tone) => {
    const uniforms = makeMarkUniforms();
    setMarks(uniforms, look, () => skin, tone);
    return uniforms;
  };

  it("une bête sans marque ne demande ni mesure ni programme", () => {
    const uniforms = makeMarkUniforms();
    setMarks(uniforms, { coat: BLACK }, () => { throw new Error('peau mesurée pour rien'); });
    expect(uniforms.mMarks.value).toBe(0);
  });

  it("une liste vide prépare le programme sans rien peindre (l'écran où on les pose)", () => {
    const { value } = set({ marks: [] }).mMarks;
    expect(value).toBeGreaterThan(0);
    expect(Math.trunc(value)).toBe(0);
  });

  it('compte les marques, et marque celles des deux côtés', () => {
    const uniforms = set({ marks: [mark('ear', 'right'), mark('eye', 'both')] });
    expect(uniforms.mMarks.value).toBe(2);
    expect(uniforms.mAt.value[0].x).toBeLessThan(0);
    expect(uniforms.mAt.value[0].w).toBe(GATES.ear);
    expect(uniforms.mAt.value[1].w).toBe(-GATES.head);
  });

  it('un poil qui éclaircit reçoit des couleurs plus foncées, sauf les claires', () => {
    const red = (tone) => set({ marks: [{ ...mark('back'), color: 0xa4582b }] }, tone).mTint.value[0].x;
    const white = (tone) => set({ marks: [{ ...mark('back'), color: 0xf2ede4 }] }, tone).mTint.value[0].x;
    expect(red(0.7) / red(1)).toBeCloseTo(0.7);
    expect(white(0.7)).toBeCloseTo(white(1));
  });
});

describe('un doigt posé sur la peau', () => {
  const skin = boxAnimal();
  /** Un sommet de cette partie du corps, comme celui du triangle touché. */
  const vertexOf = (parts) => Array.from({ length: skin.rest.count }, (_, i) => i).find((i) => skin.partAt(i).join() === parts.join());
  const PARTS = { ear: [1, 0, 1, 0], tail: [0, 1, 0, 0], head: [0, 0, 1, 0], leg: [0, 0, 0, 1], trunk: [0, 0, 0, 0] };
  const touch = (part, [x, y, z]) => touchedZone(skin, { x, y, z }, vertexOf(PARTS[part]));

  it('dit la zone et le côté', () => {
    expect(touch('ear', [-0.09, 1.2, 0.44])).toMatchObject({ zone: 'ear', side: 'right' });
    expect(touch('trunk', [0.18, 0.62, 0])).toMatchObject({ zone: 'side', side: 'left' });
    expect(touch('trunk', [-0.05, 0.8, 0.02])).toMatchObject({ zone: 'back', side: 'both' });
    expect(touch('leg', [0.12, 0.02, 0.3])).toMatchObject({ zone: 'forepaw', side: 'left' });
  });

  it('la tache arrive exactement où le doigt était, à droite comme à gauche', () => {
    const touched = [['ear', [-0.09, 1.2, 0.44]], ['trunk', [0.18, 0.62, 0]], ['trunk', [-0.05, 0.8, 0.02]], ['trunk', [-0.18, 0.5, -0.3]], ['head', [0.03, 0.9, 0.75]], ['tail', [0, 0.6, -0.55]]];
    for (const [part, p] of touched) {
      const [placed] = addMark([], { ...touch(part, p), color: BLACK, size: 's' });
      markShape(skin, placed).at.forEach((v, k) => expect(v, `${p}`).toBeCloseTo(p[k], 2));
    }
  });

  it("ne dit rien sur une corne ou un sabot", () => {
    const horned = { ...skin, partAt: () => null };
    expect(touchedZone(horned, { x: 0, y: 1, z: 0.5 }, 0)).toBeNull();
  });
});
