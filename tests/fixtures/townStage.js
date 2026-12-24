// 🏘️ Un jeu pour de faux, juste assez pour y poser la voiture, la rue et ses gens (townScene.test.js, townFolk.test.js).
import * as THREE from 'three';

import { AnimalEntity } from '../../src/game/AnimalEntity.js';
import { createAnimal } from '../../src/sim/animal.js';

export const STEP = 1 / 30; // (s)

export function fakeGame() {
  const scene = new THREE.Scene();
  const light = () => new THREE.Object3D();
  const world = {
    heightAt: () => 0, isWater: () => false, colliders: [], interactables: [], fences: [], group: new THREE.Group(), resolveCollisions() {}, insideBuilding: () => false,
    sky: light(), clouds: { mesh: light() }, hemi: light(), sun: Object.assign(light(), { target: light() }), moon: light(), stars: light(), updateSky: () => ({ day: 1 }), updateClouds() {}, structureHomes: new Map(),
  };
  const player = { root: new THREE.Object3D(), heading: 0, speed: 0, get position() { return this.root.position; } };
  return { scene, world, player, camera: new THREE.PerspectiveCamera(), season: 'summer', weather: 'clear', ui: {}, hour: 12, temperature: 20, profile: { clock: 720, settings: {} }, entities: new Map() };
}

export const petOf = (game, species, id, more = {}) => {
  const e = new AnimalEntity({ ...createAnimal({ species, sex: 'f', ageDays: 900, seed: 4, name: id, ...more }), id }, game.world, game.scene);
  game.entities.set(id, e);
  return e;
};
