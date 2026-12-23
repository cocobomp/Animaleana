// Ce qui fait reconnaître un lieu de voyage au premier coup d'œil : lanternes de pierre au Japon, murets en Angleterre,
// barrières blanches et grange à lanternon au Kentucky, éolienne de pompage dans la Pampa et le bush, chalet d'alpage,
// maisons de tourbe en Islande, barque en Bretagne… Le long du gîte (là où l'on ne passe pas) ou au large de la cour.

import * as THREE from 'three';

import { stoneBlock } from '../valleyShapes.js';
import { outbuilding } from './buildings.js';
import { beam, hay, iron, painted, PAINT, plain, rawStone, rod, roundBale, stone, wood, WOOD, zinc } from './propKit.js';
import { MeshBatch } from './shapes.js';
import { yardKit } from './yardKit.js';

/** Contre la façade du gîte : [objet de yardKit.js, le long du mur, recul, lacet, échelle]. */
const DOORSTEP = {
  bretagne: [['crate', -3.4, 0.35, 0.05, 0.95], ['crate', -2.5, 0.36, -0.1, 0.8], ['bucket', 2.1, 0.35, 0.4, 0.8], ['boots', 1.6, 0.3, 0.2, 0.95]],
  alpes: [['bench', 2.9, 0.4, 0, [0.72, 0.96, 0.8]], ['barrel', -4.1, 0.42, 0, 0.8], ['bucket', 1.5, 0.35, 0.4, 0.75]],
  islande: [['barrel', -3.9, 0.42, 0, 0.85], ['spade', 1.35, 0.14, 0, 1], ['boots', 1.7, 0.3, -0.2, 0.95]],
  canada: [['crate', 3.6, 0.35, 0.05, 1], ['barrel', 2.6, 0.42, 0, 0.8], ['spade', -1.4, 0.16, 0, 1]],
  japon: [['bucket', -1.5, 0.35, 0.3, 0.8]],
  angleterre: [['bench', -2.8, 0.4, 0, [0.72, 0.96, 0.8]], ['pot', 1.4, 0.35, 0, 1.9], ['pot', -1.3, 0.35, 1, 1.7], ['can', 1.95, 0.35, 1.2, 1.2], ['boots', 2.5, 0.3, 0.3, 0.95]],
  andalousie: [['pot', -1.4, 0.4, 0, 2.6], ['pot', 1.4, 0.4, 2, 2.6], ['pot', 2.1, 0.34, 1, 1.7], ['pot', -4, 0.36, 1, 2], ['barrel', 3.9, 0.42, 0, 0.8]],
  kentucky: [['bench', -2.8, 0.4, 0, [0.72, 0.96, 0.8]], ['bench', 2.8, 0.4, 0, [0.72, 0.96, 0.8]], ['pot', 1.35, 0.34, 0, 1.9], ['pot', -1.35, 0.34, 0, 1.9]],
  pampa: [['barrel', -3.9, 0.42, 0, 0.85], ['bench', 2.8, 0.4, 0, [0.72, 0.96, 0.8]], ['bucket', -3.2, 0.34, 0, 0.8]],
  australie: [['barrel', -3.8, 0.42, 0, 0.9], ['barrel', -3, 0.42, 1, 0.9], ['tyre', 3.4, 0.16, 0, 1], ['crate', 2.4, 0.35, 0, 0.9]],
};
/** Pots garnis : la plante qui sort du pot. */
const POT_RIM = 0.19;
const LODGE_AT = { x: 0, z: -16, front: 3.5 };
/** Où se dresse le repère du lieu (au large de la cour), et la place à garder libre autour (m). */
const LANDMARK_AT = { x: 27, z: -42, r: 9 };

const at = (world, x, z, y = 0) => [x, world.heightAt(x, z) + y, z];

