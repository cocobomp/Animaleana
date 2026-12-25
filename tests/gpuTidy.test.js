// Téléphone : la mémoire de la carte graphique rendue quand la scène ne s'en sert plus (src/game/gpuTidy.js).
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';

import { GpuTidy, releaseUnused, sceneNeeds } from '../src/game/gpuTidy.js';

/** Un faux rendu qui retient ce qui lui est envoyé, comme three.js : libéré par l'écouteur « dispose ». */
function fakeRenderer() {
  const sent = new Map();
  const send = (o) => {
    const drop = () => { sent.delete(o); o.removeEventListener('dispose', drop); };
    sent.set(o, {});
    o.addEventListener('dispose', drop);
  };
  return { sent, send, properties: { has: (o) => sent.has(o), get: () => ({}) } };
}

const block = (map) => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map }));

describe('ranger la carte graphique', () => {
  let renderer;
  let scene;
  let room;
  let game;
  beforeEach(() => {
    renderer = fakeRenderer();
    scene = new THREE.Scene();
    room = new THREE.Group();
    room.name = 'pièce';
    scene.add(room);
    game = {
      renderer, scene, world: { interiors: { vet: { model: { group: room }, isWarm: true } } }, interiors: { isClose: () => false },
      ui: {}, tripFlow: { active: false }, activities: { active: null },
    };
    game.tidy = new GpuTidy(game);
  });

  it('rend les images oubliées, garde celles qu\'on voit et les cibles de rendu', () => {
    const [seen, lost, target] = [new THREE.Texture(), new THREE.Texture(), new THREE.WebGLRenderTarget(4, 4).texture];
    for (const t of [seen, lost, target]) renderer.send(t);
    scene.add(block(seen));
    expect(releaseUnused(renderer, scene)).toBe(1);
    expect([seen, lost, target].map((t) => renderer.sent.has(t))).toEqual([true, false, true]);
  });

  it('une pièce fermée rend ses meubles ; un objet caché ailleurs (la nuit, la distance) garde les siens', () => {
    const [inRoom, asleep] = [new THREE.Texture(), new THREE.Texture()];
    const [chair, lamp] = [block(inRoom), block(asleep)];
    chair.visible = false;
    lamp.visible = false;
    room.add(chair);
    scene.add(lamp);
    for (const o of [inRoom, asleep, chair.geometry, lamp.geometry]) renderer.send(o);
    game.tidy.ask(1);
    game.tidy.update(2);
    expect(renderer.sent.has(inRoom)).toBe(false);
    expect(renderer.sent.has(chair.geometry)).toBe(false);
    expect(renderer.sent.has(asleep)).toBe(true);
    expect(renderer.sent.has(lamp.geometry)).toBe(true);
    expect(game.world.interiors.vet.isWarm).toBe(false);
  });

  it('attend la fin d\'un soin, et garde la pièce devant laquelle on se tient', () => {
    const map = new THREE.Texture();
    const chair = block(map);
    chair.visible = false;
    room.add(chair);
    renderer.send(map);
    game.ui.vxCover = 1;
    game.tidy.ask(1);
    game.tidy.update(5);
    expect(renderer.sent.has(map)).toBe(true);
    game.ui.vxCover = 0;
    game.interiors.isClose = () => true;
    game.tidy.update(5);
    expect(renderer.sent.has(map)).toBe(true);
    game.interiors.isClose = () => false;
    game.tidy.update(60);
    expect(renderer.sent.has(map)).toBe(false);
  });

  it('ne compte que les images lues par le programme prêt', () => {
    const [read, unread] = [new THREE.Texture(), new THREE.Texture()];
    const mesh = block(unread);
    scene.add(mesh);
    renderer.properties.get = () => ({ uniforms: { bakeMap: { value: read }, map: { value: unread } }, currentProgram: { getUniforms: () => ({ map: { bakeMap: {} } }) } });
    const { textures } = sceneNeeds(renderer, scene);
    expect([textures.has(read), textures.has(unread)]).toEqual([true, false]);
  });

  it('un programme encore en fabrication n\'est pas interrogé : toutes les images de sa matière restent', () => {
    const map = new THREE.Texture();
    scene.add(block(map));
    const getUniforms = () => { throw new Error('image figée'); };
    renderer.properties.get = () => ({ uniforms: {}, currentProgram: { isReady: () => false, getUniforms } });
    expect(sceneNeeds(renderer, scene).textures.has(map)).toBe(true);
  });
});
