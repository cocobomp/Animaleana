// 🎾 Les huit façons de jouer (petToys.js, play) : chacune est une suite de gestes pour ToyPlay (petToyPlay.js), qui sait
// lancer, prendre, porter et reposer le jouet.

import * as THREE from 'three';

import { PET_TOYS } from '../sim/petToys.js';
import { during, once, smooth } from './petActor.js';
import { TREE_SPOTS, TUNNEL } from './models/catToyModels.js';

const HAND = 0.95; // (m) : la hauteur d'où on lance
const FAR = 1.35; // (m) : où retombe ce qu'on lance
const NEAR = 0.75;

/** On lance, il court, attrape, rapporte. Un petit dépasse la balle et s'assoit, surpris. */
function fetch(p) {
  const { isSolo, isClumsy } = p;
  const start = isSolo ? p.toyAt : p.at(1.25, -0.4);
  const far = p.at(-FAR, 0.12);
  const past = p.at(-FAR - 0.45, 0.3);
  const throwIt = p.fly(start, far, 1.15, { y0: isSolo ? 0.1 : HAND, h: isSolo ? 0.3 : 0.55 });
  const run = (dt, t) => {
    const flown = throwIt(dt, t);
    const there = t > 0.22 && p.actor.go(isClumsy ? past : far, p.actor.trot * 1.5, dt, p.actor.reach);
    return flown && there;
  };
  // (avec elle : il vient se planter devant nous et remue la queue, les yeux sur le jouet)
  const list = isSolo ? p.take() : [once(() => p.put(start, HAND)), p.goTo(p.at(0.3, 0.1)), (dt) => p.actor.face(p.stage.turn - 0.25, dt), ...p.wait(0.5, 'wag')];
  list.push(run);
  if (isClumsy) list.push(...p.wait(0.55, 'sit'));
  list.push(...p.take(0.8), p.goTo(p.at(NEAR, 0), 1, true), p.faceUs(), during(0.3, () => p.carry()), p.drop());
  return list;
}

/** Il prend la corde et la secoue en reculant. */
function tug(p) {
  let x0 = 0;
  const back = p.at(0.25, 0);
  return [
    ...p.take(),
    p.goTo(back, 0.8, true),
    once(() => { x0 = p.actor.e.heading; }),
    during(1.5, (k) => {
      const wave = Math.sin(k * 34) * Math.sin(Math.PI * k);
      p.actor.e.heading = x0 + wave * 0.3;
      p.actor.speed = 0;
      p.carry();
      p.toy.rotation.z = wave * 0.7;
      if (Math.abs(wave) > 0.9) p.voice();
    }),
    p.drop(),
  ];
}

/** Il s'installe avec son os et le mâche. */
function chew(p) {
  let bite = 0;
  return [
    ...p.take(),
    p.goTo(p.at(0.35, 0), 0.8, true),
    p.faceUs(-0.7),
    once(() => { p.actor.pose = 'down'; }),
    during(2.4, (k, dt) => {
      p.carry();
      bite += dt;
      if (k > 0.25 && bite > 0.34) {
        bite = 0;
        p.voice();
      }
      p.toy.rotation.z = k > 0.25 ? Math.sin(k * 40) * 0.12 : 0;
    }),
    p.drop(),
  ];
}

/** Il le pousse du nez trois fois ; du jouet à friandises tombe un biscuit, qu'il croque. */
function nudge(p) {
  const push = (n) => {
    let from;
    let to;
    return [
      (dt, t) => p.actor.go(p.toyAt, p.actor.trot * 0.7, dt, p.actor.reach) || t > 4,
      once(() => {
        p.actor.pose = 'sniff';
        from = p.toyAt;
        const a = p.actor.e.heading + (n - 1) * 0.5;
        to = { x: from.x + Math.sin(a) * 0.26, z: from.z + Math.cos(a) * 0.26 };
        p.voice();
      }),
      during(0.5, (k) => {
        const s = 1 - (1 - k) ** 2;
        p.put({ x: from.x + (to.x - from.x) * s, z: from.z + (to.z - from.z) * s });
        p.toy.rotation.set(Math.sin(k * 12) * 0.4 * (1 - k), p.actor.e.heading, Math.cos(k * 10) * 0.3 * (1 - k));
      }),
      once(() => { p.actor.pose = 'stand'; }),
    ];
  };
  return [...push(0), ...push(1), ...push(2), ...p.wait(1.2, 'eat')];
}