function doorstep(world, b, id) {
  const put = yardKit(b);
  if (!put) return;
  for (const [key, lx, out, rot, scale] of DOORSTEP[id] ?? []) {
    const p = at(world, LODGE_AT.x + lx, LODGE_AT.z + LODGE_AT.front + out);
    put(key, p, key === 'tyre' || key === 'spade' ? [-0.16, rot, 0] : rot, scale);
    if (key !== 'pot') continue;
    const s = scale / 1.75;
    put('gazania', [p[0], p[1] + POT_RIM * scale, p[2]], lx, 3 * s);
    put('fern', [p[0], p[1] + POT_RIM * scale - 0.02, p[2]], lx + 1, 0.8 * s);
  }
}

/** Bûches rangées contre le mur du gîte, sous l'avancée du toit. */
function firewood(world, b, lx, length) {
  const log = wood(WOOD.mid);
  const cut = plain(0xb8976b, 0.9);
  const [x0, y0, z0] = at(world, LODGE_AT.x + lx, LODGE_AT.z + LODGE_AT.front + 0.32);
  for (let row = 0; row < 6; row++) {
    for (let i = 0; i < Math.floor(length / 0.19) - (row % 2); i++) {
      const r = 0.085 + ((i * 7 + row * 3) % 4) * 0.006;
      const p = [x0 + i * 0.19 + (row % 2) * 0.095, y0 + 0.1 + row * 0.165, z0];
      b.add(new THREE.CylinderGeometry(r, r, 0.42, 7, 1, true), log, p, [Math.PI / 2, 0, 0]);
      b.add(new THREE.CircleGeometry(r, 7), cut, [p[0], p[1], p[2] + 0.21]);
    }
  }
}

/** Lanterne de jardin japonaise en granit. */
function stoneLantern(b, M, [x, y, z], s = 1) {
  b.local([x, y, z], 0.3, () => {
    const add = (geo, h, m = M.granite) => b.add(geo.scale(s, s, s), m, [0, h * s, 0]);
    add(new THREE.CylinderGeometry(0.26, 0.32, 0.16, 6), 0.08);
    add(new THREE.CylinderGeometry(0.1, 0.13, 0.72, 10), 0.5);
    add(new THREE.CylinderGeometry(0.27, 0.15, 0.13, 6), 0.92);
    add(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 6), 1.1, M.dark);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.add(new THREE.BoxGeometry(0.05 * s, 0.25 * s, 0.05 * s), M.granite, [Math.sin(a) * 0.17 * s, 1.1 * s, Math.cos(a) * 0.17 * s], [0, a, 0]);
    }
    add(new THREE.CylinderGeometry(0.07, 0.4, 0.2, 6), 1.32);
    add(new THREE.SphereGeometry(0.075, 8, 6).scale(1, 1.3, 1), 1.47);
  });
}

function japan(world, b) {
  const M = { granite: rawStone(0x8f8d86), dark: plain(0x2a2620, 1) };
  for (const x of [-2.1, 2.1]) stoneLantern(b, M, at(world, x, LODGE_AT.z + LODGE_AT.front + 0.42), 0.95);
  for (const [x, z] of [[26, -20], [29.5, -26], [31, -33]]) stoneLantern(b, M, at(world, x, z), 1.35);
}

/** Un muret de pierres sèches le long de points [x, z], posé sur le terrain. */
function dryWall(world, b, points, material) {
  let seed = 3;
  for (let i = 0; i < points.length - 1; i++) {
    const [[ax, az], [bx, bz]] = [points[i], points[i + 1]];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.round(len / 2.2);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const [x, y, z] = at(world, ax + (bx - ax) * t, az + (bz - az) * t);
      b.add(stoneBlock(len / n + 0.15, 1.35, 0.5, seed++), material, [x, y + 0.28, z], [0, -Math.atan2(bz - az, bx - ax), 0]);
    }
  }
}

