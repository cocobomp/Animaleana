// 🎥 Le personnage reste en vue (src/game/cameraClear.js, CameraRig) : l'horizon à l'écran, un mur derrière lui, une
// grande bête arrêtée devant l'objectif.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { clearSpot, dodgeBeasts, roomBack, topOf } from '../src/game/cameraClear.js';

const PHONE = 390 / 844;
const DEG = 180 / Math.PI;

let CameraRig;
let WALK_PITCH;
beforeAll(async () => {
  const mem = new Map();
  globalThis.localStorage = globalThis.localStorage ?? {
    getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: () => null, length: 0,
  };
  globalThis.window = globalThis.window ?? { addEventListener() {}, devicePixelRatio: 1, innerWidth: 390, innerHeight: 844 };
  globalThis.document = globalThis.document ?? {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } }, getElementById: () => null, createElement: () => ({ getContext: () => null, style: {} }),
  };
  globalThis.matchMedia = globalThis.matchMedia ?? (() => ({ matches: true }));
  ({ CameraRig, WALK_PITCH } = await import('../src/game/Player.js'));
}, 60000);

const free = { insideBuilding: () => false, heightAt: () => 0 };
const still = () => ({ look: { dx: 0, dy: 0 }, zoom: 0 });
const walker = (over = {}) => ({
  position: new THREE.Vector3(), eyeHeight: 1.5, heading: 0, speed: 0, auto: false, mount: null, avatar: { root: { visible: true } }, ...over,
});
/** La caméra derrière elle (elle regarde vers +z) après s secondes ; each(i) à chaque image. */
function play({ world = free, player = walker(), s = 6, beasts = null, each = null }) {
  const rig = new CameraRig(new THREE.PerspectiveCamera(60, PHONE, 0.1, 500));
  rig.yaw = 0;
  for (let i = 0; i < s * 30; i++) {
    each?.(i, player);
    rig.beasts = beasts;
    rig.update(1 / 30, still(), player, world);
    each?.(i, player, rig);
  }
  return rig;
}
const slopeOf = (rig, player) => {
  const c = rig.camera.position.clone().sub(player.position);
  return Math.atan2(c.y - player.eyeHeight + 0.2, Math.hypot(c.x, c.z)) * DEG;
};
/** Un point à l'écran : x et y de −1 (gauche, bas) à 1 (droite, haut). */
const onScreen = (rig, x, y, z) => {
  rig.camera.updateMatrixWorld();
  return new THREE.Vector3(x, y, z).project(rig.camera);
};

describe('à pied, au téléphone', () => {
  it('on voit l\'horizon et le personnage en entier : le sol ne remplit plus l\'écran', () => {
    const rig = play({});
    expect(rig.pitch).toBe(WALK_PITCH);
    const horizon = onScreen(rig, 0, rig.camera.position.y, 400);
    expect(horizon.y).toBeLessThan(0.5); // (le quart du haut au moins : le ciel et les collines)
    expect(onScreen(rig, 0, 0, 0).y).toBeGreaterThan(-0.4); // (ses pieds : au-dessus du bouton d'action et du joystick)
    expect(onScreen(rig, 0, 1.75, 0).y).toBeLessThan(0.3);
  });
});

