// Alpes, Canada, Islande : chapelle à bulbe, greniers sur pilotis et télécabine ; élévateur à grain, cabane de rondins et
// clôture en zigzag ; geyser qui fume, église au toit rouge et champ de lave.

import * as THREE from 'three';

import { stillWater } from '../../stillWater.js';
import { boulders } from '../boulders.js';
import { beam, hay, iron, painted, plain, rod, roofing, roundBale, stone, wood, WOOD } from '../propKit.js';
import { MeshBatch } from '../shapes.js';
import { at, boardFence, church, EAST, gableRoof, glass, house, onGround, SOUTH, WEST } from './kit.js';
import { plume, shuttles } from './movers.js';

const FACE_NORTH = Math.PI;
const FACE_WEST = -Math.PI / 2;
// L'eau du geyser : turquoise, de plus en plus profonde vers le milieu ; seul le ciel s'y voit (stillWater.js).
const POOL = { color: 0x2f8f9c, half: [3.1, 3.1], round: 3.1, depth: 1.5, floor: 0x1b7f94, wall: 0x5f9f9e, murk: [1.3, 0.28, 0.22], ripple: [0.5, 0.05] };
const RIM = { from: 2.8, over: 0.04, under: -0.2 }; // (m : le bord de croûte, à fleur d'eau, puis le creux)

/** Un raccard valaisan : grenier de mélèze brûlé par le soleil, sur des pierres rondes qui arrêtent les souris. */
function raccard(world, b, M, spot, turn) {
  const [w, d, h, lift] = [4.4, 4.2, 2.9, 1.1];
  onGround(world, b, { ...spot, turn, w, d }, () => {
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      b.add(new THREE.CylinderGeometry(0.14, 0.2, lift + 0.8, 8), M.wood, [sx * 1.7, lift / 2 - 0.4, sz * 1.6]);
      b.add(new THREE.CylinderGeometry(0.52, 0.46, 0.14, 12), M.stone, [sx * 1.7, lift + 0.05, sz * 1.6]);
    }
    b.local([0, lift + 0.12, 0], 0, () => {
      b.add(new THREE.BoxGeometry(w, h, d), M.wood, [0, h / 2, 0]);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(w + 0.36, 0.05, 0.05), M.dark, [0, 0.3 + i * 0.32, (s * d) / 2]);
      for (const s of [-1, 1]) b.add(new THREE.ShapeGeometry(new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, 1.5]].map((p) => new THREE.Vector2(...p)))), M.wood, [(s * w) / 2, h, 0], [0, (s * Math.PI) / 2, 0]);
      gableRoof(b, M.slab, [w, d, h], 1.5, 0.7, 0.2);
      b.add(beam(1, 1.7, 0.1), M.dark, [0, 1, d / 2 + 0.02]);
      b.add(beam(w + 0.9, 0.1, 0.9), M.wood, [0, 0.02, d / 2 + 0.4]);
    });
  });
}

/** Une cabine de télécabine, pendue à son câble (origine : le câble). */
function gondola(group, line) {
  const b = new MeshBatch();
  const [red, pane, dark] = [painted(0xa62a24, { roughness: 0.4 }), plain(0x2f3a42, 0.15), iron()];
  b.add(new THREE.BoxGeometry(0.08, 1.5, 0.08), dark, [0, -0.7, 0]);
  b.add(beam(1.5, 0.85, 1.9, 0.12), red, [0, -2.65, 0]);
  b.add(beam(1.44, 0.75, 1.84, 0.1), pane, [0, -1.9, 0]);
  b.add(beam(1.56, 0.16, 1.96, 0.06), red, [0, -1.45, 0]);
  const cabin = new THREE.Group();
  b.build(cabin);
  for (const part of cabin.children) group.add(shuttles({ ...line, geometry: part.geometry, material: part.material }));
}