function england(world, b) {
  dryWall(world, b, [[-58, -34], [-30, -38], [-8, -36], [14, -40], [40, -36], [62, -40]], stone(0xb5a27c));
  dryWall(world, b, [[14, -40], [18, -66], [10, -92]], stone(0xb5a27c));
}

/** Barrière blanche à trois lisses (pays des pur-sang), le long de points [x, z]. */
function whiteFence(world, b, points) {
  const white = painted(0xe4e0d5);
  for (let i = 0; i < points.length - 1; i++) {
    const [[ax, az], [bx, bz]] = [points[i], points[i + 1]];
    const n = Math.round(Math.hypot(bx - ax, bz - az) / 3);
    for (let k = 0; k < n; k++) {
      const p = at(world, ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      const q = at(world, ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n);
      b.add(new THREE.BoxGeometry(0.13, 1.5, 0.13), white, [p[0], p[1] + 0.7, p[2]]);
      const flat = Math.hypot(q[0] - p[0], q[2] - p[2]);
      const turn = new THREE.Euler(0, -Math.atan2(q[2] - p[2], q[0] - p[0]), Math.atan2(q[1] - p[1], flat), 'YZX');
      for (const h of [0.45, 0.87, 1.29]) b.add(new THREE.BoxGeometry(Math.hypot(flat, q[1] - p[1]), 0.13, 0.04), white, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + h, (p[2] + q[2]) / 2], turn);
    }
  }
}

/** Pose un bâtiment du décor (chantier s de buildings.js) et son obstacle. */
function raise(world, group, s, { x, z, turn }) {
  // (posé au plus haut de son terrain, sur un socle de pierre qui rattrape la pente)
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => {
    const [lx, lz] = [(sx * s.w) / 2, (sz * s.d) / 2];
    return world.heightAt(x + lx * Math.cos(turn) + lz * Math.sin(turn), z - lx * Math.sin(turn) + lz * Math.cos(turn));
  }));
  const top = Math.max(...corners);
  const drop = top - Math.min(...corners) + 0.4;
  s.b.add(new THREE.BoxGeometry(s.w + 0.3, drop, s.d + 0.3), s.M.stone, [0, -drop / 2 + 0.05, 0]);
  s.b.build(s.g);
  s.g.position.set(x, top, z);
  s.g.rotation.y = turn;
  group.add(s.g);
  const swap = Math.abs(Math.sin(turn)) > 0.7;
  world.colliders.push({ x, z, hw: (swap ? s.d : s.w) / 2 + 0.3, hd: (swap ? s.w : s.d) / 2 + 0.3 });
}

function kentucky(world, b, group) {
  whiteFence(world, b, [[-60, -34], [-32, -34], [-9, -34], [12, -34], [44, -34], [66, -34]]);
  whiteFence(world, b, [[12, -34], [12, -60], [12, -86]]);
  const barn = outbuilding([14, 9, 4], { wall: 0xe4e0d5, roof: 0x3f4a46, roofH: 3.4, doorW: 3, doorColor: 0x2a3f37 });
  // lanternon d'aération sur le faîte, avec sa girouette
  const top = 4 + 3.4;
  barn.b.add(beam(1.5, 1.1, 1.5), barn.M.wall, [0, top + 0.4, 0]);
  for (const s of [-1, 1]) barn.b.add(new THREE.BoxGeometry(1, 0.6, 0.04), barn.M.dark, [0, top + 0.5, s * 0.76]);
  barn.b.add(new THREE.ConeGeometry(1.3, 0.9, 4), barn.M.roof, [0, top + 1.4, 0], [0, Math.PI / 4, 0]);
  rod(barn.b, barn.M.iron, [0, top + 1.8, 0], [0, top + 2.7, 0], 0.025);
  barn.b.add(beam(0.8, 0.14, 0.02), barn.M.iron, [0, top + 2.45, 0]);
  raise(world, group, barn, { ...LANDMARK_AT, z: -46, turn: -0.35 });
}

