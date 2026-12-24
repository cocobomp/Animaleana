// Le décor de chaque lieu de voyage : dans les quatre directions, quelque chose dit dans quel pays on est ; rien ne bloque
// les balises des balades ; et le tout reste léger.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { gfx } from '../src/game/gfx.js';
import { groundSample } from '../src/game/groundMask.js';
import { sectorOf } from '../src/game/models/country/sectorBatch.js';
import { edgeStoneSpots } from '../src/game/models/edgeStones.js';
import { mountainRelief, RANGES } from '../src/game/models/peaks.js';
import { addPlaceDecor } from '../src/game/models/placeDecor.js';
import { World } from '../src/game/World.js';
import { PLACE_IDS, PLACES } from '../src/sim/places.js';
import { fakeDocument } from './fixtures/careCtx.js';

const BUDGET = { calls: 60, triangles: 60000 };
const TALL = 1.9; // (m : ce qui se voit par-dessus l'herbe)
const FAR = 25; // (m : au-delà de la cour)
const BUILDING = 5; // (m : plus haut, c'est un bâtiment ; le portail du corral, deux poteaux et une traverse, monte à 4,5 m)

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

describe('la caméra derrière la joueuse', () => {
  it('passe au-dessus des obstacles bas, et aucun bâtiment n\'est dit bas', () => {
    expect(decorOf('japon').world.colliders.some((c) => c.small)).toBe(true); // (les rizières)
    const v = new THREE.Vector3();
    for (const id of PLACE_IDS) {
      const { world, group } = decorOf(id);
      const low = world.colliders.filter((c) => c.small);
      const over = [];
      group.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.userData.tall) return; // (tall : panaches et ailes)
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i += 3) {
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
          if (v.y > BUILDING && low.some((c) => Math.abs(v.x - c.x) < c.hw && Math.abs(v.z - c.z) < c.hd)) over.push([id, v.x, v.y, v.z]);
        }
      });
      expect(over.slice(0, 3)).toEqual([]);
    }
  });
});

describe('le décor par quart d\'horizon', () => {
  it('ce qui est dans le dos n\'est pas dessiné', () => {
    const camera = new THREE.PerspectiveCamera(60, 390 / 844, 0.3, 900);
    const { group } = decorOf('japon');
    const meshes = [];
    group.traverse((o) => o.isMesh && meshes.push(o));
    for (const turn of [0, 1, 2, 3]) {
      camera.position.set(0, 3, 8);
      camera.lookAt(Math.sin((turn * Math.PI) / 2) * 50, 2, 8 + Math.cos((turn * Math.PI) / 2) * 50);
      camera.updateMatrixWorld();
      const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      expect(meshes.filter((m) => view.intersectsObject(m)).length).toBeLessThan(meshes.length * 0.6);
    }
  });

  it('la cour reste d\'un seul bloc', () => {
    expect(sectorOf(3, -12)).toBe(4);
    expect([sectorOf(0, 80), sectorOf(80, 0), sectorOf(0, -80), sectorOf(-80, 0)]).toEqual([0, 1, 2, 3]);
  });
});

describe('l\'arrivée en voyage', () => {
  const FREE = 2.5; // (m : rien contre toi quand tu descends du van)
  const AHEAD = 0.27; // (rad : la moitié de ce que montre un téléphone tenu debout)

  it('chaque lieu a la sienne, sur une place libre', () => {
    for (const id of PLACE_IDS.filter((p) => p !== 'maison')) {
      const { arrival } = PLACES[id];
      expect(arrival, id).toBeTruthy();
      const { world } = decorOf(id);
      for (const c of world.colliders) {
        expect(Math.max(Math.abs(arrival.x - c.x) - c.hw, Math.abs(arrival.z - c.z) - c.hd), id).toBeGreaterThan(FREE);
      }
    }
  });

  it('en montagne, on arrive face au grand sommet du pays', () => {
    for (const { arrival, range } of PLACE_IDS.map((id) => PLACES[id]).filter((p) => p.range)) {
      const seen = RANGES[range].summits.some((s) => {
        const off = Math.atan2(s.x - arrival.x, s.z - arrival.z) - arrival.turn;
        return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < AHEAD;
      });
      expect(seen, range).toBe(true);
    }
  });
});

describe('la plaine des rizières', () => {
  it('est plate d\'un bout à l\'autre, et aucun arbre n\'y pousse', () => {
    const { x, z, hw, hd } = PLACES.japon.plain;
    const world = Object.assign(Object.create(World.prototype), { place: PLACES.japon });
    const { clearZones } = decorOf('japon').world;
    for (const [u, v] of [[0, 0], [-0.9, -0.6], [0.9, -0.6], [-0.9, 0.6], [0.9, 0.6]]) {
      const [px, pz] = [x + u * hw, z + v * hd];
      expect(Math.abs(world.heightAt(px, pz))).toBeLessThan(0.05);
      expect(clearZones.some((c) => Math.hypot(c.x - px, c.z - pz) < c.r)).toBe(true);
    }
  });
});

describe('les cailloux du bord des chemins', () => {
  it('sont à la lisière de l\'herbe et de la terre, jamais contre une porte', () => {
    const path = { x0: 0, z0: 0, x1: 0, z1: 40, isOpen: false };
    const world = {
      place: PLACES.maison, footprints: [], paths: [path], interactables: [{ x: 1.5, z: 20 }], heightAt: () => 0,
      groundParts: (x) => ({ yard: 0, apron: 0, path: Math.max(0, 1 - Math.abs(x) / 2), lane: Math.abs(x) }),
    };
    const spots = edgeStoneSpots(world, 40);
    expect(spots.length).toBeGreaterThan(20);
    for (const s of spots) {
      const { packed } = groundSample(world, s.x, s.z);
      expect(packed > 0.1 && packed < 0.7).toBe(true); // (ni sous les roues, ni en plein pré)
      expect(Math.hypot(s.x - 1.5, s.z - 20)).toBeGreaterThan(1.3);
    }
  });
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
