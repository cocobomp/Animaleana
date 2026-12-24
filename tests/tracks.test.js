// Traces de pas : où elles se marquent, et jamais plus que prévu, en nombre comme en mémoire.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { pushFootfall } from '../src/game/footfalls.js';
import { GroundTracks } from '../src/game/groundTracks.js';
import { gfx } from '../src/game/gfx.js';
import { rimLight, SHAPES, TRACK_FRAGMENT } from '../src/game/trackShapes.js';
import { kickUp, printOn, snowDepth, TRACKS } from '../src/sim/tracks.js';

const BYTES_MAX = 60_000;

function fakeGame() {
  const dust = [];
  return {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dayLight: 1, player: {}, interiors: {},
    world: { snowy: true, heightAt: () => 0, dirtAt: () => 0, sunDir: new THREE.Vector3(0.5, 0.5, 0) },
    rideFeel: { dust: { add: (p) => dust.push(p) } }, dust,
  };
}

afterEach(() => { delete globalThis.matchMedia; });

describe('le sol garde les traces', () => {
  it('tu pivotes au milieu du cercle pendant que des visiteurs passent : quelques traces, pas un rond noir', () => {
    const t = new GroundTracks(fakeGame());
    const placed = [];
    const add = t.add.bind(t);
    t.add = (kind, x, z, ...rest) => { placed.push(Math.hypot(x, z)); add(kind, x, z, ...rest); };
    for (let i = 0; i < 200; i++) {
      pushFootfall(Math.cos(i * 0.5) * 0.14, Math.sin(i * 0.5) * 0.14, i * 0.5, 1, 0);
      for (const x of [3, 5, 7]) pushFootfall(x, -20 + ((i * 0.35) % 40), 0, 1, 1.4);
      t.update(0.15, []);
    }
    expect(placed.filter((far) => far < 0.5).length).toBeLessThan(12);
    expect(placed.filter((far) => far > 2).length).toBeGreaterThan(400);
    t.dispose();
  });

  it('en marchant, tous ses pas se marquent', () => {
    const t = new GroundTracks(fakeGame());
    for (let i = 0; i < 60; i++) {
      pushFootfall(i % 2 ? 0.1 : -0.1, i * 0.35, 0, 1, 1.4);
      t.update(0.3, []);
    }
    expect(t.used).toBe(60);
    t.dispose();
  });

  it('un cheval qui pivote sur un sabot : une trace par sabot, pas un rond noir', () => {
    const t = new GroundTracks(fakeGame());
    const legs = [{ x: 0.2, z: 0.6 }, { x: -0.2, z: 0.6 }, { x: 0.2, z: -0.6 }, { x: -0.2, z: -0.6 }];
    const steps = { landed: [], legs: legs.map((l) => ({ ...l, yaw: 0 })) };
    const e = { root: { visible: true, position: new THREE.Vector3() }, position: { x: 0, z: 0 }, scale: 1.05, speed: 0.2, model: { steps } };
    for (let i = 0; i < 40; i++) {
      steps.landed.push(i % 4);
      steps.legs[i % 4].yaw = i * 0.1;
      steps.legs[i % 4].x += i % 8 < 4 ? 0.02 : -0.02;
      t.update(1 / 30, [e]);
    }
    expect(t.used).toBe(4);
    t.dispose();
  });

  it('neige, sable, terre un peu ; herbe et neige trop mince, non', () => {
    expect(printOn({ snow: 1, isSand: false, dirt: 0 }).surface).toBe('snow');
    expect(printOn({ snow: 0, isSand: true, dirt: 0 }).surface).toBe('sand');
    expect(printOn({ snow: 0, isSand: false, dirt: 1 }).strength).toBeLessThan(0.5);
    expect(printOn({ snow: 0.1, isSand: false, dirt: 0.2 }).surface).toBeNull();
    expect(snowDepth(1, 0)).toBe(1);
    expect(snowDepth(0.2, 0)).toBe(0);
  });

  it('la carrière sous la neige : une empreinte de neige, pas une tache brune ; une fois la neige fondue, le sable', () => {
    for (const snow of [0.3, 0.6, 1]) expect(printOn({ snow, isSand: true, dirt: 0 }).surface).toBe('snow');
    expect(printOn({ snow: 0.1, isSand: true, dirt: 0 }).surface).toBe('sand');
  });

  it('cour dégagée en hiver : le pas marque la terre, pas une neige qui n’y est plus (il y laissait un trou noir)', () => {
    const [cover, more] = [0.56, 0.31]; // (la cour de la ferme un matin de neige)
    const at = (packed) => printOn({ snow: snowDepth(cover, more, packed), isSand: false, dirt: 0.6 });
    expect(at(0).surface).toBe('snow');
    expect(at(0.8).surface).toBe('dirt');
    expect(at(0.8).strength).toBeLessThan(0.3);
  });

  it('rien de soulevé au pas ; plus au galop qu’au trot', () => {
    expect(kickUp('hoof', 'snow', 1.5)).toBe(0);
    expect(kickUp('hoof', 'snow', 8)).toBeGreaterThan(kickUp('hoof', 'snow', 3));
    expect(kickUp('paw', 'snow', 8)).toBe(0);
    expect(kickUp('cloven', 'sand', 1)).toBe(0);
    expect(kickUp('cloven', 'sand', 6)).toBeGreaterThan(0);
  });
});