/** Éolienne de pompage : tour en treillis, roue à pales, gouvernail, et sa cuve de tôle. */
function windpump(world, b, { x, z }) {
  const metal = zinc(0x9aa3a6, { side: THREE.DoubleSide });
  const dark = iron();
  const H = 9.5;
  b.local(at(world, x, z), 0.5, () => {
    const leg = (sx, sz, t) => [sx * (1.25 - 1.08 * t), H * t, sz * (1.25 - 1.08 * t)];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corners.forEach(([sx, sz], i) => {
      const [nx, nz] = corners[(i + 1) % 4];
      rod(b, metal, [sx * 1.25, -0.4, sz * 1.25], leg(sx, sz, 1), 0.05, 5);
      for (let k = 0; k < 5; k++) {
        const [t0, t1] = [k / 5, (k + 1) / 5];
        rod(b, metal, leg(sx, sz, t1), leg(nx, nz, t1), 0.025, 4);
        rod(b, metal, leg(sx, sz, t0), leg(nx, nz, t1), 0.016, 4);
      }
    });
    rod(b, dark, [0, H - 0.2, -0.5], [0, H + 0.35, 0.9], 0.07, 7);
    b.local([0, H + 0.3, 0.85], 0, () => {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const blade = new THREE.PlaneGeometry(0.34, 1.05).rotateY(0.5).translate(0, 1.0, 0).rotateZ(a);
        b.add(blade, metal);
      }
      for (const r of [0.55, 1.45]) b.add(new THREE.TorusGeometry(r, 0.018, 4, 30), dark);
      b.add(new THREE.SphereGeometry(0.13, 8, 6), dark);
    });
    b.add(new THREE.PlaneGeometry(1.5, 0.75).rotateY(Math.PI / 2), painted(PAINT.oxblood, { side: THREE.DoubleSide }), [0, H + 0.25, -1.9]);
    rod(b, dark, [0, H + 0.2, -0.3], [0, H + 0.25, -1.4], 0.03, 5);
    // cuve ronde, cerclée, pleine d'eau
    b.add(new THREE.CylinderGeometry(2.1, 2.1, 1.5, 26, 1, true), metal, [4.6, 0.55, 0.6]);
    for (const h of [0.35, 0.8, 1.3]) b.add(new THREE.TorusGeometry(2.11, 0.035, 5, 30), metal, [4.6, h, 0.6], [Math.PI / 2, 0, 0]);
    b.add(new THREE.CircleGeometry(2.08, 26).rotateX(-Math.PI / 2), plain(0x2b474c, 0.07, { envMapIntensity: 1.4 }), [4.6, 1.12, 0.6]);
    rod(b, metal, [0.4, 1.7, 0.3], [2.9, 1.5, 0.6], 0.04, 6);
  });
  world.colliders.push({ x, z, hw: 1.5, hd: 1.5 }, { x: x + 4.3, z: z - 1.7, hw: 2.1, hd: 2.1 });
}

