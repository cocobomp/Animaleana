// Le corps vivant des personnages (avatarIdle, avatarStance, avatarStride, avatarMomentum, avatarSeat, avatarHairChain) :
// debout, le poids sur une jambe ; en marchant, bassin et épaules opposés ; un élan au départ et à l'arrêt ; aucun angle
// ne claque ; à cheval, le buste absorbe ; les cheveux suivent avec retard et reviennent à leur place.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { chainGeometry, hairBones, hairChainOf, newHairChain, swingHair } from '../src/game/models/avatarHairChain.js';
import { animateAvatarWalk, buildAvatar, stridePhase, updateAvatarLife } from '../src/game/models/avatarModel.js';
import { followHorse, rideAlong } from '../src/game/models/avatarRider.js';
import { seatMotion } from '../src/game/models/avatarSeat.js';
import { keepShop, standAt } from '../src/game/models/avatarSeller.js';

gfx.quality = 'low'; // (la qualité haute peint un relief sur une toile de navigateur)
// (une toile qui ne dessine rien, pour le visage)
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = globalThis.document ?? { createElement: () => ({ getContext: () => ctx2d, style: {}, width: 0, height: 0 }) };
const LOOK = { skin: 0xe8b796, hair: 0x3b2a20, hairStyle: 'short', top: 0x3f7cc4, bottom: 0x2b3550, shoes: 0x3b2a1e };
const DT = 1 / 60;

/** Un personnage sans monde ; step(vitesse) avance d'une image. */
function walker(seed = 5) {
  const a = buildAvatar({ ...LOOK }, seed);
  const w = { a, speed: 0, phase: 0, heading: 0 };
  w.step = (want, options = {}) => {
    w.speed += (want - w.speed) * Math.min(1, DT * 8);
    a.root.position.x += Math.sin(w.heading) * w.speed * DT;
    a.root.position.z += Math.cos(w.heading) * w.speed * DT;
    a.root.rotation.y = w.heading;
    w.phase += stridePhase(w.speed, DT);
    animateAvatarWalk(a, w.phase, w.speed);
    updateAvatarLife(a, DT, { speed: w.speed, noGestures: true, ...options });
  };
  w.run = (want, seconds, options) => { for (let t = 0; t < seconds; t += DT) w.step(want, options); };
  return w;
}

describe('debout', () => {
  it('le poids est sur une jambe : hanche haute de ce côté, bassin au-dessus de ce pied, épaules de l\'autre', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { a, run } = walker(seed);
      run(0, 3);
      const side = a.stance.load === 0 ? 1 : -1;
      expect(a.hips.roll * side).toBeGreaterThan(0.05);
      expect(a.torso.rotation.z * side).toBeLessThan(-0.02);
      const [l, r] = a.gait.feet;
      expect((a.hips.x - (l.lx + r.lx) / 2) * side).toBeGreaterThan(0.02);
      expect(a.arms[0].rotation.z).toBeGreaterThan(0.06); // bras écartés du corps
      expect(a.arms[1].rotation.z).toBeLessThan(-0.06);
      // (la jambe qui porte est presque droite, l'autre se repose, genou plié)
      expect(a.knees[a.stance.load].rotation.x).toBeLessThan(0.24);
      expect(a.knees[1 - a.stance.load].rotation.x).toBeGreaterThan(a.knees[a.stance.load].rotation.x + 0.1);
    }
  });

  it('le poids change de jambe de temps en temps, sans faire glisser le pied posé', () => {
    const { a, step } = walker(7);
    const loads = new Set();
    let last = null;
    for (let i = 0; i < 40 / DT; i++) {
      step(0);
      loads.add(a.stance.load);
      // (un des deux pieds au moins est immobile : on ne glisse pas sur place)
      const now = a.gait.feet.map((f) => [f.lx, f.lz]);
      if (last) expect(Math.min(...now.map(([x, z], k) => Math.hypot(x - last[k][0], z - last[k][1])))).toBeLessThan(1e-4);
      last = now;
    }
    expect(loads.size).toBe(2);
  });

  it('avec les animations réduites, il ne change pas de jambe et respire toujours', () => {
    gfx.calm = true;
    try {
      const { a, step } = walker(7);
      const loads = new Set();
      const depth = [];
      for (let i = 0; i < 30 / DT; i++) {
        step(0);
        loads.add(a.stance.load);
        depth.push(a.chest.scale.z);
      }
      expect(loads.size).toBe(1);
      expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(0.02);
    } finally {
      gfx.calm = false;
    }
  });
});

