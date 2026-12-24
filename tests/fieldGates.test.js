// Les murets et les clôtures des champs s'ouvrent là où passe une balade, et son chemin prend l'ouverture.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { gfx } from '../src/game/gfx.js';
import { GATE, openLine, rideLegs } from '../src/game/models/country/fieldGates.js';
import { sidesOf } from '../src/game/models/country/kit.js';
import { addPlaceDecor } from '../src/game/models/placeDecor.js';
import { OpenGround } from '../src/game/trail/openGround.js';
import { wayRound } from '../src/game/trail/wayRound.js';
import { PLACE_IDS, PLACES } from '../src/sim/places.js';
import { fakeDocument } from './fixtures/careCtx.js';

const WALL = [[-20, 0], [0, 0], [20, 0]];
const across = (x) => [{ x, z: -10 }, { x, z: 10 }];
const round = (v) => Math.round(v * 100) / 100;
const lengthOf = (run) => sidesOf(run).reduce((sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);

/** Les segments [a, b] et [c, d] ([x, z]) se croisent-ils ? */
function isCrossing([a, b], [c, d]) {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

describe('un muret des champs', () => {
  it('reste entier si personne n\'y passe', () => {
    expect(openLine(WALL, [[{ x: -30, z: -10 }, { x: -30, z: 10 }]])).toEqual({ runs: [WALL], ends: [] });
  });

  it('s\'ouvre là où l\'on passe, entre deux bords tournés vers le mur', () => {
    const { runs, ends } = openLine(WALL, [across(8)]);
    expect(runs.map((run) => run.map(([x]) => round(x)))).toEqual([[-20, 0, round(8 - GATE.half)], [round(8 + GATE.half), 20]]);
    expect(ends.map(({ x, side }) => [round(x), side])).toEqual([[round(8 - GATE.half), -1], [round(8 + GATE.half), 1]]);
  });

  it('n\'a qu\'une ouverture pour deux passages voisins, même autour d\'un coin', () => {
    const { runs } = openLine(WALL, [across(-3), across(5)]);
    expect(runs.length).toBe(2);
    expect(runs[0].at(-1)[0]).toBeCloseTo(1 - GATE.half);
  });

  it('commence plus loin si l\'on passe tout au bout', () => {
    const { runs, ends } = openLine(WALL, [across(-20)]);
    expect(runs).toEqual([[[-20 + GATE.half * 2, 0], [0, 0], [20, 0]]]);
    expect(ends.length).toBe(1);
  });
});

describe('les balades dans les champs', () => {
  beforeAll(() => {
    gfx.quality = 'low';
    fakeDocument();
  });

  for (const id of PLACE_IDS.filter((place) => !PLACES[place].near)) {
    it(`${id} : aucun chemin ne traverse un muret ni une clôture`, () => {
      const world = { place: PLACES[id], heightAt: () => 0, isWater: () => false, colliders: [], clearZones: [], decorTrees: [], interactables: [], fieldLines: [] };
      addPlaceDecor(world, new THREE.Group());
      const sides = world.fieldLines.flatMap(sidesOf);
      const { isFree } = new OpenGround(world);
      for (const [a, b] of rideLegs(PLACES[id])) {
        const way = sidesOf(wayRound(a, b, isFree).map(({ x, z }) => [x, z]));
        expect(sides.filter((side) => way.some((step) => isCrossing(step, side)))).toEqual([]);
      }
      for (const run of world.fieldLines.filter((line) => line.length > 1)) expect(lengthOf(run)).toBeGreaterThan(1);
    });
  }
});
