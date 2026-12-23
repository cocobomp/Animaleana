// Rythme de repos des ruminants : propre à chaque bête, sans dépendre du jour où elle est arrivée.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { animateRealCow, buildRealCowModel } from '../src/game/models/cowReal.js';
import { animateRealGoat, buildRealGoatModel } from '../src/game/models/goatReal.js';
import { animateRealSheep, buildRealSheepModel } from '../src/game/models/sheepReal.js';
import { createAnimal, growthScale } from '../src/sim/animal.js';
import { loadRealCowGltf } from './fixtures/realCowGltf.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';
import { loadRealSheepGltf } from './fixtures/realSheepGltf.js';
import { restSeedOf } from '../src/game/models/ruminantRest.js';

describe('rythme de repos', () => {
  it('stable pour un même identifiant', () => {
    expect(restSeedOf('mxzyon40abcdef')).toBe(restSeedOf('mxzyon40abcdef'));
  });

  it('réparti sur tout le cycle pour des bêtes arrivées le même jour', () => {
    const quarters = new Set(Array.from({ length: 40 }, (_, i) => Math.floor(restSeedOf(`mxzyon40${i}`) / (Math.PI / 2))));
    expect(quarters.size).toBe(4);
  });

  it('accepte un animal sans identifiant', () => {
    expect(Number.isFinite(restSeedOf(undefined))).toBe(true);
  });
});

describe('bête couchée que l\'on appelle', () => {
  const RESTING = 1.4; // (rythme de repos : couchée dès la première image)
  const ANIM = { sheep: animateRealSheep, goat: animateRealGoat, cow: animateRealCow };
  const BUILD = { sheep: buildRealSheepModel, goat: buildRealGoatModel, cow: buildRealCowModel };
  const gltf = {};
  beforeAll(async () => {
    gltf.sheep = await loadRealSheepGltf();
    gltf.goat = await loadRealGoatGltf();
    gltf.cow = await loadRealCowGltf();
  }, 120000);

  const restingEntity = (md, a) => {
    const root = new THREE.Group();
    const scale = a.look.scale * growthScale(a);
    const sized = new THREE.Group();
    sized.scale.setScalar(scale);
    sized.add(md.root);
    root.add(sized);
    root.updateMatrixWorld(true);
    return {
      model: md, root, scale, position: root.position, heading: 0, speed: 0, state: 'idle', time: 3, phase: 1.3, timer: 99,
      data: a, stage: 'adult', partner: null, target: new THREE.Vector3(), restSeed: RESTING,
    };
  };

  // (couchée, elle avançait et tournait pendant qu'elle se relevait : sabots traînés de 15 à 42 cm)
  it.each([['cow', 'holstein'], ['sheep', 'suffolk'], ['goat', 'alpine']])('%s %s couchée puis appelée : elle se relève sur place, puis part sans se recoucher', (sp, breed) => {
    const G = gltf[sp];
    const a = createAnimal({ species: sp, breed, sex: 'f', colorIndex: 0, ageDays: 80, seed: 7, rng: () => 0.42 });
    const md = BUILD[sp]({ ...a.look, sex: 'f' }, breed, G);
    const e = restingEntity(md, a);
    const dt = 1 / 30;
    const p = e.position;
    const step = () => { e.time += dt; ANIM[sp](e, dt, false); };
    for (let f = 0; f < 6 / dt; f++) step();
    expect(md.anim.posture).toBe('lie');
    e.state = 'walk';
    e.target.set(0, 0, -8);
    let movedLying = 0;
    let layDownAgain = false;
    let hasStood = false;
    for (let f = 0; f < 14 / dt; f++) {
      const isUp = md.anim.posture === 'stand' && !md.anim.trans;
      const x0 = p.x, z0 = p.z, h0 = e.heading;
      let diff = Math.atan2(e.target.x - p.x, e.target.z - p.z) - e.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const s = md.steer(diff, Math.hypot(e.target.x - p.x, e.target.z - p.z), e.speed, 1, dt);
      e.heading += s.turn;
      e.speed += (s.speed - e.speed) * Math.min(1, dt * 3);
      p.x += Math.sin(e.heading) * e.speed * dt;
      p.z += Math.cos(e.heading) * e.speed * dt;
      e.root.rotation.y = e.heading;
      e.root.updateMatrixWorld(true);
      if (!isUp) movedLying += Math.hypot(p.x - x0, p.z - z0) + Math.abs(e.heading - h0);
      if (hasStood && !isUp) layDownAgain = true;
      hasStood ||= isUp;
      step();
    }
    expect(movedLying).toBeLessThan(0.01);
    expect(hasStood).toBe(true);
    expect(layDownAgain).toBe(false);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(1);
    md.dispose?.();
  }, 120000);
});
