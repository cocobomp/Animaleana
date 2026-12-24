// 🐎 Monter à cheval et en descendre (src/game/mountMove.js, mountPath.js) : en selle ou à terre tout de suite pour le
// jeu, et un geste dessiné par-dessus : le pied à l'étrier, la jambe par-dessus la croupe, l'assise. Rien ne saute, rien
// ne traverse le cheval, et le geste s'efface dès qu'une séance commence ou que le cheval part ailleurs.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { AfterRide } from '../src/game/afterRide.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

const FRAME = 1 / 60;
let gltf;
let M;

beforeAll(async () => {
  const noop = () => {};
  const ctx2d = new Proxy({}, {
    get(o, k) {
      if (k in o) return o[k];
      if (String(k).startsWith('create')) return () => ({ addColorStop: noop });
      if (k === 'getImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w, height: h });
      if (k === 'measureText') return () => ({ width: 10 });
      return noop;
    },
    set(o, k, v) { o[k] = v; return true; },
  });
  globalThis.localStorage ??= { getItem: () => null, setItem: noop, removeItem: noop, key: () => null, length: 0 };
  globalThis.window ??= { addEventListener: noop, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844, matchMedia: () => ({ matches: false }) };
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener: noop });
  globalThis.document = {
    addEventListener: noop, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add: noop, remove: noop } }, getElementById: () => null,
    createElement: () => ({ width: 1, height: 1, getContext: () => ctx2d, style: {} }),
  };
  gltf = await loadRealHorseGltf();
  M = {
    ...(await import('../src/game/models/horseReal.js')),
    ...(await import('../src/sim/animal.js')),
    ...(await import('../src/sim/profile.js')),
    ...(await import('../src/sim/species.js')),
    ...(await import('../src/game/gearModels.js')),
    ...(await import('../src/game/models/avatarModel.js')),
    ...(await import('../src/game/Player.js')),
    ...(await import('../src/game/gfx.js')),
    ...(await import('../src/game/mountPath.js')),
  };
}, 120000);

beforeEach(() => { M.gfx.calm = false; });

/** Un cheval sellé, et la joueuse à pied, à dx (vers la gauche du cheval) et dz (devant lui) mètres, tournée vers lui. */
function stage({ breed = 'selle_francais', saddle = 'saddle', dx = 1.4, dz = 0.3 } = {}) {
  const data = M.createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays: 900, seed: 77 });
  data.gear = { saddle: { item: saddle, color: 'brown' }, bridle: { item: 'bridle', color: 'brown' } };
  const model = M.buildRealHorseModel(data.look, data.breed, gltf);
  model.lockGaits();
  const scale = data.look.scale * M.growthScale(data);
  const scene = new THREE.Scene();
  const [root, scaleGroup] = [new THREE.Group(), new THREE.Group()];
  scene.add(root);
  root.add(scaleGroup);
  scaleGroup.add(model.root);
  scaleGroup.scale.setScalar(scale);
  const gearGroup = M.buildGear(model, data.look, data.gear);
  root.position.set(3, 0, -2);
  const horse = { model, root, scaleGroup, scale, data, position: root.position, heading: 2.2, sp: M.SPECIES.horse, gearGroup, time: 0 };
  root.rotation.y = horse.heading;
  const player = Object.create(M.Player.prototype);
  const world = { resolveCollisions: () => {}, heightAt: () => 0, isWater: () => false, standHeight: () => 0 };
  Object.assign(player, { scene, world, root: new THREE.Group(), heading: horse.heading + Math.atan2(-dx, -dz), speed: 0, phase: 0, mount: null, lifeOpts: { speed: 0, riding: false, carry: false } });
  scene.add(player.root);
  player.avatar = M.buildAvatar(M.DEFAULT_AVATAR);
  player.root.add(player.avatar.root);
  const [sin, cos] = [Math.sin(horse.heading), Math.cos(horse.heading)];
  player.root.position.set(3 + cos * dx + sin * dz, 0, -2 - sin * dx + cos * dz);
  return { player, horse, scene };
}