function pampa(world, b) {
  windpump(world, b, LANDMARK_AT);
  // clôture de fil : des piquets de bois tordus à perte de vue
  const post = wood(WOOD.grey, { rotate: true });
  const line = iron();
  for (let x = -64; x < 64; x += 4) {
    const p = at(world, x, -34);
    const q = at(world, x + 4, -34);
    b.add(new THREE.CylinderGeometry(0.06, 0.08, 1.6, 6), post, [p[0], p[1] + 0.65, p[2]], [((x * 7) % 5) * 0.02, 0, ((x * 3) % 5) * 0.025]);
    for (const h of [0.45, 0.85, 1.25]) rod(b, line, [p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.008, 3);
  }
}

function alps(world, b, group) {
  firewood(world, b, -3.55, 2);
  const chalet = outbuilding([6.4, 5.4, 2.6], { wall: 0x5f4431, roof: 0x5e5a54, roofH: 1.9, overhang: 1.1, trimColor: 0x7a5c40, doorColor: 0x4a3322, logs: true });
  raise(world, group, chalet, { x: 30, z: -44, turn: -0.5 });
}

function canada(world, b, group) {
  firewood(world, b, -4.1, 2.1);
  const barn = outbuilding([11, 8, 3.8], { wallTex: 'planks', wall: 0x8a4a38, roof: 0x4a5c52, roofTex: 'metal', roofH: 3.6, doorW: 2.8, doorColor: 0x5f3a2c });
  raise(world, group, barn, { ...LANDMARK_AT, turn: -0.4 });
  for (const [x, z, r] of [[17, -36, 0.4], [18.6, -37, 1.2], [-20, -34, 0.2]]) b.add(roundBale(0.8, 1.4, x), hay(), at(world, x, z), [0, r, 0]);
}

/** Maisons de tourbe : pignons de bois sombre, murs et toit d'herbe qui descendent jusqu'au sol. */
function iceland(world, b) {
  const turf = painted(0x6b6d45, { roughness: 1, relief: 1.6 });
  turf.userData.snow = 0.2;
  const board = wood(0x4a3d33, { rotate: true });
  const trim = painted(0xd9d4c8);
  const dark = plain(0x1c1a18, 0.6);
  [[21, -38], [26.4, -39], [31.8, -40]].forEach(([x, z], i) => {
    b.local(at(world, x, z), -0.18, () => {
      const tri = (w, h) => new THREE.Shape([[-w, -0.6], [w, -0.6], [w * 0.92, 0.9], [0, h], [-w * 0.92, 0.9]].map((p) => new THREE.Vector2(...p)));
      b.add(new THREE.ExtrudeGeometry(tri(2.65, 3.5), { depth: 6, bevelEnabled: true, bevelSize: 0.18, bevelThickness: 0.18, bevelSegments: 2 }), turf, [0, 0, -6]);
      b.add(new THREE.ExtrudeGeometry(tri(1.75, 3.05), { depth: 0.12, bevelEnabled: false }), board, [0, 0, 0.2]);
      for (const s of [-1, 1]) b.add(beam(0.12, 2.75, 0.08), trim, [s * 0.83, 2.02, 0.36], [0, 0, s * 0.665]);
      b.add(beam(0.9, 1.7, 0.06), i === 1 ? painted(PAINT.oxblood) : dark, [i === 1 ? 0 : 0.45, 0.75, 0.34]);
      if (i !== 1) b.add(beam(0.6, 0.6, 0.06), trim, [-0.65, 1.1, 0.34]);
      if (i !== 1) b.add(new THREE.BoxGeometry(0.46, 0.46, 0.05), dark, [-0.65, 1.1, 0.36]);
    });
    world.colliders.push({ x: x + 0.5, z: z - 2.8, hw: 2.9, hd: 3.4 });
  });
}

/** Portail andalou : un mur blanc chaulé, son arche et sa petite cloche sous des tuiles. */
function andalusia(world, b, group) {
  const lime = painted(0xf1ece0, { roughness: 0.95, relief: 1 });
  const tile = outbuilding([7, 5, 2.8], { wallTex: 'plaster', wall: 0xf3eee2, roof: 0xa5603f, roofTex: 'tiles', roofH: 1.3, trimColor: 0xc49a55, overhang: 0.35, doorColor: 0x35618a });
  raise(world, group, tile, { x: 32, z: -44, turn: -0.4 });
  const shape = new THREE.Shape([[-4.5, -0.8], [4.5, -0.8], [4.5, 2.3], [2, 2.6], [1.6, 4.2], [0, 4.9], [-1.6, 4.2], [-2, 2.6], [-4.5, 2.3]].map((p) => new THREE.Vector2(...p)));
  const gate = new THREE.Path();
  gate.moveTo(-1.25, -0.7);
  gate.lineTo(-1.25, 1.9);
  gate.absarc(0, 1.9, 1.25, Math.PI, 0, true);
  gate.lineTo(1.25, -0.7);
  const niche = new THREE.Path();
  niche.absarc(0, 3.85, 0.42, 0, Math.PI * 2, true);
  shape.holes.push(gate, niche);
  b.local(at(world, 20, -38), 0.1, () => {
    b.add(new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 14 }), lime, [0, 0, -0.27]);
    b.add(new THREE.CylinderGeometry(0.1, 0.24, 0.34, 12), plain(0x8a6a35, 0.4, { metalness: 0.7 }), [0, 3.85, 0]);
    const cap = painted(0xa5603f);
    for (const s of [-1, 1]) b.add(beam(2.5, 0.12, 0.85), cap, [s * 3.25, 2.55, 0], [0, 0, -s * 0.12]);
  });
  world.colliders.push({ x: 17.1, z: -38, hw: 1.7, hd: 0.5 }, { x: 22.9, z: -38.4, hw: 1.7, hd: 0.5 });
}

