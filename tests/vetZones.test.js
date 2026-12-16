// Les repères de l'examen vétérinaire en 3D (src/game/care/vetZones.js) : où poser chaque outil sur l'animal, quelle
// zone est sous le doigt, la tache blanche de la gencive qui redevient rose, et la marche (boiterie) de l'animal.
import { describe, it, expect } from 'vitest';
import {
  zoneSpots, pickZone, gumBlanch, gaitBob, walkLegs, ZONE_IDS, MIN_ZONE_R, frontAndHind,
} from '../src/game/care/vetZones.js';

const P = (x, y, z = 0) => ({ x, y, z });

/** Un cheval de profil (tête vers +x, on regarde depuis +z), en mètres. */
const horseMarks = () => ({
  nose: P(1.45, 1.1), muzzle: P(1.4, 1.05), head: P(1.25, 1.25), poll: P(1.05, 1.55),
  ears: [P(1.02, 1.68, -0.08), P(1.02, 1.68, 0.08)],
  withers: P(0.55, 1.6), back: P(0, 1.5), croup: P(-0.6, 1.55), chest: P(0.75, 1.15),
  belly: P(0, 0.85), body: P(0, 1.2), tail: P(-0.85, 1.45),
  hooves: [P(0.6, 0, -0.15), P(0.6, 0, 0.15), P(-0.65, 0, -0.15), P(-0.65, 0, 0.15)],
});

describe('les zones de l\'examen sur l\'animal en 3D', () => {
  it('donne un point pour chaque zone, avec un rayon', () => {
    const z = zoneSpots(horseMarks());
    for (const id of ZONE_IDS) {
      expect(z[id], id).toBeTruthy();
      expect(Number.isFinite(z[id].x + z[id].y + z[id].z)).toBe(true);
      expect(z[id].r).toBeGreaterThan(0);
    }
  });

  it('le cœur est devant le ventre, sous le dos et au-dessus du ventre', () => {
    const L = horseMarks();
    const z = zoneSpots(L);
    expect(z.heart.x).toBeGreaterThan(z.gut.x);
    expect(z.lungs.x).toBeGreaterThan(z.gut.x);
    for (const k of ['heart', 'lungs', 'gut']) {
      expect(z[k].y, k).toBeGreaterThan(L.belly.y);
      expect(z[k].y, k).toBeLessThan(L.withers.y);
    }
    // les poumons plus haut que le cœur
    expect(z.lungs.y).toBeGreaterThan(z.heart.y);
  });

  it('les pattes sont sous le ventre, celle de devant devant, côté caméra', () => {
    const L = horseMarks();
    const z = zoneSpots(L);
    expect(z.legFront.y).toBeLessThan(L.belly.y);
    expect(z.legHind.y).toBeLessThan(L.belly.y);
    expect(z.legFront.y).toBeGreaterThan(0);
    expect(z.legFront.x).toBeGreaterThan(L.body.x);
    expect(z.legHind.x).toBeLessThan(L.body.x);
    expect(z.legFront.z).toBeGreaterThan(0);
  });

  it('les zones de la tête sont sur la tête, l\'oreille côté caméra', () => {
    const L = horseMarks();
    const z = zoneSpots(L);
    for (const k of ['eye', 'ear', 'nose', 'mouth']) expect(z[k].x, k).toBeGreaterThan(L.withers.x);
    expect(z.ear.z).toBeGreaterThan(0);
    expect(z.eye.y).toBeGreaterThan(z.mouth.y);
    expect(z.nose.x).toBeGreaterThan(z.eye.x);
    // la température se prend sous la queue, tout derrière
    expect(z.rump.x).toBeLessThan(L.croup.x);
  });

  it('sans sabots ni oreilles (modèle incomplet) : des zones quand même', () => {
    const L = { ...horseMarks(), hooves: [], ears: [], nose: null };
    const z = zoneSpots(L);
    expect(z.legFront.x).toBeGreaterThan(z.legHind.x);
    expect(Number.isFinite(z.ear.y)).toBe(true);
    expect(Number.isFinite(z.nose.x)).toBe(true);
  });

  it('trie les sabots : devant / derrière, le plus près de nous', () => {
    const { front, hind } = frontAndHind(horseMarks().hooves, 0);
    expect(front.x).toBeGreaterThan(0);
    expect(hind.x).toBeLessThan(0);
    expect(front.z).toBeGreaterThan(0);
    expect(hind.z).toBeGreaterThan(0);
  });
});

describe('la zone sous le doigt', () => {
  const list = [{ id: 'heart', x: 100, y: 100, r: 30 }, { id: 'lungs', x: 140, y: 80, r: 30 }];

  it('prend la zone la plus proche, dans son rayon', () => {
    expect(pickZone(list, { x: 104, y: 102 })).toBe('heart');
    expect(pickZone(list, { x: 136, y: 82 })).toBe('lungs');
  });

  it('rien quand on touche loin de tout', () => {
    expect(pickZone(list, { x: 300, y: 300 })).toBe(null);
  });

  it('un petit rond sur l\'écran est agrandi pour le doigt d\'un enfant', () => {
    const tiny = [{ id: 'eye', x: 50, y: 50, r: 3 }];
    expect(pickZone(tiny, { x: 50 + MIN_ZONE_R - 2, y: 50 })).toBe('eye');
  });
});

describe('la gencive appuyée redevient rose', () => {
  it('toute blanche au moment où on lâche, rose après le temps de recoloration', () => {
    expect(gumBlanch(0, 1.5)).toBeCloseTo(1);
    expect(gumBlanch(1.5, 1.5)).toBeCloseTo(0);
    expect(gumBlanch(5, 1.5)).toBe(0);
  });

  it('pâlit en douceur (jamais une ligne droite) et plus lentement si la recoloration est lente', () => {
    const quarter = gumBlanch(0.375, 1.5);
    expect(quarter).toBeGreaterThan(0.75);
    expect(quarter).toBeLessThan(1);
    expect(quarter).not.toBeCloseTo(0.75, 2);
    expect(gumBlanch(1.5, 3.2)).toBeGreaterThan(gumBlanch(1.5, 1.2));
  });
});

describe('la marche', () => {
  it('aller, retour, puis sa place', () => {
    const legs = walkLegs(0, 2);
    expect(legs.length).toBe(3);
    expect(legs[0].to).toBeGreaterThan(0);
    expect(legs[1].to).toBeLessThan(0);
    expect(legs[2].to).toBe(0);
    expect(legs[0].dir).toBe(1);
    expect(legs[1].dir).toBe(-1);
  });

  it('un animal qui va bien : la tête bouge à peine, régulièrement', () => {
    for (let k = 0; k < 20; k++) {
      const b = gaitBob(k * 0.37, null);
      expect(Math.abs(b.head)).toBeLessThan(0.05);
      expect(b.hip).toBe(0);
    }
  });

  it('boiterie devant : la tête plonge fort sur un pas sur deux ; derrière : la hanche monte', () => {
    const front = [];
    const hind = [];
    for (let k = 0; k < 64; k++) {
      front.push(gaitBob((k / 64) * Math.PI * 2, 'front').head);
      hind.push(gaitBob((k / 64) * Math.PI * 2, 'hind').hip);
    }
    expect(Math.max(...front.map(Math.abs))).toBeGreaterThan(0.12);
    expect(Math.max(...hind)).toBeGreaterThan(0.5);
  });
});