/** Une image du jeu : la pose du moment (gardée telle quelle : rien ne bouge), puis le geste par-dessus. */
function frame(player, dt = FRAME) {
  player.mountMove?.step(dt, player);
  if (player.mount) player.seat();
  player.mountMove?.draw(player);
  player.root.updateMatrixWorld(true);
}

const world = (o) => o.getWorldPosition(new THREE.Vector3());
const pointsOf = (a) => [a.torso, a.head, ...a.hands, ...a.ankles].map(world);

/** Joue le geste jusqu'au bout ; rend les points du corps à chaque image. */
function play(player, max = 150) {
  const seen = [];
  for (let i = 0; i < max && player.mountMove; i++) {
    frame(player);
    seen.push(pointsOf(player.avatar));
  }
  return seen;
}

/** Le bout de chacune des deux rênes, côté mains (reinRibbons.js : quatre brins de deux rubans, deux sommets par point). */
function reinEnds(mesh) {
  const { position } = mesh.geometry.attributes;
  const perRibbon = position.count / 8;
  return [0, 1].map((rein) => {
    const last = (rein * 2 + 1) * perRibbon - 2;
    const [top, low] = [last, last + 1].map((i) => new THREE.Vector3().fromBufferAttribute(position, i));
    return top.add(low).multiplyScalar(0.5);
  });
}

/** Le plus grand déplacement (m) d'un point du corps d'une image à la suivante. */
const jump = (seen) => Math.max(...seen.slice(1).flatMap((now, i) => now.map((p, k) => p.distanceTo(seen[i][k]))));