export function alps(world, b, group) {
  const M = { wall: painted(0xeee8da, { roughness: 0.95, relief: 1 }), roof: roofing(0x5a5550), trim: painted(0xcfc4ae), door: wood(0x5b3f2b), glass: glass(), dark: plain(0x2a211a, 0.9) };
  const base = stone(0x9a9488);
  onGround(world, b, { ...SOUTH, turn: FACE_NORTH + 0.5, w: 6, d: 15, base }, () => {
    b.local([0, 0, 4], 0, () => church(b, M, { nave: [5.6, 10.5, 4], roofH: 3, tower: [3.2, 9.5], top: 'bulb' }));
  });
  const R = { wood: wood(0x5a3f2b), stone: base, slab: roofing(0x6b665e), dark: M.dark };
  raccard(world, b, R, { x: 63, z: 9 }, FACE_WEST + 0.3);
  raccard(world, b, R, { x: 67, z: 20 }, FACE_WEST - 0.2);
  raccard(world, b, R, { x: 75, z: 12 }, FACE_WEST + 0.6);
  boardFence(world, b, [[50, -6], [54, 10], [52, 30], [58, 44]], { material: wood(WOOD.grey), post: [0.12, 1.2], rails: [0.5, 0.95], rail: [0.12, 0.05] });
  // télécabine : gare du bas, deux pylônes, et la ligne qui monte
  const [from, to] = [at(world, WEST.x + 14, WEST.z + 3, 6.4), at(world, -197, 16, 9)];
  onGround(world, b, { x: WEST.x + 16, z: WEST.z + 3, turn: Math.PI / 2, w: 7, d: 6, base }, () => house(b, { ...M, wall: R.wood }, [7, 6, 4.2], { roofH: 1.8, over: 0.9, cols: 3, door: 0 }));
  const steel = plain(0x8d9499, 0.45, { metalness: 0.4 });
  for (const t of [0.22, 0.62]) {
    const [x, y, z] = [0, 1, 2].map((k) => from[k] + (to[k] - from[k]) * t);
    b.add(new THREE.CylinderGeometry(0.24, 0.42, y - world.heightAt(x, z) + 1, 9), steel, [x, (y + world.heightAt(x, z)) / 2 - 0.3, z]);
    b.add(beam(0.3, 0.3, 2.6), steel, [x, y + 0.1, z]);
  }
  for (const s of [-0.8, 0.8]) rod(b, iron(), [from[0], from[1], from[2] + s], [to[0], to[1], to[2] + s], 0.035, 4);
  gondola(group, { from, to, count: 8, speed: 3.2 });
}

/** Élévateur à grain des Prairies : haute tour de planches aux épaules penchées, son appentis, sa rampe. */
function grainElevator(b, M) {
  b.add(beam(6.4, 11, 6.4), M.red, [0, 5.5, 0]);
  gableRoof(b, M.roof, [6.4, 6.4, 11], 1.4, 0.15);
  for (const s of [-1, 1]) b.add(new THREE.ShapeGeometry(new THREE.Shape([[-3.2, 0], [3.2, 0], [1.6, 1.4], [-1.6, 1.4]].map((p) => new THREE.Vector2(...p)))), M.red, [s * 3.2, 11, 0], [0, (s * Math.PI) / 2, 0]);
  b.add(beam(6.4, 4.6, 3), M.red, [0, 13.6, 0]);
  b.local([0, 11.3, 0], 0, () => {
    for (const s of [-1, 1]) b.add(new THREE.ShapeGeometry(new THREE.Shape([[-1.5, 0], [1.5, 0], [0, 1.3]].map((p) => new THREE.Vector2(...p)))), M.red, [s * 3.2, 4.6, 0], [0, (s * Math.PI) / 2, 0]);
    gableRoof(b, M.roof, [6.4, 3, 4.6], 1.3, 0.2);
  });
  b.add(beam(5, 4, 4.6), M.red, [5.4, 2, 0]);
  b.add(beam(5.4, 0.16, 5.2), M.roof, [5.6, 4.2, 0], [0, 0, -0.12]);
  b.add(beam(2.8, 3, 0.12), M.dark, [5.4, 1.5, 2.32]);
  b.add(beam(3.4, 1.1, 0.08), M.white, [0, 9.2, 3.24]);
  b.add(beam(0.9, 1.1, 0.08), M.dark, [0, 14.4, 1.54]);
}

