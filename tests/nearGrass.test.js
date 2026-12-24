// Le tapis de brins autour de la caméra (src/game/models/nearGrass.js) : ses mottes (sodPatch.js), celles que la caméra
// voit (sodTiles.js), la carte du pré (meadowMap.js) et ce qu'il partage avec le sol (groundEdge.js).
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { carpetReach, NO_CARPET } from '../src/game/groundEdge.js';
import { sodPatch } from '../src/game/models/sodPatch.js';
import { MAX_TILES, SodTiles } from '../src/game/models/sodTiles.js';
import { fakeDocument } from './fixtures/careCtx.js';

let nearGrass;
beforeAll(async () => {
  fakeDocument();
  ({ nearGrass } = await import('../src/game/models/nearGrass.js'));
});

/** Une caméra de jeu en (x, z), à height m du sol, qui regarde vers -z ; aspect : 0,46 au téléphone debout. */
function cameraAt(x, z, { height = 2.2, aspect = 0.46 } = {}) {
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 500);
  camera.position.set(x, height, z);
  camera.lookAt(x, height - 2, z - 7);
  camera.updateMatrixWorld();
  return camera;
}

const PLAIN_WORLD = { season: 'summer', heightAt: () => 0, meadowColor: (x, z, c) => c.setHex(0x62823c), grassShare: () => 1, builtBoxes: () => [] };
/** Les réglages que reçoit le shader d'un tapis. */
function uniformsOf(mesh) {
  const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  mesh.material.onBeforeCompile(sh);
  return sh.uniforms;
}
const bladesOf = (carpet) => carpet.mesh.children.reduce((n, { geometry: g }) => n + (g.instanceCount * g.drawRange.count) / g.userData.perBlade, 0);
const look = (carpet, camera) => carpet.mesh.children.forEach((m) => m.onBeforeRender(null, null, camera));

describe('une motte de pré', () => {
  const side = 1;
  const geo = sodPatch({ blades: 800, side, isPlain: true });

  it('ses brins sont entiers, sortent du sol et tiennent dans leur carré', () => {
    const { position, seat, own, normal } = geo.attributes;
    expect(position.count).toBe(800 * 3);
    for (const { array } of [position, seat, own, normal]) expect(array.every(Number.isFinite)).toBe(true);
    expect(seat.array.every((v) => Math.abs(v) <= side / 2)).toBe(true);
    for (let i = 0; i < position.count; i += 3) {
      expect(position.getY(i)).toBe(0);
      expect(position.getY(i + 2)).toBeGreaterThan(0.02);
      expect(position.getY(i + 2)).toBeLessThan(0.45);
      expect(normal.getY(i)).toBeGreaterThan(0.5); // (éclairé comme le sol)
    }
  });

  it('n\'en dessiner qu\'une part éclaircit le pré sans y faire de trous', () => {
    const cells = 4;
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      const cell = (v) => Math.min(cells - 1, Math.floor((v / side + 0.5) * cells));
      seen.add(cell(geo.attributes.seat.getX(i * 3)) * cells + cell(geo.attributes.seat.getY(i * 3)));
    }
    expect(seen.size).toBe(cells * cells);
  });
});

describe('les mottes dessinées', () => {
  const tiles = new SodTiles({ side: 1, heightAt: () => 0 });
  const places = () => Array.from({ length: tiles.count }, (_, k) => [...tiles.data.slice(k * 4, k * 4 + 2)].join());

  it('devant la caméra seulement, dans la limite du tableau du shader', () => {
    tiles.aim(cameraAt(0, 0), 0, 9);
    expect(tiles.count).toBeGreaterThan(10);
    expect(tiles.count).toBeLessThan(80);
    for (let k = 0; k < tiles.count; k++) expect(tiles.data[k * 4 + 1]).toBeLessThan(1);
    tiles.aim(cameraAt(0, 0, { aspect: 2.2 }), 0, 40);
    expect(tiles.count).toBe(MAX_TILES);
  });

  it('gardent leur place quand on avance : l\'herbe ne glisse pas sous les pieds', () => {
    tiles.aim(cameraAt(0, 0), 0, 9);
    const before = new Set(places());
    tiles.aim(cameraAt(0.1, -0.3), 0, 9);
    expect(places().filter((p) => before.has(p)).length / tiles.count).toBeGreaterThan(0.8);
  });
});

describe('tapis d\'herbe', () => {
  it('rien sur ce qui est construit ; relu quand la ferme change', () => {
    let built = false;
    const carpet = nearGrass({ ...PLAIN_WORLD, builtBoxes: () => (built ? [{ x: -149, z: -149, hw: 3, hd: 3 }] : []) }, 'low');
    const share = () => uniformsOf(carpet.mesh.children[0]).tMeadow.value.image.data[3];
    expect(share()).toBe(255);
    built = true;
    carpet.refresh();
    expect(share()).toBe(0);
    carpet.dispose();
  });

  it('le détail du décor règle le nombre de brins, jusqu\'au double ; à zéro, plus rien', () => {
    const carpet = nearGrass(PLAIN_WORLD, 'low');
    const camera = cameraAt(0, 0);
    const counts = [0.3, 0.6, 1, 2].map((k) => {
      carpet.setDetail(k);
      look(carpet, camera);
      return bladesOf(carpet);
    });
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
    expect(counts[3] / counts[2]).toBeCloseTo(2, 1);
    carpet.setDetail(0);
    expect(carpet.mesh.visible).toBe(false);
    carpet.dispose();
  });

  it('un écran large n\'a pas plus de brins à dessiner qu\'il n\'en faut', () => {
    const carpet = nearGrass(PLAIN_WORLD, 'low');
    look(carpet, cameraAt(0, 0, { aspect: 2.2 }));
    expect(bladesOf(carpet)).toBeLessThan(110000);
    carpet.dispose();
  });

  it('le sol n\'est à l\'ombre des brins que là où il y en a', () => {
    const carpet = nearGrass(PLAIN_WORLD, 'low');
    look(carpet, cameraAt(0, 0));
    expect(carpetReach.value.y).toBeGreaterThan(10);
    look(carpet, cameraAt(0, 0, { height: 40 }));
    expect(carpetReach.value.toArray()).toEqual(NO_CARPET);
    expect(bladesOf(carpet)).toBe(0);
    look(carpet, cameraAt(1, 0));
    carpet.dispose();
    expect(carpetReach.value.toArray()).toEqual(NO_CARPET);
  });
});