describe('monter à cheval', () => {
  it.each(['shetland', 'selle_francais', 'percheron'])('%s : en selle tout de suite pour le jeu, et un geste d\'environ une seconde, sans saut', (breed) => {
    const { player, horse } = stage({ breed });
    player.ride(horse, { gesture: true });
    expect(player.mount).toBe(horse);
    expect(player.position.distanceTo(horse.position)).toBeLessThan(0.01);
    const seen = play(player);
    expect(player.mountMove).toBeNull();
    expect(seen.length * FRAME).toBeGreaterThan(0.6);
    expect(seen.length * FRAME).toBeLessThan(1.25);
    expect(jump(seen)).toBeLessThan(0.24); // (le pied qui passe la croupe : 14 m/s au plus)
  });

  it('elle part de là où elle était, et finit exactement dans la pose de selle', () => {
    const { player, horse } = stage();
    const start = player.position.clone();
    player.ride(horse, { gesture: true });
    frame(player);
    const first = world(player.avatar.torso);
    expect(Math.hypot(first.x - start.x, first.z - start.z)).toBeLessThan(0.12);
    play(player);
    frame(player);
    const end = pointsOf(player.avatar);
    const { player: seated, horse: same } = stage();
    seated.ride(same);
    frame(seated);
    pointsOf(seated.avatar).forEach((p, i) => expect(p.distanceTo(end[i])).toBeLessThan(0.01));
  });

  it('le pied gauche reste dans l\'étrier pendant que la jambe droite passe au-dessus de la croupe', () => {
    const { player, horse } = stage();
    player.ride(horse, { gesture: true });
    frame(player);
    const { time, feet } = player.mountMove.path;
    const stirrup = M.along(feet[0], 0.5).slice();
    for (const u of [0.5, 0.6, 0.7, 0.8]) M.along(feet[0], u).forEach((v, c) => expect(v).toBeCloseTo(stirrup[c], 3));
    const { backTop } = horse.model;
    let passed = 0;
    for (let u = 0; u <= 1; u += 0.01) {
      const [x, y, z] = M.along(feet[1], u);
      if (Math.abs(x) < 0.12 && z < 0) {
        expect(y).toBeGreaterThan(backTop(z / horse.scale) * horse.scale + 0.06);
        passed += 1;
      }
    }
    expect(passed).toBeGreaterThan(2);
    expect(time).toBeLessThan(1.2);
  });

  it.each([[0.1, 1.9], [0.1, -1.9], [-1.4, 0.2]])('partie de (%s, %s) : elle contourne le cheval, sans le traverser', (dx, dz) => {
    const { player, horse } = stage({ dx, dz });
    player.ride(horse, { gesture: true });
    frame(player);
    const { pelvis } = player.mountMove.path;
    const seat = pelvis.at(-1)[2];
    for (let u = 0; u <= 1; u += 0.01) {
      const [x, y, z] = M.along(pelvis, u);
      if (y < seat - 0.3) expect(Math.abs(x) > 0.3 || Math.abs(z) > 0.8).toBe(true);
    }
    expect(jump(play(player))).toBeLessThan(0.24);
  });

  it('les rênes attendent ses mains : jamais dressées toutes seules au-dessus du garrot', () => {
    const { player, horse } = stage();
    player.ride(horse, { gesture: true });
    let held = 0;
    while (player.mountMove) {
      player.mountMove.step(FRAME, player);
      player.seat();
      player.updateReins(horse); // (Player.lateUpdate, puis la fin de l'image)
      player.afterSessions();
      if (!player.reins.visible) continue;
      held += 1;
      const hands = player.avatar.hands.map(world);
      reinEnds(player.reins).forEach((end) => expect(Math.min(...hands.map((h) => h.distanceTo(end)))).toBeLessThan(0.02));
    }
    expect(held).toBeGreaterThan(5);
    expect(player.reins.visible).toBe(true);
  });

  it('en selle sans geste : mouvements réduits, trop loin, ou monté par une séance', () => {
    const near = stage();
    near.player.ride(near.horse);
    expect(near.player.mountMove).toBeNull();
    const far = stage({ dx: 6 });
    far.player.ride(far.horse, { gesture: true });
    expect(far.player.mountMove).toBeNull();
    M.gfx.calm = true;
    const calm = stage();
    calm.player.ride(calm.horse, { gesture: true });
    expect(calm.player.mountMove).toBeNull();
  });

  it('le joystick poussé dépêche le geste ; une séance, un voyage ou un départ d\'un coup l\'efface', () => {
    const count = (change) => {
      const { player, horse } = stage();
      player.ride(horse, { gesture: true });
      for (let i = 0; i < 12; i++) frame(player);
      change(player);
      return play(player).length;
    };
    const calm = count(() => {});
    expect(count((p) => { p.speed = 2; })).toBeLessThan(calm * 0.6);
    expect(count((p) => { p.gaitEnabled = false; })).toBeLessThan(2);
    expect(count((p) => { p.postAuto = true; })).toBeLessThan(2);
    expect(count((p) => { p.root.position.x += 5; })).toBeLessThan(2);
  });
});

