// Japon : l'allée de torii rouges, la pagode à trois toits, les rizières en eau et la bambouseraie.

import * as THREE from 'three';

import { mulberry32 } from '../../../sim/rng.js';
import { gfx } from '../../gfx.js';
import { grassField } from '../grassField.js';
import { beam, hay, painted, plain, rawStone, roofing, wood } from '../propKit.js';
import { at, EAST, glass, house, NORTH, onGround, SOUTH, WEST } from './kit.js';

const FACE_NORTH = Math.PI;
const VERMILION = 0xb23a22;
const TORII = { count: 6, first: 18, apart: 7.8 }; // (m : devant l'arrivée)
const BAMBOO = { high: 110, low: 64 };
const STEP = 1; // (m : d'un bassin de rizière au suivant)

/** Un torii : deux poteaux qui s'inclinent, linteau, faîte relevé aux bouts, tablette au milieu. */
function torii(world, b, M, { x, z, turn = 0, s = 1 }) {
  b.local(at(world, x, z), turn, () => {
    const add = (geo, m, p, r = null) => b.add(geo, m, p.map((v) => v * s), r, [s, s, s]);
    for (const k of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.24, 0.29, 5.6, 14), M.red, [k * 2.15, 2.5, 0], [0, 0, k * 0.045]);
      add(new THREE.CylinderGeometry(0.42, 0.46, 0.7, 14), M.black, [k * 2.28, 0.2, 0]);
      add(beam(3.3, 0.36, 0.44), M.red, [k * 1.55, 5.42, 0], [0, 0, k * 0.05]);
      add(beam(3.55, 0.24, 0.6), M.black, [k * 1.66, 5.75, 0], [0, 0, k * 0.075]);
    }
    add(beam(5.6, 0.34, 0.26), M.red, [0, 4.4, 0]);
    add(beam(0.5, 0.75, 0.16), M.black, [0, 4.92, 0]);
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

/** Les rizières : des bassins en escalier qui reflètent le ciel, leurs diguettes, et le riz en rangs. */
function ricePaddies(world, b, group) {
  const water = plain(0x3c5653, 0.06, { envMapIntensity: 1.5 });
  const bank = painted(0x7f9147, { roughness: 1, relief: 1.6 });
  const rng = mulberry32(88);
  const rice = [];
  const below = []; // (niveau du bassin d'en dessous, dans chaque rangée)
  for (let step = 0; step < 4; step++) {
    for (let k = 0; k < 4; k++) {
      const [x, z, w, d] = [-76 - step * 10.5, 8 + k * 14 + (step % 2) * 3, 9.4, 12.8];
      const corners = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => world.heightAt(x + (sx * w) / 2, z + (sz * d) / 2));
      const level = Math.max(...corners, world.heightAt(x, z), (below[k] ?? -99) + STEP) + 0.12;
      const deep = level - Math.min(...corners) + 0.6;
      below[k] = level;
      b.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), water, [x, level, z]);
      for (const s of [-1, 1]) {
        b.add(beam(w + 1.1, deep, 0.7, 0.16), bank, [x, level + 0.15 - deep / 2, z + (s * (d + 0.5)) / 2]);
        b.add(beam(0.7, deep, d + 1.1, 0.16), bank, [x + (s * (w + 0.5)) / 2, level + 0.15 - deep / 2, z]);
      }
      for (let i = 0; i < (gfx.quality === 'high' ? 60 : 34); i++) rice.push({ x: x + (Math.floor(rng() * 9) / 8 - 0.5) * (w - 1), y: level - 0.05, z: z + (rng() - 0.5) * (d - 1), s: 0.75 + rng() * 0.3, r: rng() * 6.3 });
    }
  }
  world.colliders.push({ x: WEST.x + 1, z: WEST.z - 6, hw: 21, hd: 29 });
  group.add(grassField(rice, 0x7da044, { dry: 0 }));
}

/** Une ferme de montagne au grand toit de chaume, « en mains jointes », derrière les rizières. */
function thatchedFarm(world, b, M) {
  const look = { ...M, wall: M.white, roof: hay(0x6b5a40), trim: M.dark, door: M.dark };
  for (const [x, z, turn, k] of [[-126, 30, 0.75, 1], [-122, 56, -0.4, 0.82]]) {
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
