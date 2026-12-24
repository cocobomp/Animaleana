// Un élève ou un visiteur à cheval : les pieds dans des étriers réglés à ses jambes, les rênes du mors à ses mains
// (src/game/models/otherRider.js). Avant, un enfant avait les pieds en l'air, et personne ne tenait rien.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { fakeDocument } from './fixtures/careCtx.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

const FRAME = 1 / 60;
const CHILD = 0.72;
/** La cheville au-dessus de la grille, chaussure comprise (m, pour un adulte), et ce qu'on laisse passer. */
const ANKLE = 0.077;
const SLOP = 0.02;

let gltf;
let M;
beforeAll(async () => {
  globalThis.document = fakeDocument();
  gltf = await loadRealHorseGltf();
  M = {
    ...(await import('../src/game/gearModels.js')),
    ...(await import('../src/game/models/avatarModel.js')),
    ...(await import('../src/game/models/horseReal.js')),
    ...(await import('../src/game/models/otherRider.js')),
    ...(await import('../src/sim/animal.js')),
    ...(await import('../src/sim/profile.js')),
  };
}, 120000);

/** Un cheval sellé et bridé, son cavalier dessus. */
function ridden({ breed, size, gear = { saddle: { item: 'saddle', color: 'brown' }, bridle: { item: 'bridle', color: 'brown' } } }) {
  const data = M.createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays: 900, seed: 77 });
  data.gear = gear;
  const model = M.buildRealHorseModel(data.look, data.breed, gltf);
  model.lockGaits();
  const scale = data.look.scale * M.growthScale(data);
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  const scaleGroup = new THREE.Group();
  scene.add(root.add(scaleGroup.add(model.root)));
  scaleGroup.scale.setScalar(scale);
  root.position.set(3, 0, -2);
  const horse = { model, root, scaleGroup, scale, data, speed: 0, gait: 0, phase: 0, gearGroup: M.buildGear(model, data.look, gear) };
  const avatar = M.buildAvatar(M.DEFAULT_AVATAR);
  avatar.root.scale.setScalar(size);
  const seat = new M.OtherRider(horse, avatar, scene);
  return { avatar, horse, scene, seat };
}

/** De la cheville à la grille de son étrier (m, repère du monde), pour chaque pied. */
function footGaps({ avatar, horse }) {
  horse.root.updateMatrixWorld(true);
  const { stirrups } = horse.gearGroup.userData.saddle;
  return avatar.ankles.map((ankle, i) => {
    const iron = stirrups.find((s) => s.side === (i ? -1 : 1));
    const tread = iron.iron.localToWorld(iron.tread.clone());
    return ankle.getWorldPosition(new THREE.Vector3()).distanceTo(tread);
  });
}

/** Les deux bouts d'une rêne (repère du monde). */
function reinEnds(mesh, strand) {
  const { position } = mesh.geometry.attributes;
  const points = position.count / 16;
  const at = (i) => {
    const o = strand * 4 * points + i * 2;
    return new THREE.Vector3().fromBufferAttribute(position, o).lerp(new THREE.Vector3().fromBufferAttribute(position, o + 1), 0.5);
  };
  return [at(0), at(points - 1)];
}

describe('un élève ou un visiteur à cheval', () => {
  it.each([['un enfant sur un poney', 'shetland', CHILD], ['un enfant sur un cheval', 'selle_francais', CHILD], ['un adulte', 'selle_francais', 1]])(
    '%s : les pieds dans les étriers, à l’arrêt et en route', (_, breed, size) => {
      const ride = ridden({ breed, size });
      ride.seat.step(FRAME);
      footGaps(ride).forEach((gap) => expect(Math.abs(gap - ANKLE * size)).toBeLessThan(SLOP));
      ride.horse.speed = 4;
      ride.horse.gait = 1;
      for (let i = 0; i < 40; i++) {
        ride.horse.phase += 0.2;
        ride.seat.step(FRAME);
        footGaps(ride).forEach((gap) => expect(Math.abs(gap - ANKLE * size)).toBeLessThan(SLOP));
      }
    });

  it('chaque rêne va du mors à la main du même côté', () => {
    const ride = ridden({ breed: 'selle_francais', size: 1 });
    ride.seat.step(FRAME);
    const { reins } = ride.horse.gearGroup.userData;
    [0, 1].forEach((strand) => {
      const [bit, hand] = reinEnds(ride.seat.reins, strand);
      expect(bit.distanceTo(reins.parent.localToWorld(reins.points[strand].clone()))).toBeLessThan(0.01);
      const side = reins.points[strand].x > 0 ? 0 : 1;
      expect(hand.distanceTo(ride.avatar.hands[side].getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.01);
    });
  });

  it('pour la photo, un bras levé, et la main gauche garde les deux rênes', () => {
    const ride = ridden({ breed: 'selle_francais', size: 1 });
    for (let i = 0; i < 30; i++) ride.seat.step(FRAME, { isCheering: true });
    const [left, right] = ride.avatar.hands.map((hand) => hand.getWorldPosition(new THREE.Vector3()));
    expect(right.y - left.y).toBeGreaterThan(0.5);
    [0, 1].forEach((strand) => expect(reinEnds(ride.seat.reins, strand)[1].distanceTo(left)).toBeLessThan(0.02));
  });

  it('tombé, il lâche les rênes ; remonté, il les reprend ; parti, il ne reste rien', () => {
    const ride = ridden({ breed: 'selle_francais', size: CHILD });
    ride.seat.step(FRAME);
    ride.seat.leave();
    expect(ride.seat.reins.visible).toBe(false);
    ride.seat.sit();
    ride.seat.step(FRAME);
    expect(ride.seat.reins.visible).toBe(true);
    ride.seat.dispose();
    expect(ride.scene.children).toEqual([ride.horse.root]);
    expect(ride.avatar.root.parent).toBeNull();
  });

  it('sans filet, pas de rênes', () => {
    const ride = ridden({ breed: 'selle_francais', size: 1, gear: { saddle: { item: 'saddle', color: 'brown' } } });
    ride.seat.step(FRAME);
    expect(ride.seat.reins).toBeNull();
  });
});