describe('descendre de cheval', () => {
  /** En selle depuis un moment, puis elle descend. */
  function off(options) {
    const s = stage(options);
    s.player.ride(s.horse);
    frame(s.player);
    s.seated = pointsOf(s.player.avatar);
    s.player.dismount({ gesture: true });
    return s;
  }

  it.each(['shetland', 'percheron'])('%s : à terre tout de suite pour le jeu ; le corps part de la selle et arrive debout à sa place', (breed) => {
    const { player, horse, seated } = off({ breed });
    expect(player.mount).toBeNull();
    expect(horse.ridden).toBe(false);
    const seen = play(player);
    seen[0].forEach((p, i) => expect(p.distanceTo(seated[i])).toBeLessThan(0.1));
    expect(jump(seen)).toBeLessThan(0.24);
    expect(seen.length * FRAME).toBeLessThan(1.3);
    const last = seen.at(-1);
    expect(Math.hypot(last[0].x - player.position.x, last[0].z - player.position.z)).toBeLessThan(0.05);
    expect(player.avatar.root.position.x).toBeCloseTo(0, 5);
    expect(player.avatar.root.position.z).toBeCloseTo(0, 5);
  });

  it('sa gauche est bouchée : le même geste par la droite, la jambe par-dessus la croupe', () => {
    const { player, horse } = stage();
    const [sin, cos] = [Math.sin(horse.heading), Math.cos(horse.heading)];
    const wall = { x: horse.position.x + cos * 1.6, z: horse.position.z - sin * 1.6, hw: 0.9, hd: 0.9 };
    player.world.colliders = [wall];
    player.ride(horse);
    frame(player);
    player.dismount({ gesture: true });
    const toLeft = (player.position.x - horse.position.x) * cos - (player.position.z - horse.position.z) * sin;
    expect(toLeft).toBeLessThan(-0.9);
    frame(player);
    const { feet } = player.mountMove.path;
    const { backTop } = horse.model;
    for (let u = 0; u <= 1; u += 0.01) {
      const [x, y, z] = M.along(feet[0], u); // (le pied gauche passe de l'autre côté)
      if (Math.abs(x) < 0.12 && z < 0) expect(y).toBeGreaterThan(backTop(z / horse.scale) * horse.scale + 0.04);
    }
    expect(jump(play(player))).toBeLessThan(0.24);
  });

  it.each(['shetland', 'selle_francais', 'percheron'])('%s : elle glisse contre son flanc, tournée vers lui, et plie les genoux en touchant terre', (breed) => {
    const { player, horse } = off({ breed });
    const [sin, cos] = [Math.sin(horse.heading), Math.cos(horse.heading)];
    const standing = 0.82 * player.avatar.root.scale.y; // (hauteur du bassin debout)
    let closest = null;
    let lowest = Infinity;
    while (player.mountMove) {
      frame(player);
      const hips = world(player.avatar.torso);
      const feet = Math.min(...player.avatar.ankles.map((o) => world(o).y));
      lowest = Math.min(lowest, hips.y);
      if (feet > 0.1 || closest) continue;
      const aside = (hips.x - horse.position.x) * cos - (hips.z - horse.position.z) * sin;
      closest = { aside, turned: player.avatar.root.rotation.y };
    }
    expect(closest.aside).toBeGreaterThan(0.3); // (à côté de lui, pas dedans)
    expect(closest.aside).toBeLessThan(0.42 * horse.scale + 0.45); // (avant, elle s'envolait à 1,2 m)
    expect(closest.turned).toBeLessThan(-0.9); // (vers la selle)
    expect(lowest).toBeLessThan(standing - 0.08);
  });

  it('la vue garde son cheval avec elle jusqu\'à ce qu\'elle s\'en aille', () => {
    const { player, horse } = off();
    const view = new AfterRide();
    expect(view.shot(player)).toBeNull();
    view.start(horse, player.position);
    expect(view.shot(player)).toMatchObject({ pair: horse.position, side: true, scale: horse.scale });
    player.root.position.x += 1;
    expect(view.shot(player)).toBeNull();
    player.root.position.x -= 1;
    expect(view.shot(player)).toBeNull(); // (elle est partie : la vue ne revient pas toute seule sur lui)
  });

  it('son cheval l\'attend le temps du geste, pas davantage', () => {
    const { horse } = off();
    expect(horse.stillUntil).toBeGreaterThan(horse.time + 0.8);
    expect(horse.stillUntil).toBeLessThan(horse.time + 1.5);
  });

  it('descendre pendant qu\'elle monte encore, ou avec les mouvements réduits : à terre tout de suite, bien droite', () => {
    const { player, horse } = stage();
    player.ride(horse, { gesture: true });
    for (let i = 0; i < 20; i++) frame(player);
    player.dismount({ gesture: true });
    expect(player.mountMove).toBeNull();
    const { position, rotation } = player.avatar.root;
    expect([position.x, position.z, rotation.x, rotation.y, rotation.z]).toEqual([0, 0, 0, 0, 0]);
    M.gfx.calm = true;
    expect(off().player.mountMove).toBeNull();
  });
});