describe('un mur derrière elle', () => {
  const wall = (gap) => (p, aside, away) => Math.cos(p) * Math.cos(aside) * away > gap;

  it('rien derrière : elle recule autant que voulu ; un mur : elle s\'arrête juste devant', () => {
    expect(roomBack(7, () => false)).toBe(7);
    const room = roomBack(7, (d) => d > 4);
    expect(room).toBeLessThan(4);
    expect(room).toBeGreaterThan(3.4);
  });

  it('un mur à 5 m : elle s\'approche, sans monter ni tourner', () => {
    const spot = clearSpot({ pitch: 0.2, dist: 7 }, wall(5));
    expect(spot).toMatchObject({ pitch: 0.2, aside: 0 });
    expect(spot.dist).toBeGreaterThan(4);
  });

  it('dos au mur : elle passe sur le côté à la même hauteur, du côté qu\'elle a déjà', () => {
    for (const side of [-1, 1]) {
      const spot = clearSpot({ pitch: 0.2, dist: 7, side }, wall(0.9));
      expect(spot.pitch).toBe(0.2);
      expect(Math.sign(spot.aside)).toBe(side);
      expect(spot.dist).toBeGreaterThan(2.5);
    }
  });

  it('dans une impasse : elle monte, jamais à plus de 55°', () => {
    const spot = clearSpot({ pitch: 0.2, dist: 7 }, (p, aside, away) => Math.cos(p) * away > 1.6);
    expect(spot.aside).toBe(0);
    expect(spot.pitch * DEG).toBeGreaterThan(30);
    expect(spot.pitch * DEG).toBeLessThanOrEqual(55.1);
  });

  it('elle part d\'une porte : jamais dans le mur, ni à pic, ni collée à sa nuque', () => {
    const house = { insideBuilding: (x, y, z, slack = 0) => z < -0.7 - slack && y < 5, heightAt: () => 0 };
    const seen = [];
    play({
      world: house,
      s: 4,
      each: (i, player, rig) => {
        if (i > 45 && !rig) { player.position.z += 2.7 / 30; player.speed = 2.7; }
        if (rig) seen.push([slopeOf(rig, player), rig.camera.position.distanceTo(player.position), rig.camera.position.z]);
      },
    });
    for (const [slope, away, z] of seen) {
      expect(slope).toBeLessThan(56);
      expect(away).toBeGreaterThan(1.4);
      expect(z).toBeGreaterThan(-1);
    }
    expect(seen.at(-1)[1]).toBeGreaterThan(4); // (plus loin, elle reprend sa place derrière elle)
  });

  it('elle passe le coin d\'une maison en courant : la caméra s\'approche avant, sans la perdre ni sauter', () => {
    const isHouse = (x, y, z, slack = 0) => x > 0.7 + slack && x < 9 && z > -6 && z < -1 - slack && y < 5;
    const head = new THREE.Vector3();
    let last = null;
    let hidden = 0;
    play({
      world: { insideBuilding: isHouse, heightAt: () => 0 },
      player: walker({ position: new THREE.Vector3(-5, 0, 0), heading: Math.PI / 2, speed: 5 }),
      s: 3,
      each: (i, player, rig) => {
        if (!rig) { if (i > 5) player.position.x += 5 / 30; return; }
        const away = rig.camera.position.clone().sub(player.position);
        if (last) expect(away.distanceTo(last) * 30, `image ${i}`).toBeLessThan(25); // (m/s)
        last = away;
        head.copy(player.position).setY(1.45);
        const isHidden = [...Array(20).keys()].some((k) => {
          const q = head.clone().lerp(rig.camera.position, k / 20);
          return isHouse(q.x, Math.max(q.y, 1.55), q.z, 0.3);
        });
        if (isHidden) hidden++;
      },
    });
    expect(hidden).toBeLessThanOrEqual(2); // (images, à trente par seconde)
  });

  it('une niche derrière elle ne vaut pas une tour : sa vraie hauteur compte', () => {
    const kennel = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 1));
    kennel.position.y = 3;
    expect(topOf(kennel)).toBeCloseTo(0.6);
  });
});

describe('une grande bête arrêtée devant l\'objectif', () => {
  const beast = (over = {}) => ({
    data: { species: 'horse' }, position: new THREE.Vector3(0, 0, -4), heading: Math.PI / 2, scale: 1, speed: 0, root: { visible: true }, ...over,
  });
  const view = { from: new THREE.Vector3(0, 1.3, 0), yaw: 0, pitch: 0.2, dist: 7 };

  it('elle se décale pour voir à côté, du côté où elle est déjà', () => {
    expect(dodgeBeasts([beast()], view, 1)).toBeGreaterThan(0.2);
    expect(dodgeBeasts([beast()], view, -1)).toBeLessThan(-0.2);
  });

  it('elle ne bouge pas pour une bête devant elle, loin, qui passe, ou petite', () => {
    const others = [
      beast({ position: new THREE.Vector3(0, 0, 3) }), beast({ position: new THREE.Vector3(0, 0, -20) }), beast({ speed: 1.4 }),
      beast({ data: { species: 'dog' } }), beast({ data: { species: 'horse', following: true } }), beast({ root: { visible: false } }),
    ];
    for (const b of others) expect(dodgeBeasts([b], view, 1)).toBe(0);
  });

  it('un cheval arrêté entre elles : le personnage revient en vue en douceur', () => {
    const horse = beast();
    let last = null;
    let fastest = 0;
    const rig = play({
      beasts: [horse],
      each: (i, player, r) => {
        if (!r) return;
        if (last !== null) fastest = Math.max(fastest, Math.abs(r.aside - last) * 30);
        last = r.aside;
      },
    });
    const line = new THREE.Line3(rig.camera.position.clone().setY(0), new THREE.Vector3());
    const nearest = line.closestPointToPoint(horse.position, true, new THREE.Vector3());
    expect(Math.abs(nearest.x)).toBeGreaterThan(1.3); // (le regard passe après la tête ou la croupe)
    expect(fastest).toBeLessThan(2.5); // (rad/s)
  });
});