/** Il guette, bondit dessus, la fait filer, bondit encore. */
function chase(p) {
  const spots = [p.at(-0.35, 0.3), p.at(0.15, -0.45), p.at(-0.6, -0.1)];
  const pounce = (to) => {
    let from;
    return [
      ...p.wait(0.5, 'sniff'),
      (dt) => p.actor.face(Math.atan2(to.x - p.actor.pos.x, to.z - p.actor.pos.z), dt, 14),
      once(() => {
        const { pos, e, reach } = p.actor;
        from = { x: pos.x, y: 0, z: pos.z };
        const a = e.heading;
        p.land = { x: to.x - Math.sin(a) * reach * 0.8, y: 0, z: to.z - Math.cos(a) * reach * 0.8 };
      }),
      during(0.42, (k) => p.actor.hop(from, p.land, k, 0.2)),
      once(() => {
        p.actor.lift = 0;
        p.voice();
      }),
    ];
  };
  const start = p.isSolo ? p.toyAt : p.at(0.5, -0.2);
  const list = [once(() => p.put(start)), p.goTo(p.at(-0.1, -0.42))];
  spots.forEach((to, i) => list.push(p.fly(i ? spots[i - 1] : start, to, 0.55, { h: 0.07, bounces: 3 }), ...pounce(to)));
  if (PET_TOYS[p.id].mouth) list.push(...p.take(), p.goTo(p.at(0.4, 0), 0.8, true), p.faceUs(), p.drop());
  return list;
}

/** Elle agite les plumes au-dessus de lui (il est de profil). Au premier saut, elle les retire ; au second, il les attrape. */
function wand(p) {
  const { actor } = p;
  const high = 0.44 * Math.max(0.7, actor.e.scale);
  let t = 0;
  const dance = (dt, reach = 1) => {
    t += dt;
    return p.dangle(p.at(Math.sin(t * 2.6) * 0.08, 0.1 + Math.sin(t * 1.9) * 0.16), high * reach + Math.sin(t * 4.1) * 0.04);
  };
  const jump = (tease) => {
    let from;
    return [
      during(0.8, (k, dt) => {
        const lure = dance(dt);
        actor.face(Math.atan2(lure.x - actor.pos.x, lure.z - actor.pos.z), dt);
      }),
      once(() => { from = { x: actor.pos.x, y: 0, z: actor.pos.z }; }),
      during(0.5, (k, dt) => {
        dance(dt, 1 + tease * Math.sin(Math.PI * k));
        actor.hop(from, from, k, 0.3 * actor.e.scale);
      }),
      once(() => {
        actor.lift = 0;
        p.voice();
      }),
    ];
  };
  const come = p.goTo(p.at(-0.02, -0.24));
  return [
    (dt, sec) => {
      dance(dt);
      return come(dt, sec);
    },
    ...jump(0.45), ...jump(0.08),
    once(() => { actor.pose = 'sit'; }),
    during(0.5, (k) => { p.dangle(p.at(-0.02, 0.1), high * (1 - 0.3 * smooth(k))); }),
  ];
}

/** Il entre au fond du tunnel, disparaît un instant, et ressort vers nous (tout seul : par le tunnel comme il est posé). */
function tunnel(p) {
  const way = p.isSolo ? p.toy.rotation.y + Math.PI / 2 : p.stage.turn + 0.62;
  const middle = p.isSolo ? p.toyAt : p.stage;
  const end = TUNNEL.len / 2 + p.actor.reach + 0.06;
  const on = (d) => ({ x: middle.x + Math.sin(way) * d, z: middle.z + Math.cos(way) * d });
  return [
    once(() => {
      p.put(on(0));
      p.toy.rotation.set(0, way - Math.PI / 2, 0);
    }),
    p.goTo({ x: on(-end).x + Math.cos(way) * 0.3, z: on(-end).z - Math.sin(way) * 0.3 }),
    (dt) => p.actor.face(way, dt),
    ...p.wait(0.5, 'sniff'),
    p.goTo(on(-end), 0.8),
    p.goTo(on(0), 0.8),
    ...p.wait(0.6, 'sniff'),
    once(() => p.voice()),
    p.goTo(on(end), 1.2),
    (dt) => p.actor.face(p.stage.turn, dt),
  ];
}

/** Il saute sur le plateau, puis tout en haut, et s'y installe. */
function tree(p) {
  const { actor } = p;
  const k0 = p.toy.scale.x;
  const spot = ([x, y, z]) => {
    const s = Math.sin(p.toy.rotation.y);
    const c = Math.cos(p.toy.rotation.y);
    const foot = p.toyAt;
    return { x: foot.x + (x * c + z * s) * k0, y: y * k0, z: foot.z + (z * c - x * s) * k0 };
  };
  const [floor, mid, top] = [TREE_SPOTS.floor, TREE_SPOTS.mid, TREE_SPOTS.top].map(spot);
  const jump = (from, to, arc) => [
    ...p.wait(0.35, 'sniff'),
    (dt) => actor.face(Math.atan2(to.x - from.x, to.z - from.z), dt, 14),
    during(0.55, (k) => actor.hop(from, to, k, arc)),
    once(() => {
      actor.speed = 0;
      p.voice();
    }),
  ];
  return [p.goTo(floor), ...jump(floor, mid, 0.2), ...jump(mid, top, 0.22), (dt) => actor.face(p.stage.turn + 0.5, dt, 5), once(() => { actor.pose = 'down'; }), during(0.8)];
}

export const TOY_GAMES = { fetch, tug, chew, nudge, chase, wand, tunnel, tree };
