// Japon : l'allée de torii rouges, la pagode à trois toits, les rizières en eau et la bambouseraie.

import * as THREE from 'three';

import { mulberry32 } from '../../../sim/rng.js';
import { gfx } from '../../gfx.js';
import { stillWater } from '../../stillWater.js';
import { grassField } from '../grassField.js';
import { beam, hay, painted, plain, rawStone, roofing, wood } from '../propKit.js';
import { at, EAST, glass, house, NORTH, onGround, SOUTH, WEST } from './kit.js';

const FACE_NORTH = Math.PI;
const VERMILION = 0xb23a22;
const TORII = { count: 6, first: 18, apart: 7.8 }; // (m : devant l'arrivée)
// Les linteaux d'un torii se relèvent vers les bouts, coupés en biais : le haut plus long que le bas (m).
const LINTEL = { rise: 0.34, half: 3.2, bend: 2.3, steps: 14 };
const BAMBOO = { high: 110, low: 64 };
// Rizières : bassins (colonnes, rangées), ceux où le riz a poussé (colonne et rangée), plants par bassin en eau.
// water : le niveau de l'eau (m).
const PADDIES = { grid: [4, 4], grown: ['01', '10', '13', '22', '30', '33'], seedlings: { high: 60, low: 34 }, water: 0.2 };
// Une eau presque sans rides sur la boue : la montagne et les fermes s'y voient (stillWater.js).
const PADDY_WATER = { depth: 0.12, floor: 0x6b6248, ripple: [0.35, 0.018], photo: 'rizieres' };

/** Une poutre cintrée comme le faîte d'un torii ; slant : de combien le haut dépasse le bas, à chaque bout. */
function lintel(w, h, d, slant) {
  const geo = new THREE.BoxGeometry(w, h, d, LINTEL.steps, 1, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * (1 + ((p.getY(i) / h) * 2 * slant) / w);
    p.setXY(i, x, p.getY(i) + LINTEL.rise * (Math.abs(x) / LINTEL.half) ** LINTEL.bend);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Un torii : deux poteaux qui s'inclinent, une traverse calée par des coins, deux linteaux cintrés, une tablette au milieu. */
function torii(world, b, M, { x, z, turn = 0, s = 1 }) {
  b.local(at(world, x, z), turn, () => {
    const add = (geo, m, p, r = null) => b.add(geo, m, p.map((v) => v * s), r, [s, s, s]);
    for (const k of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.24, 0.29, 5.6, 14), M.red, [k * 2.15, 2.5, 0], [0, 0, k * 0.045]);
      add(new THREE.CylinderGeometry(0.42, 0.46, 0.7, 14), M.black, [k * 2.28, 0.2, 0]);
      add(new THREE.CylinderGeometry(0.33, 0.3, 0.14, 14), M.black, [k * 2.03, 5.19, 0]);
      for (const side of [-0.33, 0.33]) add(beam(0.17, 0.15, 0.34), M.black, [k * 2.065 + side, 4.62, 0]);
      add(beam(0.5, 0.7, 0.06), M.black, [0, 4.9, k * 0.16]);
      add(beam(0.34, 0.52, 0.03), M.gold, [0, 4.9, k * 0.19]);
    }
    add(lintel(6.2, 0.34, 0.44, 0.1), M.red, [0, 5.4, 0]);
    add(lintel(6.75, 0.24, 0.62, 0.16), M.black, [0, 5.68, 0]);
    add(beam(5.6, 0.34, 0.26), M.red, [0, 4.4, 0]);
    add(beam(0.3, 0.7, 0.24), M.red, [0, 4.9, 0]);
  });
  const [ox, oz] = [Math.cos(turn) * 2.2 * s, -Math.sin(turn) * 2.2 * s];
  for (const k of [-1, 1]) world.colliders.push({ x: x + ox * k, z: z + oz * k, hw: 0.4 * s, hd: 0.4 * s });
}

/** Un toit de pagode : quatre pans creusés, les coins relevés. */
function sweptRoof(half, h, lift) {
  const N = 8;
  const geo = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const out = Math.max(Math.abs(x), Math.abs(z));
    const corner = (Math.min(Math.abs(x), Math.abs(z)) / Math.max(out, 0.01)) ** 3 * out ** 4;
    p.setXYZ(i, x * half, h * (1 - out) ** 1.55 + corner * lift, z * half);
  }
  geo.computeVertexNormals();
  return geo;
}