describe('marcher et courir', () => {
  it('bassin et épaules tournent en sens contraire, la tête reste stable', () => {
    for (const speed of [1.3, 3.2, 6.2]) {
      const { a, run, step } = walker();
      run(speed, 2);
      let opposed = 0;
      let head = 0;
      for (let i = 0; i < 60; i++) {
        step(speed);
        opposed += a.hips.yaw * a.torso.rotation.y;
        head = Math.max(head, Math.abs(a.torso.rotation.z + a.head.rotation.z));
      }
      expect(opposed).toBeLessThan(0);
      expect(head).toBeLessThan(0.05);
    }
  });

  it('il se penche en partant, se redresse en freinant, puis tout s\'éteint', () => {
    const { a, step, run } = walker();
    run(0, 1);
    let ahead = 0;
    for (let i = 0; i < 40; i++) {
      step(3.2);
      ahead = Math.max(ahead, a.gait.mom.pitch);
    }
    expect(ahead).toBeGreaterThan(0.05);
    run(3.2, 2);
    expect(Math.abs(a.gait.mom.pitch)).toBeLessThan(0.02);
    let back = 0;
    for (let i = 0; i < 40; i++) {
      step(0);
      back = Math.min(back, a.gait.mom.pitch);
    }
    expect(back).toBeLessThan(-0.04);
    run(0, 3);
    expect(Math.abs(a.gait.mom.pitch)).toBeLessThan(0.005);
  });

  it('dans un virage, le corps s\'incline vers l\'intérieur', () => {
    const w = walker();
    w.run(6.2, 1.5);
    for (let i = 0; i < 40; i++) {
      w.heading += 1.6 * DT; // (vers sa gauche)
      w.step(6.2);
    }
    expect(w.a.gait.mom.lean).toBeGreaterThan(0.1);
    expect(w.a.torso.rotation.z).toBeLessThan(-0.05); // (la tête va vers sa gauche, +X)
  });

  it('aucun angle ne claque : du repos à la course, à l\'arrêt et au virage', () => {
    const w = walker(3);
    const joints = [w.a.torso, w.a.head, ...w.a.arms, ...w.a.elbows, ...w.a.legs, ...w.a.knees];
    let last = null;
    let worst = 0;
    const go = (speed, seconds, turn = 0) => {
      for (let t = 0; t < seconds; t += DT) {
        w.heading += turn * DT;
        w.step(speed);
        const now = joints.map((j) => j.quaternion.clone());
        if (last) now.forEach((q, i) => { worst = Math.max(worst, q.angleTo(last[i])); });
        last = now;
      }
    };
    go(0, 2);
    go(3.2, 1.5);
    go(6.2, 1.5, 0.8);
    go(0, 2.5);
    go(1.3, 1.5);
    // (le genou d'une coureuse passe à 15 rad/s : 0,25 rad par image)
    expect(worst).toBeLessThan(0.4);
  });

  it('un vrai pied, plus haut que celui du squelette : la semelle est sur le sol, pas dedans', () => {
    const { a, run } = walker();
    a.foot = { heel: -0.045, ball: 0.115, ankle: 0.091 };
    run(0, 3);
    a.root.updateMatrixWorld(true);
    for (const ankle of a.ankles) expect(ankle.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(0.091, 2);
  });
});

describe('à cheval', () => {
  it('le bassin suit le dos du cheval et le buste en rend une partie', () => {
    for (const [gait, posting] of [[0, true], [1, false], [2, true]]) {
      let roll = 0;
      let still = 0;
      for (let p = 0; p < Math.PI * 2; p += 0.1) {
        const s = seatMotion(gait, p, posting);
        roll = Math.max(roll, Math.abs(s.roll));
        expect(s.torsoRoll * s.roll).toBeLessThanOrEqual(0);
        expect(s.torsoYaw * s.yaw).toBeLessThanOrEqual(0);
        still = Math.max(still, Math.abs(s.roll + s.torsoRoll));
      }
      expect(roll).toBeGreaterThan(0.01);
      expect(still).toBeLessThan(roll);
    }
  });
});

describe('les autres humains', () => {
  it('le vendeur attend à sa place, les pieds au sol, et tourne la tête vers le joueur qui entre', () => {
    const FLOOR = 0.14;
    const a = buildAvatar({ ...LOOK }, 3);
    const spot = standAt(a, [4, FLOOR, 1], -Math.PI / 2); // (il regarde vers -x)
    spot.updateMatrixWorld(true);
    const looks = (player) => {
      for (let i = 0; i < 90; i++) {
        keepShop(a, DT, player);
        spot.updateMatrixWorld(true);
      }
      return a.head.rotation.y;
    };
    const ahead = looks(null);
    expect(spot.position.toArray()).toEqual([4, FLOOR, 1]);
    for (const f of a.gait.feet) expect(f.ly).toBeLessThan(0.12);
    const ankle = a.ankles[a.stance.load].getWorldPosition(new THREE.Vector3());
    expect(ankle.y).toBeGreaterThan(FLOOR + 0.03);
    expect(ankle.y).toBeLessThan(FLOOR + 0.12);
    // (un joueur vers +z est à sa gauche)
    expect(looks({ x: 2, y: FLOOR, z: 4 })).toBeGreaterThan(ahead + 0.15);
    expect(looks({ x: 2, y: FLOOR, z: -2 })).toBeLessThan(ahead - 0.15);
  });

  it('le cavalier d\'un autre cheval suit la foulée de ce cheval', () => {
    const ride = { gait: 0, phase: 0 };
    followHorse(ride, { speed: 3, gait: 1, phase: 2.5, model: {} });
    expect(ride).toEqual({ gait: 1, phase: 2.5, speed: 3 });
    // (un cheval sans allure propre : la foulée comptée par la balade reste)
    followHorse(ride, { speed: 0, gait: undefined, phase: 9, model: {} });
    expect(ride).toEqual({ gait: 1, phase: 2.5, speed: 0 });
  });

  it('il monte, descend et avance avec le dos de ce cheval', () => {
    const [root, scaleGroup, body] = [0, 0, 0].map(() => new THREE.Group());
    root.add(scaleGroup);
    scaleGroup.add(body);
    scaleGroup.scale.setScalar(1.1);
    body.position.y = 1.2;
    const horse = { speed: 5, gait: 2, phase: 0, root, model: { body } };
    const ride = { seatY: 0.6, seatZ: -0.06, bob: 0 };
    followHorse(ride, horse);
    expect(ride.bob).toBeCloseTo(0, 6);
    expect(ride.seatZ).toBeCloseTo(-0.06, 6);
    body.position.set(0, 1.1, 0.05);
    followHorse(ride, horse);
    expect(ride.bob).toBeCloseTo(-0.11, 6);
    expect(ride.seatZ).toBeCloseTo(-0.005, 6);
  });

  it('il ferme ses mains sur les rênes et reste assis au-dessus de la selle', () => {
    const a = buildAvatar({ ...LOOK }, 3);
    const ride = { gait: 0, phase: 0, bob: 0, posting: true, seatY: 0.6, seatZ: -0.06, reinsY: 1.02, reinsZ: 0.36, footX: 0.3, footY: 0.35, footZ: 0.1, kneeOut: 0.5 };
    const horse = { speed: 1.5, gait: 0, phase: 0, model: {} };
    for (let i = 0; i < 90; i++) {
      horse.phase += 0.1;
      rideAlong(a, ride, horse, DT);
    }
    expect(Math.min(...a.life.grip)).toBeGreaterThan(0.5);
    expect(a.root.position.y).toBeCloseTo(0.6, 1);
  });
});

describe('les cheveux', () => {
  /** Une tête et un buste sans rien d'autre, avec une queue de cheval. */
  function tail() {
    const def = hairChainOf('ado_fille1');
    const g = (parent, y) => {
      const o = new THREE.Group();
      o.position.y = y;
      parent?.add(o);
      return o;
    };
    const root = g(null, 0);
    const torso = g(root, 0.82);
    const head = g(torso, 0.7);
    const bone = new THREE.Bone();
    head.add(bone);
    root.updateMatrixWorld(true);
    const rest = head.matrixWorld.clone();
    const { bones, inverses } = hairBones(def, bone, rest, rest.clone().invert());
    const hair = newHairChain(def, bones, { bone: rest, group: rest });
    root.updateMatrixWorld(true);
    const lod = { levels: [{}], getCurrentLevel: () => 0 };
    const a = { root, torso, head, body: { hair, lod }, gait: { v: 0, phase: 0 } };
    const tip = () => {
      root.updateMatrixWorld(true);
      return root.worldToLocal(new THREE.Vector3(...def.joints[3]).sub(new THREE.Vector3(...def.joints[2])).applyMatrix4(bones[2].matrixWorld));
    };
    const move = (speed, seconds) => {
      for (let t = 0; t < seconds; t += DT) {
        root.position.z += speed * DT;
        root.updateMatrixWorld(true);
        swingHair(a, DT);
      }
    };
    return { a, def, bones, inverses, tip, move };
  }

  it('au repos, ils ne bougent pas du modèle', () => {
    const { def, tip, move, bones, inverses } = tail();
    move(0, 0.5);
    expect(tip().distanceTo(new THREE.Vector3(...def.joints[3]))).toBeLessThan(1e-4);
    bones.forEach((b, i) => {
      const m = b.matrixWorld.clone().multiply(inverses[i]);
      expect(new THREE.Vector3(0, 1.3, -0.2).applyMatrix4(m).distanceTo(new THREE.Vector3(0, 1.3, -0.2))).toBeLessThan(1e-4);
    });
  });

  it('ils restent en arrière au départ, volent en courant, passent devant leur place à l\'arrêt, puis se calment', () => {
    const { def, tip, move } = tail();
    const rest = def.joints[3][2];
    move(0, 0.5);
    move(6, 0.1);
    expect(tip().z).toBeLessThan(rest - 0.04);
    move(6, 3);
    const run = tip().z;
    expect(run).toBeLessThan(rest - 0.02);
    move(0, 4);
    expect(tip().z).toBeCloseTo(rest, 2);
  });

  it('même mouvement à 30 et à 60 images par seconde', () => {
    const at = (dt) => {
      const { a, tip } = tail();
      for (let t = 0; t < 1.5 - 1e-6; t += dt) {
        a.root.position.z += 4 * dt;
        a.root.updateMatrixWorld(true);
        swingHair(a, dt);
      }
      return tip().z;
    };
    expect(Math.abs(at(1 / 30) - at(1 / 60))).toBeLessThan(0.02);
  });

  it('la chaîne ne prend que les cheveux : ni le crâne, ni le cou', () => {
    const def = hairChainOf('ado_fille1');
    const points = [[0, 1.6, 0], [0, 1.36, -0.05], [0.05, 1.36, -0.02], [0, 1.3, -0.2], [0, 1.21, -0.185]];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(points.flatMap(() => [2, 0, 0, 0]), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(points.flatMap(() => [1, 0, 0, 0]), 4));
    const out = chainGeometry(geo, new Float32Array(points.flat()), def, { first: 10, isHair: false });
    const share = (i) => [0, 1, 2, 3].reduce((s, k) => s + (out.attributes.skinIndex.getComponent(i, k) >= 10 ? out.attributes.skinWeight.getComponent(i, k) : 0), 0);
    expect([0, 1, 2].map(share)).toEqual([0, 0, 0]);
    expect(share(3)).toBeCloseTo(1, 3);
    expect(share(4)).toBeCloseTo(1, 3);
  });
});
