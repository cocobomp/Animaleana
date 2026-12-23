// 🐄 Un troupeau traverse, cloches au cou : on s'arrête, elles passent sans se presser, le vacher salue.

import * as THREE from 'three';

import { createAnimal } from '../../sim/animal.js';
import { AnimalEntity } from '../AnimalEntity.js';
import { audio } from '../audio.js';
import { cowbell } from './townSounds.js';
import { ROADSIDE, RoadEvent } from './roadEvent.js';
import { Walker } from './walker.js';

// Du pré de droite (x négatif) à celui de gauche.
const HERD = [
  { breed: 'normande', x: -6.5, z: 0.2 },
  { breed: 'herens', x: -9.2, z: -0.7 },
  { breed: 'holstein', x: -11.8, z: 0.5 },
  { breed: 'herens', x: -14.5, z: -0.4 },
];
const HERDER = { character: 'homme3', x: -16.8, z: 0.7 };
const FAR_SIDE = 13; // (m) : elles s'arrêtent brouter là
const CLEAR_X = 2.4; // (m) : la dernière a quitté notre voie
const PACE = 1.35; // (m/s)
const BELL_EVERY = 0.42; // (s)
const COW_DAYS = 1600;
const BELL_AT = { y: -0.16, z: 0.02 };

function bellMesh() {
  const g = new THREE.Group();
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 18), new THREE.MeshStandardMaterial({ color: 0x6b2f22, roughness: 0.8 }));
  strap.rotation.x = 0.5;
  strap.scale.y = 1.25;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.15, 10), new THREE.MeshStandardMaterial({ color: 0xb98a3a, roughness: 0.35, metalness: 0.75 }));
  cup.position.set(0, -0.28, 0.1);
  g.add(strap, cup);
  return g;
}

export class CowCrossing extends RoadEvent {
  constructor(o) {
    super(o);
    this.stopGap = 4.8;
    this.view = { pos: [1.75, 2.3, -4.2], look: [-0.1, 0.8, 6], fov: 60 };
    this.cows = HERD.map((c, i) => this.addCow(c, i));
    this.herder = new Walker({ scene: this.group, world: ROADSIDE, character: HERDER.character, seed: 3 });
    this.herder.place(HERDER.x, HERDER.z, Math.PI / 2);
    this.herder.pace = PACE;
    this.bellIn = 0;
  }

  addCow({ breed, x, z }, i) {
    const data = createAnimal({ species: 'cow', breed, sex: 'f', ageDays: COW_DAYS, name: 'Meuh' });
    const e = new AnimalEntity(data, ROADSIDE, this.group);
    e.scripted = true;
    e.heading = Math.PI / 2;
    e.position.set(x, ROADSIDE.heightAt(x), z);
    e.pace = PACE * (0.94 + i * 0.03);
    const bell = bellMesh();
    bell.position.set(0, BELL_AT.y, BELL_AT.z);
    (e.model.leashPoint ?? e.model.head ?? e.model.root).add(bell);
    return e;
  }

  isBlocking() {
    return this.cows.some((e) => e.position.x < CLEAR_X) || this.herder.position.x < CLEAR_X;
  }

  play(dt) {
    this.ctx ??= { playerPos: new THREE.Vector3(0, 0, -30), night: false, entities: [], game: this.game };
    for (const e of this.cows) {
      const isIn = e.position.x < FAR_SIDE + e.position.z;
      e.speed += ((isIn ? e.pace : 0) - e.speed) * Math.min(1, dt * 2);
      e.position.x += e.speed * dt;
      e.position.y = ROADSIDE.heightAt(e.position.x);
      e.update(dt, this.ctx);
    }
    if (!this.herder.path.length && this.herder.position.x < 0) this.herder.walk([{ x: FAR_SIDE - 3, z: 1.4 }]);
    if (!this.hasWaved && this.herder.position.x > -1.5) {
      this.hasWaved = true;
      this.herder.wave(2.2);
    }
    this.herder.update(dt);
    this.ring(dt);
  }

  ring(dt) {
    this.bellIn -= dt;
    if (this.bellIn > 0 || this.ahead < -40) return;
    this.bellIn = BELL_EVERY * (0.6 + Math.random() * 0.9);
    cowbell(Math.floor(Math.random() * 4), 0.05 / (1 + Math.abs(this.ahead) / 40));
  }

  onHorn() {
    audio.animal('cow', 'neutral', 'road-cow');
  }

  dispose() {
    this.herder.dispose();
    for (const e of this.cows) e.dispose();
    super.dispose();
  }
}
