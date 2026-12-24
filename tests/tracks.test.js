// Traces de pas : où elles se marquent, et jamais plus que prévu, en nombre comme en mémoire.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { GroundTracks } from '../src/game/groundTracks.js';
import { gfx } from '../src/game/gfx.js';
import { isTrodden, kickUp, printOn, snowDepth, TRACKS } from '../src/sim/tracks.js';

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
  it('en piétinant sur place, quelques traces, pas un rond noir ; en marchant, toutes', () => {
    const count = (steps) => {
      const last = [];
      return steps.filter((p) => !isTrodden(last, p)).length;
    };
    const round = Array.from({ length: 200 }, (_, i) => ({ x: Math.cos(i * 0.5) * 0.14, z: Math.sin(i * 0.5) * 0.14 }));
    expect(count(round)).toBeLessThan(8);
    const walk = Array.from({ length: 60 }, (_, i) => ({ x: i % 2 ? 0.1 : -0.1, z: i * 0.35 }));
    expect(count(walk)).toBe(60);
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

  it('rien de soulevé au pas ; plus au galop qu’au trot', () => {
    expect(kickUp('hoof', 'snow', 1.5)).toBe(0);
    expect(kickUp('hoof', 'snow', 8)).toBeGreaterThan(kickUp('hoof', 'snow', 3));
    expect(kickUp('paw', 'snow', 8)).toBe(0);
    expect(kickUp('cloven', 'sand', 1)).toBe(0);
    expect(kickUp('cloven', 'sand', 6)).toBeGreaterThan(0);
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
