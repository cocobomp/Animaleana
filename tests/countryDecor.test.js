// Le décor de chaque lieu de voyage : dans les quatre directions, quelque chose dit dans quel pays on est ; rien ne bloque
// les balises des balades ; et le tout reste léger.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { gfx } from '../src/game/gfx.js';
import { mountainRelief, RANGES } from '../src/game/models/peaks.js';
import { addPlaceDecor } from '../src/game/models/placeDecor.js';
import { PLACE_IDS, PLACES } from '../src/sim/places.js';
import { fakeDocument } from './fixtures/careCtx.js';

const BUDGET = { calls: 60, triangles: 60000 };
const TALL = 1.9; // (m : ce qui se voit par-dessus l'herbe)
const FAR = 25; // (m : au-delà de la cour)

/** Un monde plat, le strict nécessaire. */
function decorOf(id) {
  const world = { place: PLACES[id], heightAt: () => 0, colliders: [], clearZones: [], decorTrees: [], interactables: [] };
  const group = new THREE.Group();
  addPlaceDecor(world, group);
  group.updateMatrixWorld(true);
  return { world, group };
}

/** Les directions (0 nord, 1 est, 2 sud, 3 ouest) où un maillage, un arbre ou un panache dépasse de l'herbe, au loin. */
function sectorsOf(group, trees) {
  const seen = new Set();
  const v = new THREE.Vector3();
  const see = (x, z) => seen.add(Math.round(Math.atan2(x, -z) / (Math.PI / 2) + 4) % 4);
  for (const { spots } of trees) for (const { x, z } of spots) see(x, z);
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.tall > TALL) see(o.position.x, o.position.z);
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 5) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.y > TALL && Math.hypot(v.x, v.z) > FAR) see(v.x, v.z);
    }
  });
  return seen;
}

describe('le décor des pays', () => {
  beforeAll(() => {
    gfx.quality = 'low';
    fakeDocument();
  });

  for (const id of PLACE_IDS) {
    it(`${id} : un repère dans les quatre directions, léger, sans gêner les balades`, () => {
      const { world, group } = decorOf(id);
      const seen = sectorsOf(group, world.decorTrees);
      if (PLACES[id].sea) seen.add(1); // (à l'est, la mer et son phare : seaside.js)
      expect([...seen].sort()).toEqual([0, 1, 2, 3]);
      let [calls, triangles] = [0, 0];
      group.traverse((o) => {
        if (!o.isMesh) return;
        calls++;
        const g = o.geometry;
        triangles += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
      });
      expect(calls).toBeLessThan(BUDGET.calls);
      expect(triangles).toBeLessThan(BUDGET.triangles);
      for (const c of world.colliders) for (const v of [c.x, c.z, c.hw, c.hd]) expect(Number.isFinite(v)).toBe(true);
      // la cour, le gîte et les enclos restent libres
      for (const c of world.colliders) expect(Math.hypot(c.x, c.z) + Math.max(c.hw, c.hd)).toBeGreaterThan(26);
    });
  }
});

describe('les montagnes', () => {
  const at = (name) => mountainRelief(name, { r0: 200, reach: 550, seed: 3.3 });

  it('chaque chaîne a son sommet, bien plus haut que ses voisins', () => {
    for (const [name, { summits, chain }] of Object.entries(RANGES)) {
      const { heightAt } = at(name);
      const tops = summits.map((s) => heightAt(s.x, s.z));
      expect(Math.max(...tops), name).toBeGreaterThan(chain.height * 0.95);
    }
  });

  it('le pied des montagnes est bas : on voit les sommets depuis la cour', () => {
    for (const name of Object.keys(RANGES)) {
      const { heightAt } = at(name);
      for (let a = 0; a < 6.28; a += 0.1) expect(heightAt(Math.cos(a) * 204, Math.sin(a) * 204)).toBeLessThan(30);
    }
  });

  it('le glacier d\'Islande est au levant, les autres chaînes n\'en ont pas', () => {
    expect(at('iceland').iceAt(350, -30)).toBeGreaterThan(0.8);
    expect(at('iceland').iceAt(-350, 0)).toBe(0);
    expect(at('alps').iceAt(350, -30)).toBe(0);
  });
});