/** Cabane de rondins, son drapeau rouge et blanc au mât. */
function logCabin(world, b, M) {
  onGround(world, b, { ...EAST, turn: FACE_WEST + 0.35, w: 7.4, d: 5.6, base: M.stone }, () => {
    house(b, { ...M, wall: M.log }, [7.4, 5.6, 2.6], { roofH: 2.1, over: 0.8, cols: 3, door: 0, chimneys: [0.4] });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      b.add(new THREE.CylinderGeometry(0.15, 0.15, 8.1, 7).rotateZ(Math.PI / 2), M.log, [0, 0.16 + i * 0.29, s * 2.8]);
      b.add(new THREE.CylinderGeometry(0.15, 0.15, 6.3, 7).rotateX(Math.PI / 2), M.log, [s * 3.7, 0.3 + i * 0.29, 0]);
    }
  });
  const [x, y, z] = at(world, 58, 7);
  rod(b, M.white, [x, y - 0.3, z], [x, y + 8.5, z], 0.06, 7);
  for (const [u, m] of [[0.4, M.flag], [2, M.flag]]) b.add(new THREE.BoxGeometry(0.03, 1.6, 0.8), m, [x, y + 7.6, z + u + 0.05]);
  b.add(new THREE.BoxGeometry(0.03, 1.6, 0.8), M.white, [x, y + 7.6, z + 1.25]);
  // (la feuille d'érable, en quelques pointes)
  const leaf = new THREE.Shape([[0, -0.5], [0.05, -0.2], [0.34, -0.26], [0.27, -0.12], [0.5, 0.1], [0.36, 0.14], [0.38, 0.32], [0.17, 0.2], [0.13, 0.36], [0, 0.55]].map(([a, c]) => new THREE.Vector2(a, c)).concat([[-0.13, 0.36], [-0.17, 0.2], [-0.38, 0.32], [-0.36, 0.14], [-0.5, 0.1], [-0.27, -0.12], [-0.34, -0.26], [-0.05, -0.2]].map(([a, c]) => new THREE.Vector2(a, c))));
  for (const s of [-1, 1]) b.add(new THREE.ShapeGeometry(leaf), M.flag, [x + s * 0.025, y + 7.6, z + 1.25], [0, (s * Math.PI) / 2, 0], [0.9, 0.9, 0.9]);
}

export function canada(world, b) {
  const M = {
    red: wood(0x8a4a38, { rotate: true }), roof: roofing(0x55605c, 'metal'), dark: plain(0x231f1c, 0.9), white: painted(0xece8de), log: wood(0x7b5a3c),
    trim: painted(0xe4ded0), door: wood(0x5b3f2b), glass: glass(), stone: stone(0x9a9488), flag: painted(0xb3221e),
  };
  M.chimney = M.stone;
  onGround(world, b, { ...SOUTH, turn: FACE_NORTH - 0.45, w: 12, d: 7, base: M.stone }, () => grainElevator(b, M));
  logCabin(world, b, M);
  // clôture en zigzag, au couchant et devant la cabane
  const zigzag = ([ax, az], [bx, bz], n) => Array.from({ length: n + 1 }, (_, i) => {
    const [t, side] = [i / n, i % 2 ? 0.7 : -0.7];
    const len = Math.hypot(bx - ax, bz - az);
    return [ax + (bx - ax) * t - ((bz - az) / len) * side, az + (bz - az) * t + ((bx - ax) / len) * side];
  });
  const grey = { material: wood(WOOD.grey), every: 9, post: [0.16, 1.5], rails: [0.25, 0.55, 0.85, 1.15], rail: [0.13, 0.12] };
  boardFence(world, b, zigzag([-74, 0], [-76, 66], 24), grey);
  boardFence(world, b, zigzag([50, -10], [52, 34], 16), grey);
  const straw = hay();
  for (const [x, z, r] of [[-84, 30, 0.4], [-90, 38, 1.2], [-97, 31, 0.1], [-88, 48, 2], [-101, 45, 0.7], [-108, 36, 1.5], [-96, 57, 0.9]]) {
    b.add(roundBale(1, 1.7, x), straw, at(world, x, z), [0, r, 0]);
    world.colliders.push({ x, z, hw: 0.9, hd: 0.9, small: true });
  }
}

const GEYSER = { every: 20, lasts: 9 }; // (s : entre deux jaillissements, et leur durée)
/** Force du jaillissement (0 à 1) à l'instant t. */
const eruption = (t) => {
  const k = (t % GEYSER.every) / GEYSER.lasts;
  return k < 1 ? Math.min(1, k * 7) * (1 - k) ** 0.6 : 0;
};

/**
 * Une nappe de concrétions minérales : un disque de rayon r qui suit le terrain et bombe de rise (m) en son milieu ; waterY :
 * le niveau du bassin qu'elle entoure (elle est alors creuse, et le bord de l'eau est plat et rond : seul le dehors festonne).
 */
