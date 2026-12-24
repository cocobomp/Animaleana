// La caméra autour de « Mon vrai animal » (src/game/petView/petOrbit.js) : il tourne sans changer de taille, on le voit toujours
// en entier, et rien ne s'emballe.
import { describe, expect, it } from 'vitest';

import { FOV, MAX_ZOOM, PetOrbit, turned } from '../src/game/petView/petOrbit.js';

/** Un animal long et étroit : 0,4 m de large, 1 m de haut, 1,6 m de long. */
const OUTLINE = [-0.2, 0.2].flatMap((x) => [0, 1].flatMap((y) => [-0.8, 0.8].map((z) => [x, y, z])));
const PHONE = 1.15;
const FRAME = 1 / 60;

const orbitOf = (o = {}) => {
  const orbit = new PetOrbit({ restYaw: 0.85, ...o });
  orbit.setOutline(OUTLINE);
  return orbit;
};
const run = (orbit, seconds) => { for (let t = 0; t < seconds; t += FRAME) orbit.step(FRAME); };
const minus = (a, b) => a.map((v, k) => v - b[k]);
const dot = (a, b) => a.reduce((sum, v, k) => sum + v * b[k], 0);
const norm = (a) => Math.sqrt(dot(a, a));

/** Le plus loin du centre de l'image qu'arrive un bord de l'animal (1 : le bord du cadre). */
function edge(orbit, aspect) {
  const { position, target } = orbit.camera(aspect);
  const ahead = minus(target, position).map((v) => v / norm(minus(target, position)));
  const right = [-ahead[2], 0, ahead[0]].map((v) => v / Math.hypot(ahead[0], ahead[2]));
  const up = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];
  const half = Math.tan((FOV * Math.PI) / 360);
  return Math.max(...OUTLINE.map((p) => {
    const to = minus(turned(p, orbit.yaw), position);
    const far = dot(to, ahead);
    return Math.max(Math.abs(dot(to, right)) / (far * half * aspect), Math.abs(dot(to, up)) / (far * half));
  }));
}

describe('tourner autour de lui', () => {
  it('on le voit en entier de tous les côtés, debout ou couché dans un cadre', () => {
    for (const aspect of [0.6, PHONE, 2.2]) {
      const orbit = orbitOf();
      for (let yaw = -3; yaw <= 3; yaw += 0.25) {
        orbit.yaw = yaw;
        expect(edge(orbit, aspect), `${aspect} ${yaw}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('il tourne sans grandir ni rapetisser', () => {
    const orbit = orbitOf();
    const far = [0, 0.8, 1.6, 3].map((yaw) => {
      orbit.yaw = yaw;
      return orbit.distance(PHONE);
    });
    expect(new Set(far).size).toBe(1);
  });

  it('le doigt le tourne tout de suite, sans le renverser', () => {
    const orbit = orbitOf();
    orbit.drag(0.4, 9);
    expect(orbit.yaw).toBeCloseTo(0.45);
    run(orbit, 2);
    expect(orbit.pitch).toBeGreaterThan(0.5);
    expect(orbit.pitch).toBeLessThan(1);
    orbit.drag(0, -99);
    run(orbit, 2);
    expect(orbit.pitch).toBeGreaterThan(-0.1);
  });

  it("lancé, il finit de tourner en douceur, et s'arrête", () => {
    const orbit = orbitOf();
    orbit.release(7);
    run(orbit, 3);
    const turn = Math.abs(orbit.yaw - 0.85);
    expect(turn).toBeGreaterThan(0.5);
    expect(turn).toBeLessThan(Math.PI / 1.5);
    expect(orbit.spin).toBe(0);
  });

  it("avec moins d'animations, il s'arrête net et se montre d'un coup", () => {
    const orbit = orbitOf({ isStill: true });
    orbit.release(7);
    orbit.step(FRAME);
    expect(orbit.yaw).toBeCloseTo(0.85);
    orbit.visit({ focus: [0, 0.9, 0.7], yaw: -0.7, zoom: 2 });
    orbit.step(FRAME);
    expect(orbit.yaw).toBeCloseTo(-0.7);
    expect(orbit.zoom).toBe(2);
  });
});

describe('aller voir une tache', () => {
  const EAR = [0.1, 0.95, 0.7];

  it("la tache arrive près du milieu de l'image, puis on revoit tout l'animal", () => {
    const orbit = orbitOf();
    orbit.visit({ focus: EAR, yaw: 0.7, pitch: 0.3, zoom: 2 });
    run(orbit, 2.5);
    const { target } = orbit.camera(PHONE);
    expect(norm(minus(target, turned(EAR, orbit.yaw)))).toBeLessThan(0.2);
    orbit.backOff();
    run(orbit, 2.5);
    expect(orbit.zoom).toBeCloseTo(1, 3);
    expect(orbit.focus).toBe(null);
    expect(edge(orbit, PHONE)).toBeLessThanOrEqual(1);
  });

  it('il y va par le plus court chemin, même après plusieurs tours', () => {
    const orbit = orbitOf();
    orbit.drag(-4 * Math.PI, 0);
    const from = orbit.yaw;
    orbit.visit({ focus: EAR, yaw: -0.7 });
    run(orbit, 3);
    expect(Math.abs(orbit.yaw - from)).toBeLessThanOrEqual(Math.PI);
    expect(Math.cos(orbit.yaw + 0.7)).toBeCloseTo(1, 4);
  });

  it("deux doigts s'en approchent, jamais trop", () => {
    const orbit = orbitOf();
    for (let i = 0; i < 20; i += 1) orbit.pinch(1.4, EAR);
    expect(orbit.zoom).toBe(MAX_ZOOM);
    for (let i = 0; i < 20; i += 1) orbit.pinch(0.5, null);
    expect(orbit.zoom).toBe(1);
  });

  it('il sait quel côté on regarde', () => {
    const orbit = orbitOf();
    expect(orbit.seenSide).toBe('left');
    orbit.yaw = -0.6;
    expect(orbit.seenSide).toBe('right');
    orbit.yaw = -0.6 + 2 * Math.PI;
    expect(orbit.seenSide).toBe('right');
  });
});