/** Barque de pêche tirée au sec, ses avirons posés en travers, et des casiers. */
function brittany(world, b) {
  const hull = painted(0x3f6486, { side: THREE.DoubleSide });
  const rim = painted(0xe2ddd2);
  const inside = wood(WOOD.light);
  const [x, y, z] = at(world, 31, -20);
  b.local([x, y + 0.05, z], 0.9, () => {
    // (coque : des couples, de la poupe carrée à l'étrave relevée)
    const N = 12;
    const M = 10;
    const pos = [];
    const rail = [[], []];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const half = 0.86 * Math.sin(Math.PI * (0.3 + 0.7 * t)) ** 0.75 * (t > 0.985 ? 0.05 : 1);
      const top = 0.72 + 0.4 * t ** 3;
      for (let j = 0; j <= M; j++) {
        const a = (j / M) * Math.PI;
        pos.push([-Math.cos(a) * half, top - Math.sin(a) ** 0.7 * (top - 0.3 * t ** 5), (t - 0.5) * 4.6]);
      }
      rail[0].push(pos[pos.length - M - 1]);
      rail[1].push(pos[pos.length - 1]);
    }
    const tris = [];
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const k = i * (M + 1) + j;
        for (const v of [k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1]) tris.push(...pos[v]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((tris.length / 3) * 2), 2));
    geo.computeVertexNormals();
    b.add(geo, hull);
    for (const side of rail) for (let i = 0; i < N; i++) rod(b, rim, side[i], side[i + 1], 0.035, 5);
    for (const lz of [-1.1, 0.2, 1.3]) b.add(beam(1.5 - Math.max(0, lz) * 0.25, 0.05, 0.26), inside, [0, 0.55, lz]);
    b.add(beam(1.4, 0.55, 0.05), rim, [0, 0.42, -2.28]);
    for (const s of [-1, 1]) rod(b, inside, [s * 0.35, 0.68, -2.1], [s * 0.2, 0.86, 1.6], 0.025, 6);
  });
  world.colliders.push({ x: 31, z: -20, hw: 1.9, hd: 1.7 });
}

const COUNTRY = {
  japon: japan, angleterre: england, kentucky, pampa, australie: (world, b) => windpump(world, b, LANDMARK_AT), alpes: alps, canada, islande: iceland, andalousie: andalusia, bretagne: brittany,
};

/** Ajoute à group le décor propre au lieu de voyage de world (rien à la ferme). Appelé avant les arbres (clearZones). */
export function addPlaceDecor(world, group) {
  const { id } = world.place;
  const b = new MeshBatch();
  doorstep(world, b, id);
  COUNTRY[id]?.(world, b, group);
  world.clearZones.push(LANDMARK_AT, { x: 26, z: -26, r: 8 });
  b.build(group);
}
