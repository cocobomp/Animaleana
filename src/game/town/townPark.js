// 🎾 Le petit parc à chiens, au fond du parking : une clôture de bois avec son portillon, de l'herbe, un saut, un tunnel de
// toile, une gamelle d'eau. La haie du parking le ferme derrière. Le jeu lui-même : DogPark.js.

import * as THREE from 'three';

import { DOG_PARK, PARK_JUMP } from './townPlaces.js';

const WOOD = 0xb08a5c;
const POST = 0x8a6741;
const GRASS = 0x6f8f45;
const CREAM = 0xf3efe6;
const PICKET = { step: 0.15, w: 0.085, h: 0.92, t: 0.022 }; // (m)
const POST_EVERY = 1.6; // (m)
const LIFT = 0.02; // (l'herbe, au-dessus du gravier)
const TUNNEL = { x: 16.45, z: 40.6, r: 0.4, len: 1.5, cloth: [0x3f7f9c, 0xe9b949] };
const BOWL = { x: 9.3, z: 41.2 };
const PAW = [[-0.1, 0.03], [-0.038, 0.09], [0.038, 0.09], [0.1, 0.03]]; // (les doigts, sur le panneau)

/** Les lattes au bout arrondi et leurs deux lisses, centrées, sur la longueur len. */
function pickets(b, len) {
  const { step, w, h, t } = PICKET;
  const n = Math.max(2, Math.round(len / step));
  for (const y of [0.26, 0.72]) b.box('paint', [len, 0.06, 0.035], POST, [0, y, 0.03]);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * len;
    b.box('paint', [w, h - 0.1, t], WOOD, [x, h / 2, 0]);
    b.put('paint', new THREE.CylinderGeometry(w / 2, w / 2, t, 10).rotateX(Math.PI / 2), WOOD, [x, h - 0.05, 0]);
  }
}

/** Un pan de clôture de a à c : ses poteaux et ses lattes. */
function fence(b, [xa, za], [xc, zc]) {
  const len = Math.hypot(xc - xa, zc - za);
  b.local([(xa + xc) / 2, 0, (za + zc) / 2], Math.atan2(-(zc - za), xc - xa), () => {
    const posts = Math.max(1, Math.round(len / POST_EVERY));
    for (let i = 0; i <= posts; i++) b.box('paint', [0.09, 1.06, 0.09], POST, [(i / posts - 0.5) * len, 0.53, 0]);
    pickets(b, len);
  });
}

/** Une petite patte claire sur son panneau rond, au-dessus du portillon (des deux côtés). */
function pawSign(b, y) {
  const disc = (r, x, dy, z, color) => b.put('gloss', new THREE.CylinderGeometry(r, r, z ? 0.012 : 0.04, 20).rotateX(Math.PI / 2), color, [x, y + dy, z]);
  disc(0.24, 0, 0, 0, 0x3f6b52);
  for (const z of [0.024, -0.024]) {
    disc(0.075, 0, -0.045, z, CREAM);
    for (const [x, dy] of PAW) disc(0.032, x, dy, z, CREAM);
  }
}

/** Le saut : deux montants et une barre rayée. */
function jumpBar(b) {
  const { x, z, h, half } = PARK_JUMP;
  for (const s of [-1, 1]) b.box('paint', [0.08, h + 0.3, 0.08], CREAM, [x, (h + 0.3) / 2, z + s * half]);
  for (let i = 0; i < 5; i++) b.put('gloss', new THREE.CylinderGeometry(0.025, 0.025, (half * 2) / 5, 8).rotateX(Math.PI / 2), i % 2 ? CREAM : 0xc2453b, [x, h, z + ((i + 0.5) / 5 - 0.5) * half * 2]);
}

/** Le tunnel de toile, à bandes, le long de la haie. */
function tunnel(b) {
  const { x, z, r, len, cloth } = TUNNEL;
  for (let i = 0; i < 6; i++) b.put('cloth', new THREE.CylinderGeometry(r, r, len / 6, 18, 1, true).rotateX(Math.PI / 2), cloth[i % 2], [x, r * 0.94, z + ((i + 0.5) / 6 - 0.5) * len]);
  for (const s of [-1, 1]) b.put('gloss', new THREE.TorusGeometry(r, 0.022, 6, 24), 0x2f5f78, [x, r * 0.94, z + (s * len) / 2]);
}

function bowl(b) {
  b.put('gloss', new THREE.CylinderGeometry(0.17, 0.21, 0.1, 18), 0x8f9aa0, [BOWL.x, 0.07, BOWL.z]);
  b.put('gloss', new THREE.CylinderGeometry(0.15, 0.15, 0.012, 18), 0x35606e, [BOWL.x, 0.118, BOWL.z]);
}

/** La clôture arrête la joueuse, sauf au portillon. */
function parkWalls(world, left, right) {
  const { x0, x1, z0, z1 } = DOG_PARK;
  const wall = (x, z, hw, hd) => world.colliders.push({ x, z, hw, hd });
  wall(x0, (z0 + z1) / 2, 0.08, (z1 - z0) / 2);
  wall((x0 + left) / 2, z0, (left - x0) / 2, 0.08);
  wall((right + x1) / 2, z0, (x1 - right) / 2, 0.08);
  wall(TUNNEL.x, TUNNEL.z, TUNNEL.r, TUNNEL.len / 2);
}

/** Le parc, dans le lot de la rue. */
export function townPark(b, world) {
  const { x0, x1, z0, z1, gate, gateW } = DOG_PARK;
  const [left, right] = [gate - gateW / 2, gate + gateW / 2];
  b.put('paint', new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), GRASS, [(x0 + x1) / 2, LIFT, (z0 + z1) / 2]);
  fence(b, [x0, z1], [x0, z0]);
  fence(b, [x0, z0], [left, z0]);
  fence(b, [right, z0], [x1, z0]);
  for (const x of [left, right]) b.box('paint', [0.12, 1.9, 0.12], POST, [x, 0.95, z0]);
  b.box('paint', [gateW + 0.34, 0.11, 0.13], POST, [gate, 1.92, z0]);
  b.local([gate, 0, z0], 0, () => pawSign(b, 2.14));
  jumpBar(b);
  tunnel(b);
  bowl(b);
  parkWalls(world, left, right);
}

/** Le battant du portillon, sa charnière en x = 0. */
export function parkGate(b) {
  const w = DOG_PARK.gateW - 0.16;
  b.local([w / 2 + 0.02, 0, 0], 0, () => pickets(b, w));
}