function sinter(world, b, material, [x, z], { r, rise, waterY = null }) {
  const geo = new THREE.RingGeometry(0.01, r, 26, 5).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [px, pz] = [p.getX(i), p.getZ(i)];
    const out = Math.hypot(px, pz) / r;
    const isOuter = out > 0.99;
    const isPool = waterY !== null && !isOuter;
    const edge = isPool ? 1 : 1 + Math.sin(Math.atan2(pz, px) * 5 + r) * 0.07;
    const [gx, gz] = [x + px * edge, z + pz * edge];
    let y = world.heightAt(gx, gz) + rise * (1 - out ** 3) + (isOuter ? -0.1 : 0);
    if (isPool) y = waterY + (out * r > RIM.from ? RIM.over : RIM.under);
    p.setXYZ(i, gx, y, gz);
  }
  geo.computeVertexNormals();
  b.add(geo, material);
}

/** Le geyser : un bassin turquoise dans sa croûte blanche, qui fume, et jaillit toutes les demi-minutes. */
function geyser(world, b, group) {
  const { x, z } = SOUTH;
  const [px, y, pz] = at(world, x, z - 6);
  const crust = plain(0xb3a083, 0.9);
  const pool = [px, y + 0.47, pz];
  sinter(world, b, plain(0x8f6f4c, 0.95), [x, z - 6], { r: 8.6, rise: 0.16 });
  sinter(world, b, crust, [x, z - 6], { r: 6.4, rise: 0.3 });
  sinter(world, b, plain(0xd6d0c0, 0.8), [x, z - 6], { r: 4, rise: 0.46, waterY: pool[1] });
  b.add(new THREE.CircleGeometry(POOL.half[0], 28).rotateX(-Math.PI / 2), stillWater({ ...POOL, at: pool }), pool);
  world.colliders.push({ x, z: z - 6, hw: 4, hd: 4, small: true });
  const steam = plume({ count: 26, tall: 15, wide: 5, thick: 0.6, pace: 0.07, drift: 7 });
  const jet = plume({ count: 44, tall: 22, wide: 2.6, thick: 0.95, pace: 0.55, drift: 2.5, gate: eruption });
  for (const m of [steam, jet]) {
    m.position.set(px, y + 0.5, pz);
    group.add(m);
  }
  // d'autres fumerolles, plus loin
  for (const [fx, fz] of [[-9, 92], [17, 96]]) {
    const f = plume({ count: 10, tall: 8, wide: 3, thick: 0.45, pace: 0.09, drift: 4.5 });
    f.position.set(...at(world, fx, fz, 0.1));
    group.add(f);
    sinter(world, b, crust, [fx, fz], { r: 2.6, rise: 0.2 });
  }
}

export function iceland(world, b, group) {
  geyser(world, b, group);
  const M = { wall: painted(0xeceae2), roof: painted(0xa52f28), trim: painted(0xf2efe6), door: painted(0xa52f28), glass: glass(), dark: plain(0x24252a, 0.9) };
  onGround(world, b, { ...EAST, turn: FACE_WEST + 0.4, w: 5.6, d: 13, base: stone(0x57524d) }, () => {
    b.local([0, 0, 3.6], 0, () => church(b, M, { nave: [5.2, 9, 3.2], roofH: 2.9, tower: [2.6, 6.4], top: 'spire', tall: 4.4 }));
  });
  // champ de lave noire et moussue, cairns, au couchant
  const lava = [];
  for (let i = 0; i < 46; i++) {
    const [x, z] = [-76 - ((i * 37) % 46), 14 + ((i * 53) % 50)];
    const s = 0.9 + ((i * 7) % 10) * 0.22;
    lava.push({ x, z, y: world.heightAt(x, z) - s * 0.2, s, flat: 0.62, r: i });
    if (s > 1.5) world.colliders.push({ x, z, hw: s * 0.8, hd: s * 0.8, small: true });
  }
  group.add(boulders(lava, { color: new THREE.Color(0x5e5955), moss: new THREE.Color(0x7a8538), detail: 3 }));
  const black = plain(0x3d3a38, 0.95);
  for (const [x, z] of [[-72, 40], [-66, 60], [-80, 22]]) for (let i = 0; i < 6; i++) b.add(new THREE.DodecahedronGeometry(0.62 - i * 0.08).scale(1.2, 0.6, 1), black, at(world, x, z, 0.25 + i * 0.5), [0, i * 1.7, 0]);
}
