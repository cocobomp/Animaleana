// Une séance de travail à pied sans écran (tests/groundworkSession.test.js) : le vrai cheval (GLB), le vrai personnage, les
// vraies collisions du monde et un pré avec des barrières ; seuls l'écran, le son et les boutons sont faux.
import * as THREE from 'three';

import { loadRealHorseGltf } from './realHorseGltf.js';

const DT = 1 / 30;
const PEN = 9; // (m) la demi-largeur du paddock d'essai
let M = null;

/** Des toiles muettes : les tissus et les couleurs s'y peignent, rien n'est affiché. */
function quietPage() {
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
  const mem = new Map();
  globalThis.localStorage ??= {
    getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: () => null, get length() { return mem.size; },
  };
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener: noop });
  globalThis.window ??= { addEventListener: noop, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844, matchMedia: globalThis.matchMedia };
  globalThis.document ??= {
    addEventListener: noop, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add: noop, remove: noop } }, getElementById: () => null,
    createElement: () => ({ width: 1, height: 1, getContext: () => ctx2d, style: {} }),
  };
}

export async function loadGroundwork() {
  if (M) return M;
  quietPage();
  M = {
    gltf: await loadRealHorseGltf(),
    ...(await import('../../src/game/models/horseReal.js')),
    ...(await import('../../src/game/models/avatarModel.js')),
    ...(await import('../../src/game/gearModels.js')),
    ...(await import('../../src/game/World.js')),
    ...(await import('../../src/game/groundwork/session.js')),
    ...(await import('../../src/sim/animal.js')),
    ...(await import('../../src/sim/gear.js')),
    ...(await import('../../src/sim/profile.js')),
  };
  return M;
}

/** Quatre longues barrières autour du paddock (comme celles de la ferme : fines, le long d'un axe). */
const FENCES = [
  { x: 0, z: PEN, hw: PEN, hd: 0.1, fence: true }, { x: 0, z: -PEN, hw: PEN, hd: 0.1, fence: true },
  { x: PEN, z: 0, hw: 0.1, hd: PEN, fence: true }, { x: -PEN, z: 0, hw: 0.1, hd: PEN, fence: true },
];

function horseOf({ breed, gear }) {
  const a = M.createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays: 2500, seed: 77 });
  Object.assign(a, { name: 'Iris', following: true, bond: 100, gear });
  Object.assign(a.skills, { obedience: 100 });
  for (const n of Object.keys(a.needs)) a.needs[n] = 95;
  return a;
}

function entityOf(a, scene, { x, z }) {
  const model = M.buildRealHorseModel(a.look, a.breed, M.gltf);
  const root = new THREE.Group();
  const scaleGroup = new THREE.Group();
  const { scale } = a.look;
  scaleGroup.add(model.root);
  scaleGroup.scale.setScalar(scale);
  root.add(scaleGroup);
  root.position.set(x, 0, z);
  scene.add(root);
  const e = { data: a, model, root, scaleGroup, scale, position: root.position, heading: 0, speed: 0, state: 'idle', emitted: [], gearGroup: null };
  e.emit = (what) => e.emitted.push(what);
  e.gearGroup = M.buildGear(model, a.look, a.gear);
  return e;
}

/** Un autre cheval, qui reste là (il dort debout). */
function friend({ x, z, heading = 0, state = 'idle', sleeping = true }) {
  const position = new THREE.Vector3(x, 0, z);
  return { position, heading, state, sleeping, scale: 1, speed: 0, data: {}, bodyShape: () => ({ x: position.x, z: position.z, heading, half: 0.75, r: 0.4 }) };
}

/**
 * Une séance prête. at : où tu es ; tools : le matériel acheté. Renvoie aussi play(s, chaque image), qui dit après combien de
 * secondes la séance est finie, et said (les messages).
 */
export function stage({
  at = { x: 0, z: 0 }, breed = 'selle_francais', gear = { halter: { item: 'halter', color: 'red' } }, tools = [], colliders = FENCES, others = [],
} = {}) {
  const scene = new THREE.Scene();
  const world = { colliders, heightAt: () => 0, isWater: () => false, dirtAt: () => 0, resolveCollisions: M.World.prototype.resolveCollisions };
  const profile = M.createProfile({ name: 'Léa' });
  profile.coins = 1e6;
  for (const id of tools) M.buyGear(profile, id);
  const a = horseOf({ breed, gear });
  const avatar = M.buildAvatar(M.DEFAULT_AVATAR);
  const root = new THREE.Group();
  root.add(avatar.root);
  root.position.set(at.x, 0, at.z);
  scene.add(root);
  const player = { root, avatar, position: root.position, heading: 0, speed: 0, auto: null, goTo(to) { this.auto = { to }; } };
  const e = entityOf(a, scene, { x: at.x - 0.9, z: at.z - 0.3 });
  const friends = others.map((o, i) => [`copain${i}`, friend(o)]);
  const said = [];
  const pad = { said, progress() {}, render() {}, open() {}, close() {}, win: (r) => said.push(r), say: (text) => said.push(text) };
  const game = {
    scene, world, player, profile, day: 3, weather: 'sun', isHome: false, entities: new Map([[a.id, e], ...friends]), groundwork: {},
    rig: { mode: 'third', yaw: 0, idleLook: 9 }, ui: { toast: (text) => said.push(text) }, xp() {}, rideFeel: { dust: { add() {} } },
  };
  const before = scene.children.length;
  const S = new M.Session(game, pad, e);
  game.groundwork.session = S;
  const play = (seconds, each = null) => {
    for (let t = 0; t < seconds; t += DT) {
      each?.(DT);
      const isWalking = player.speed > 0;
      root.rotation.y = player.heading;
      const { isOver } = S.step(DT, isWalking);
      if (isOver) return t;
      e.root.rotation.y = e.heading;
      S.pose(DT);
      if (player.auto) { // (te remettre au milieu : d'un coup, ici)
        root.position.copy(player.auto.to);
        player.auto = null;
      }
    }
    return null;
  };
  /** Tu marches droit devant toi à cette vitesse, sans traverser les barrières. */
  const walk = (speed) => (dt) => {
    player.speed = speed;
    root.position.x += Math.sin(player.heading) * speed * dt;
    root.position.z += Math.cos(player.heading) * speed * dt;
    world.resolveCollisions(root.position, 0.4);
  };
  return { S, e, a, game, player, scene, said, play, walk, before };
}

/** De combien il entre dans une barrière (m), du poitrail à la croupe ; 0 : pas du tout. */
export function intoFences(m, scale, colliders = FENCES) {
  let deep = 0;
  for (const k of [0.6, 0.3, 0, -0.3, -0.6]) {
    const x = m.x + Math.sin(m.heading) * k * scale;
    const z = m.z + Math.cos(m.heading) * k * scale;
    for (const c of colliders) deep = Math.max(deep, Math.min(c.hw - Math.abs(x - c.x), c.hd - Math.abs(z - c.z)));
  }
  return deep;
}
export const insidePen = (m) => Math.max(Math.abs(m.x), Math.abs(m.z)) < PEN;
