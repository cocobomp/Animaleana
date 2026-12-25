// Kentucky et Australie : manoir à colonnes, château d'eau et piste aux lisses blanches ; ferme à véranda sous la tôle,
// termitières rouges, panneau jaune et le grand rocher rouge à l'horizon.

import * as THREE from 'three';

import { stoneMaterial } from '../boulders.js';
import { clearHaze } from '../hillNoise.js';
import { beam, painted, plain, plastered, rod, roofing, stone, wood, zinc } from '../propKit.js';
import { noise3 } from '../shapes.js';
import { footPlants } from './footPlants.js';
import { shadeBand } from './houseShade.js';
import { at, boardFence, EAST, gableRoof, glass, house, onGround, SOUTH, WEST } from './kit.js';

const FACE_NORTH = Math.PI;
const FACE_WEST = -Math.PI / 2;
const FACE_EAST = Math.PI / 2;
// La roche rouge (boulders.js) : sa couleur, ce qui tache son sommet, ses fentes. Le grand rocher, vu de loin, a un dessin
// large ; il s'éclaircit sur ses ROCK_FOOT premiers mètres, et garde sa part de brume par beau temps (il est à 170 m). Les
// termitières suivent la pente : pas d'ombre à hauteur fixe.
const RED_ROCK = { color: 0xa9553a, moss: new THREE.Color(0.2, 0.07, 0.035), cracks: 0.35 };
const ROCK_GRAIN = 0.14;
const ROCK_FOOT = 11;
const ROCK_HAZE = '0.35';
const MOUND = { grain: 1.6, foot: [-1000, -999] };

/** Le manoir du haras : briques blanches, deux étages, un fronton sur quatre colonnes. */
function manor(b, M) {
  house(b, M, [16, 8, 6.4], { roofH: 2.6, over: 0.4, cols: 7, floors: 2, door: 0, chimneys: [-0.4, 0.4] });
  // (l'ombre du porche, derrière les colonnes)
  shadeBand(b, { z: 4.14, w: 8.4, y0: 6.2, y1: 0, dark: 0.62, soft: 0.3 });
  b.local([0, 0, 5.4], 0, () => {
    b.add(beam(8.4, 0.4, 3.4), M.base, [0, 0.1, 0]);
    for (const x of [-3.6, -1.25, 1.25, 3.6]) {
      b.add(new THREE.CylinderGeometry(0.27, 0.32, 5.8, 14), M.trim, [x, 3.1, 1.1]);
      b.add(beam(0.8, 0.2, 0.8), M.trim, [x, 6.05, 1.1]);
      b.add(beam(0.8, 0.2, 0.8), M.trim, [x, 0.35, 1.1]);
    }
    b.add(beam(8.6, 0.5, 3.4), M.trim, [0, 6.4, 0]);
    b.local([0, 0, 0], Math.PI / 2, () => {
      gableRoof(b, M.roof, [3.2, 8.6, 6.6], 1.7, 0.2);
      b.add(new THREE.ShapeGeometry(new THREE.Shape([[-4.3, 0], [4.3, 0], [0, 1.7]].map((p) => new THREE.Vector2(...p)))), M.trim, [-1.62, 6.6, 0], [0, -Math.PI / 2, 0]);
    });
  });
}

/** Le château d'eau d'une petite ville : cuve ronde au chapeau pointu, sur quatre pieds croisillonnés. */
function waterTower(world, b, { x, z }, M) {
  const H = 11;
  const y = onGround(world, b, { x, z, w: 6, d: 6 }, () => {});
  b.local([x, y, z], 0.4, () => {
    const foot = (i, t) => {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const r = 3.6 - 1.2 * t;
      return [Math.cos(a) * r, H * t, Math.sin(a) * r];
    };
    for (let i = 0; i < 4; i++) {
      rod(b, M.steel, [foot(i, 0)[0], -0.6, foot(i, 0)[2]], foot(i, 1), 0.16, 7);
      for (let k = 0; k < 3; k++) {
        rod(b, M.steel, foot(i, (k + 1) / 3), foot(i + 1, (k + 1) / 3), 0.06, 5);
        rod(b, M.steel, foot(i, k / 3), foot(i + 1, (k + 1) / 3), 0.035, 4);
      }
    }
    rod(b, M.steel, [0, 0, 0], [0, H, 0], 0.22, 8);
    b.add(new THREE.CylinderGeometry(3.1, 3.1, 4.4, 26), M.tank, [0, H + 2.4, 0]);
    b.add(new THREE.SphereGeometry(3.1, 22, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.4, 1), M.tank, [0, H + 0.2, 0]);
    b.add(new THREE.ConeGeometry(3.45, 1.9, 26), M.cap, [0, H + 5.5, 0]);
    b.add(new THREE.TorusGeometry(3.35, 0.05, 5, 30).rotateX(Math.PI / 2), M.steel, [0, H + 1.3, 0]);
    b.add(new THREE.CylinderGeometry(3.12, 3.12, 0.9, 26, 1, true), M.cap, [0, H + 2.7, 0]);
  });
}