function pagoda(world, b, M) {
  onGround(world, b, { ...EAST, turn: 0.5, w: 7.4, d: 7.4, base: M.stone }, () => {
    let y = 0;
    [[5.4, 3.2, 4.6], [4.4, 2.6, 3.9], [3.5, 2.4, 3.3]].forEach(([w, h, roof], k) => {
      b.add(beam(w, h, w), M.white, [0, y + h / 2, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const side = (u, v, out) => [Math.sin(a) * out + Math.cos(a) * u, y + v, Math.cos(a) * out - Math.sin(a) * u];
        for (const u of [-0.5, -0.17, 0.17, 0.5]) b.add(beam(0.2, h, 0.2), M.red, side(u * w, h / 2, w / 2), [0, a, 0]);
        b.add(beam(w + 0.2, 0.24, 0.24), M.red, side(0, h - 0.15, w / 2), [0, a, 0]);
        b.add(beam(w * 0.27, h * 0.62, 0.08), k ? M.glass : M.dark, side(0, h * 0.4, w / 2 + 0.03), [0, a, 0]);
        b.add(beam(w + 1, 0.1, 0.1), M.red, side(0, 0.75, w / 2 + 0.5), [0, a, 0]);
      }
      b.add(sweptRoof(roof, 1.7, 0.75), M.roof, [0, y + h, 0]);
      b.add(sweptRoof(roof * 0.985, 1.3, 0.75), M.under, [0, y + h - 0.12, 0]);
      y += h + 1.15;
    });
    b.add(new THREE.CylinderGeometry(0.05, 0.08, 3.4, 8), M.gold, [0, y + 1.9, 0]);
    for (let i = 0; i < 6; i++) b.add(new THREE.TorusGeometry(0.34 - i * 0.03, 0.045, 5, 14).rotateX(Math.PI / 2), M.gold, [0, y + 1.2 + i * 0.32, 0]);
  });
}

/** Les rizières : une plaine de bassins — miroirs où le riz vient d'être repiqué, carrés déjà verts — et leurs diguettes. */
function ricePaddies(world, b, group) {
  const { x: cx, z: cz, hw, hd } = world.place.plain;
  const M = {
    water: stillWater({ color: 0x4a6a6c, at: [cx, PADDIES.water, cz], half: [hw, hd], ...PADDY_WATER }),
    rice: painted(0x86b23e, { roughness: 1, relief: 2.4, isWorn: false }),
    bank: painted(0x93a04f, { roughness: 1, relief: 1.6, isWorn: false }),
  };
  const rng = mulberry32(88);
  const young = [];
  const [cols, rows] = PADDIES.grid;
  const [w, d] = [(hw * 2) / cols, (hd * 2) / rows];
  for (let i = 0; i < cols; i++) {
    for (let k = 0; k < rows; k++) {
      const [x, z] = [cx - hw + (i + 0.5) * w, cz - hd + (k + 0.5) * d];
      const grown = PADDIES.grown.includes(`${i}${k}`);
      b.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), grown ? M.rice : M.water, [x, grown ? 0.5 : PADDIES.water, z]);
      const seedlings = grown ? 0 : PADDIES.seedlings[gfx.quality === 'high' ? 'high' : 'low'];
      for (let n = 0; n < seedlings; n++) young.push({ x: x + (Math.floor(rng() * 8) / 7 - 0.5) * (w - 1.6), y: 0.14, z: z + (rng() - 0.5) * (d - 1.6), s: 0.7 + rng() * 0.3, r: rng() * 6.3 });
    }
  }
  for (let i = 0; i <= cols; i++) b.add(beam(0.9, 0.8, hd * 2 + 0.9, 0.3), M.bank, [cx - hw + i * w, 0.2, cz]);
  for (let k = 0; k <= rows; k++) b.add(beam(hw * 2 + 0.9, 0.8, 0.9, 0.3), M.bank, [cx, 0.21, cz - hd + k * d]);
  world.colliders.push({ x: cx, z: cz, hw: hw + 0.6, hd: hd + 0.6, small: true });
  group.add(grassField(young, 0x86b23e, { dry: 0 }));
}