describe('la forme et la lumière d’une trace', () => {
  const [, shoe] = SHAPES;
  const width = (shape, y) => {
    let n = 0;
    for (let x = -1; x <= 1; x += 0.01) if (shape(x, y) > 0.25) n += 0.01;
    return n;
  };

  it('une semelle d’un seul tenant, du talon à la pointe : pas un huit', () => {
    const widths = [];
    for (let y = -0.8; y <= 0.85; y += 0.05) widths.push(width(shoe, y));
    const [ball, waist] = [width(shoe, 0.35), width(shoe, -0.18)];
    expect(Math.min(...widths)).toBeGreaterThan(0.2);
    expect(waist / ball).toBeGreaterThan(0.6);
    expect(waist / ball).toBeLessThan(0.85);
  });

  it('chaque forme tient dans son carré : rien au bord', () => {
    for (const shape of SHAPES) for (let k = -1.15; k <= 1.15; k += 0.05) for (const [x, y] of [[1.15, k], [-1.15, k], [k, 1.15], [k, -1.15]]) expect(shape(x, y)).toBe(0);
  });

  it('elle assombrit comme elle éclaire : le sol × 2 fois sa couleur, 0,5 au neutre', () => {
    const t = new GroundTracks(fakeGame());
    expect(t.material.blendSrc).toBe(THREE.DstColorFactor);
    expect(t.material.blendDst).toBe(THREE.SrcColorFactor);
    expect(TRACK_FRAGMENT).toContain('0.5 + 0.5 * k');
    t.dispose();
  });

  it('la lumière rasante vient du soleil : plus forte quand il est bas, à peine sous un ciel bouché', () => {
    const at = (y, clear) => rimLight(new THREE.Vector3(0.6, y, 0), clear, new THREE.Vector2());
    expect(at(0.2, 1).x).toBeGreaterThan(at(0.9, 1).x);
    expect(at(0.2, 1).y).toBe(0);
    expect(at(0.5, 0).x).toBeGreaterThan(0);
    expect(at(0.5, 0).x).toBeLessThan(0.5 * at(0.5, 1).x);
  });
});

describe('GroundTracks', () => {
  for (const quality of ['low', 'high']) {
    it(`${quality} : un seul objet, un nombre fixe de traces et de mémoire`, () => {
      const was = gfx.quality;
      gfx.quality = quality;
      const game = fakeGame();
      const t = new GroundTracks(game);
      gfx.quality = was;
      const { attributes } = t.mesh.geometry;
      const sizes = () => Object.values(attributes).reduce((s, a) => s + a.array.byteLength, 0);
      const before = sizes();
      for (let i = 0; i < 3000; i++) t.add('hoof', Math.sin(i) * 5, Math.cos(i) * 5, i, 1, 0);
      expect(t.mesh.geometry.instanceCount).toBe(TRACKS[quality]);
      expect(sizes()).toBe(before);
      expect(before + t.material.uniforms.tShape.value.image.data.byteLength).toBeLessThan(BYTES_MAX);
      expect(game.scene.children).toHaveLength(1);
      t.clear();
      expect(t.mesh.geometry.instanceCount).toBe(1);
      expect(Math.max(...attributes.aGround.array)).toBe(0);
    });
  }

  it('rien au loin, rien sur l’herbe nue', () => {
    const game = fakeGame();
    const t = new GroundTracks(game);
    t.add('hoof', 80, 0, 0, 1);
    game.world.snowy = false;
    const snow = gfx.snow.value;
    gfx.snow.value = 0;
    t.add('hoof', 1, 60, 0, 1);
    gfx.snow.value = snow;
    expect(t.used).toBe(0);
  });

  it('vaches, moutons et chèvres marquent aussi leurs pas, à leur taille', () => {
    const sizes = {};
    for (const species of ['cow', 'sheep', 'goat']) {
      const game = fakeGame();
      const t = new GroundTracks(game);
      const plant = [null, null, null, null];
      const position = new THREE.Vector3(1, 0, 1);
      const e = { data: { species }, root: { visible: true, position }, position, heading: 0, scale: 1, speed: 0.6, model: { anim: { plant } } };
      t.update(0.1, [e]); // (posée depuis avant : rien de neuf)
      plant[0] = new THREE.Vector3(1.2, 0, 1.6);
      t.update(0.1, [e]);
      t.update(0.1, [e]);
      expect(t.used, species).toBe(1);
      sizes[species] = t.attrs[1].getZ(0);
    }
    expect(sizes.sheep).toBeLessThan(sizes.cow);
  });

  it('« Moins d’animations » : la trace reste, la neige soulevée non', () => {
    const game = fakeGame();
    const t = new GroundTracks(game);
    t.add('hoof', 1, 1, 0, 1, 7);
    const flying = game.dust.length;
    expect(flying).toBeGreaterThan(0);
    globalThis.matchMedia = () => ({ matches: true });
    t.add('hoof', 1, 2, 0, 1, 7);
    expect(game.dust).toHaveLength(flying);
    expect(t.used).toBe(2);
  });
});