export function kentucky(world, b) {
  const M = {
    wall: plastered(0xe9e5da), roof: roofing(0x4b5256), trim: painted(0xf4f1e8), door: painted(0x2c3f39), glass: glass(),
    base: stone(0xa39d92), chimney: stone(0x99614c), steel: painted(0xb9bdbd), tank: painted(0xe6e4dc), cap: painted(0x2f5a46),
  };
  onGround(world, b, { ...SOUTH, turn: FACE_NORTH + 0.35, w: 16, d: 9, base: M.base }, () => manor(b, M));
  footPlants(world, { ...SOUTH, turn: FACE_NORTH + 0.35, w: 17, d: 9 }, { holly: 2, hazel: 1 }, { door: 0, size: [0.62, 0.95], every: 1.5 });
  waterTower(world, b, EAST, M);
  const white = { material: painted(0xe9e6dc) };
  boardFence(world, b, [[-12, 58], [-12, 78], [-34, 96]], white);
  boardFence(world, b, [[19, 58], [19, 76], [44, 94]], white);
  boardFence(world, b, [[50, -14], [53, 8], [50, 32], [62, 56]], white);
  // la piste d'entraînement : une boucle de lisses blanches, et la grange noire à tabac
  const loop = (rx, rz) => Array.from({ length: 25 }, (_, i) => [-94 + Math.cos((i / 24) * Math.PI * 2) * rx, 36 + Math.sin((i / 24) * Math.PI * 2) * rz]);
  const rail = { material: white.material, every: 5, post: [0.1, 1.2], rails: [1.12], rail: [0.14, 0.1] };
  boardFence(world, b, loop(17, 30), rail);
  boardFence(world, b, loop(10, 22), rail);
  const black = { ...M, wall: wood(0x3d3835, { rotate: true }), roof: roofing(0x7d8283, 'metal') };
  onGround(world, b, { x: -122, z: 40, turn: FACE_EAST - 0.3, w: 14, d: 9, base: M.base }, () => {
    house(b, black, [14, 9, 5], { roofH: 3.4, over: 0.4, cols: 0, door: null });
    for (const x of [-3, 3]) b.add(beam(3, 3.4, 0.12), M.trim, [x, 1.7, 4.52]);
    for (const x of [-3, 3]) b.add(beam(2.6, 3, 0.14), black.wall, [x, 1.6, 4.54]);
  });
}

/** Une termitière : un pain de terre rouge cannelé, haut comme un homme ou deux. */
function termiteMound(b, material, [x, y, z], h, seed) {
  const geo = new THREE.CylinderGeometry(0.16, 0.72, 1, 13, 9);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [a, t] = [Math.atan2(p.getZ(i), p.getX(i)), p.getY(i) + 0.5];
    const flute = 1 + 0.24 * Math.sin(a * 5 + seed + t * 2) * (1 - t * 0.4) + (noise3(p.getX(i) * 3 + seed, t * 6, p.getZ(i) * 3) - 0.5) * 0.7;
    p.setXYZ(i, p.getX(i) * flute, (p.getY(i) + 0.5) * (1 + 0.2 * Math.sin(a * 3 + seed)), p.getZ(i) * flute);
  }
  geo.computeVertexNormals();
  b.add(geo, material, [x, y - 0.15, z], [0, seed, 0], [h * 0.62, h, h * 0.55]);
}

/** Le grand rocher rouge, seul dans la plaine : flancs cannelés, sommet presque plat. */
function redRock(b, material, [x, y, z], [wide, tall, deep]) {
  const geo = new THREE.SphereGeometry(1, 72, 20, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(pz, px);
    const side = Math.min(1, Math.hypot(px, pz));
    const groove = (noise3(Math.cos(a) * 3.1 + 5, 0.5, Math.sin(a) * 3.1) - 0.5) * 0.3 * side + (noise3(Math.cos(a) * 11, py * 1.4, Math.sin(a) * 11) - 0.5) * 0.13 * side;
    const top = Math.min(0.72, py) + Math.max(0, py - 0.72) * 0.3 + (noise3(px * 3, 1, pz * 3) - 0.5) * 0.1;
    const push = side ** 0.55 / Math.max(side, 0.05);
    p.setXYZ(i, px * push * (1 + groove), top, pz * push * (1 + groove));
  }
  geo.computeVertexNormals();
  b.add(geo, material, [x, y, z], [0, 0.35, 0], [wide, tall, deep]);
}