/** Une ferme de montagne au grand toit de chaume, « en mains jointes », derrière les rizières. */
function thatchedFarm(world, b, M) {
  const look = { ...M, wall: M.white, roof: hay(0x6b5a40), trim: M.dark, door: M.dark };
  for (const [x, z, turn, k] of [[-132, 26, 0.75, 1], [-129, 48, -0.4, 0.82]]) {
    const [w, d, h, roofH] = [12 * k, 8.4 * k, 2.9, 7.6 * k];
    onGround(world, b, { x, z, turn, w, d, base: M.stone }, () => {
      house(b, look, [w, d, h], { roofH, over: 0.8, cols: 5, door: 0.05 });
      // (le pignon : poutres sombres et rangs de fenêtres de papier, sous le grand V de chaume)
      b.local([w / 2, h, 0], Math.PI / 2, () => {
        for (const [y, half] of [[0.15, 0.94], [0.36, 0.66], [0.6, 0.4]]) {
          b.add(beam(d * half, 0.2, 0.1), M.dark, [0, roofH * y - 0.35, 0.05]);
          for (let i = -1; i <= 1; i++) if (half > 0.5 || !i) b.add(beam(d * half * 0.2, 0.9, 0.08), M.paper, [i * d * half * 0.28, roofH * y + 0.3, 0.05]);
        }
      });
    });
  }
}

/** La bambouseraie : des chaumes serrés, noués, qui se penchent, et leurs plumets de feuilles. */
function bambooGrove(world, b) {
  const [cane, leaf] = [plain(0x7f9a4c, 0.55), new THREE.MeshStandardMaterial({ color: 0x6d9440, roughness: 0.9, side: THREE.DoubleSide })];
  const rng = mulberry32(12);
  const count = BAMBOO[gfx.quality === 'high' ? 'high' : 'low'];
  for (let i = 0; i < count; i++) {
    const [a, r] = [rng() * 6.283, Math.sqrt(rng()) * 6.6];
    const [x, y, z] = at(world, NORTH.x + Math.cos(a) * r * 1.35, NORTH.z - 3 + Math.sin(a) * r);
    const [h, lean, dir] = [7.5 + rng() * 4, 0.03 + rng() * 0.1, rng() * 6.283];
    b.local([x, y, z], dir, () => {
      b.add(new THREE.CylinderGeometry(0.035, 0.065, h, 6), cane, [Math.sin(lean) * h * 0.5, h / 2 - 0.2, 0], [0, 0, -lean]);
      for (let k = 0; k < 9; k++) {
        const t = 0.42 + (k / 9) * 0.58;
        const spin = k * 2.4;
        const reach = 0.7 * (1.25 - t) + 0.35;
        const spray = new THREE.Shape([[0, 0], [0.5, 0.16], [1.25, 0], [0.5, -0.16]].map((p) => new THREE.Vector2(...p)));
        b.add(new THREE.ShapeGeometry(spray), leaf, [Math.sin(lean) * h * t * 1.1, h * t, 0], [-0.5, spin, -0.45], [reach * 1.5, reach * 1.6, 1]);
      }
    });
  }
  world.colliders.push({ x: NORTH.x, z: NORTH.z - 3, hw: 8.4, hd: 6.4 });
}

export function japan(world, b, group) {
  const M = {
    red: painted(VERMILION, { roughness: 0.5 }), black: plain(0x211d1a, 0.7), white: painted(0xe9e3d5), paper: painted(0xf6efdc), dark: wood(0x3f2e22), glass: glass(),
    roof: roofing(0x43484d), under: painted(0x7a3322, { side: THREE.BackSide }), stone: rawStone(0x8f8d86), gold: plain(0xa98645, 0.35, { metalness: 0.7 }),
  };
  // (dans l'axe de l'arrivée : on les voit l'un dans l'autre)
  const { x: ax, z: az, turn } = world.place.arrival;
  for (let i = 0; i < TORII.count; i++) {
    const far = TORII.first + i * TORII.apart;
    torii(world, b, M, { x: ax + Math.sin(turn) * far, z: az + Math.cos(turn) * far, turn: turn + FACE_NORTH, s: 1.25 - i * 0.05 });
  }
  pagoda(world, b, M);
  ricePaddies(world, b, group);
  thatchedFarm(world, b, M);
  bambooGrove(world, b);
}