/** La roche rouge ; de loin, elle garde sa couleur (sans quoi l'air bleuté la rosit). */
function redStone(look) {
  const m = stoneMaterial({ ...RED_ROCK, ...look });
  const [draw, key] = [m.onBeforeCompile, m.customProgramCacheKey()];
  m.onBeforeCompile = (sh, renderer) => {
    draw(sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', clearHaze(ROCK_HAZE));
  };
  m.customProgramCacheKey = () => `${key}-loin`;
  return m;
}

/** Losange jaune « attention, kangourous » au bord de la piste. */
function roadSign(world, b, x, z, M) {
  const [px, y, pz] = at(world, x, z);
  rod(b, M.steel, [px, y - 0.3, pz], [px, y + 2.9, pz], 0.05, 7);
  b.local([px, y + 2.55, pz], FACE_WEST + 0.2, () => {
    b.add(new THREE.BoxGeometry(1.15, 1.15, 0.04), plain(0x22201c, 0.7), [0, 0, 0.03], [0, 0, Math.PI / 4]);
    b.add(new THREE.BoxGeometry(1.06, 1.06, 0.05), painted(0xe6a91e, { roughness: 0.5 }), [0, 0, 0.035], [0, 0, Math.PI / 4]);
    // (silhouette : corps penché, longue queue, tête, pattes)
    const roo = [[-0.36, -0.2], [-0.3, -0.26], [-0.08, -0.12], [0.02, -0.3], [0.16, -0.31], [0.1, -0.24], [0.12, -0.02], [0.22, 0.0], [0.23, 0.05], [0.12, 0.09], [0.16, 0.2], [0.27, 0.2], [0.26, 0.27], [0.18, 0.31], [0.17, 0.42], [0.12, 0.31], [0.06, 0.25], [-0.02, 0.08], [-0.14, -0.02], [-0.2, -0.12]];
    b.add(new THREE.ShapeGeometry(new THREE.Shape(roo.map((p) => new THREE.Vector2(...p)))), M.dark, [0, 0, 0.068], null, [1.15, 1.15, 1]);
  });
}

export function australia(world, b) {
  const M = {
    wall: painted(0xe2d6bd), roof: roofing(0x8f4a33, 'metal'), trim: painted(0xf0e9da), door: painted(0x4d6b5c), glass: glass(), dark: plain(0x1f1c19, 0.8),
    base: stone(0x9a7a5c), steel: zinc(0x9aa3a6), mound: redStone(MOUND),
  };
  onGround(world, b, { ...SOUTH, turn: FACE_NORTH + 0.4, w: 15, d: 11, base: M.base }, () => {
    house(b, M, [12, 6, 3.2], { roofH: 2.4, over: 0.2, cols: 5, door: 0, chimneys: [0.36] });
    // la véranda, tout autour, sous sa tôle
    for (const s of [-1, 1]) {
      b.add(beam(16, 0.1, 2.7), M.roof, [0, 2.95, s * 4.2], [s * 0.2, 0, 0]);
      for (let i = 0; i < 7; i++) b.add(beam(0.12, 2.6, 0.12), M.trim, [(i / 6 - 0.5) * 15.4, 1.35, s * 5.3]);
      b.add(beam(15.4, 0.08, 0.08), M.trim, [0, 0.95, s * 5.3]);
    }
    b.add(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 22), M.steel, [9.6, 1.2, -1]);
    b.add(new THREE.ConeGeometry(1.85, 0.5, 22), M.steel, [9.6, 2.75, -1]);
  });
  for (let i = 0; i < 13; i++) {
    const [x, z] = [55 + ((i * 29) % 30), -4 + ((i * 17) % 40)];
    const h = 1.5 + ((i * 11) % 7) * 0.42;
    termiteMound(b, M.mound, at(world, x, z), h, i * 1.7);
    world.colliders.push({ x, z, hw: h * 0.4, hd: h * 0.4 });
  }
  roadSign(world, b, 47.5, 9.5, M);
  const rockAt = at(world, -168, 46, -3);
  redRock(b, redStone({ grain: ROCK_GRAIN, foot: [rockAt[1], rockAt[1] + ROCK_FOOT] }), rockAt, [52, 27, 30]);
  world.colliders.push({ x: -168, z: 46, hw: 46, hd: 26 });
  for (let i = 0; i < 5; i++) termiteMound(b, M.mound, at(world, WEST.x + i * 3.4 - 6, WEST.z + Math.sin(i * 4) * 9), 1.6 + (i % 3) * 0.6, i * 3.1);
  boardFence(world, b, [[-72, -10], [-76, 20], [-70, 58]], { material: wood(0x8d8273, { rotate: true }), every: 4, post: [0.15, 1.4], rails: [0.4, 0.8, 1.15], rail: [0.035, 0.03] });
}
