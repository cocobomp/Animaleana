// Le point de vue d'une balade : un banc de rondins, une table d'orientation en pierre avec son disque gravé, une lisse de
// bois devant la pente. Le tout regarde la ferme.

import * as THREE from 'three';

import { beam, rod } from '../models/propKit.js';

const BENCH = { long: 1.9, seat: 0.46, deep: 0.42 };
const TABLE = { x: 1.75, z: 0.75, radius: 0.46, up: 0.92, lean: 0.3 };
const RAIL = { z: 2.1, posts: [-2, 0, 2], height: 1.02 };
const DISC = 256; // (pixels)
const PEAKS = [[0.1, 0.5], [0.24, 0.36], [0.34, 0.46], [0.52, 0.26], [0.66, 0.44], [0.78, 0.35], [0.9, 0.5]];

/** Le disque gravé : l'horizon et ses montagnes, une rose des vents, des repères tout autour. Aucun mot. */
function engraving() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = DISC;
  const ctx = canvas.getContext('2d');
  const at = (u, v) => [u * DISC, v * DISC];
  ctx.fillStyle = '#c9b98f';
  ctx.fillRect(0, 0, DISC, DISC);
  Object.assign(ctx, { strokeStyle: '#4a3c28', fillStyle: '#4a3c28', lineWidth: DISC * 0.012, lineJoin: 'round' });
  for (const r of [0.47, 0.4]) {
    ctx.beginPath();
    ctx.arc(DISC / 2, DISC / 2, r * DISC, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const inner = i % 3 ? 0.43 : 0.405;
    ctx.beginPath();
    ctx.moveTo(...at(0.5 + Math.cos(a) * inner, 0.5 + Math.sin(a) * inner));
    ctx.lineTo(...at(0.5 + Math.cos(a) * 0.465, 0.5 + Math.sin(a) * 0.465));
    ctx.stroke();
  }
  ctx.beginPath();
  PEAKS.forEach(([u, v]) => ctx.lineTo(...at(0.12 + u * 0.76, v)));
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const long = i % 2 ? 0.07 : 0.14;
    ctx.beginPath();
    ctx.moveTo(...at(0.5 + Math.sin(a) * long, 0.7 - Math.cos(a) * long));
    ctx.lineTo(...at(0.5 + Math.sin(a + 0.5) * 0.03, 0.7 - Math.cos(a + 0.5) * 0.03));
    ctx.lineTo(...at(0.5 + Math.sin(a - 0.5) * 0.03, 0.7 - Math.cos(a - 0.5) * 0.03));
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
  return texture;
}

/** Le banc : une assise et un dossier de demi-rondins, deux pieds de pierre. */
function bench(b, M) {
  const half = (r) => new THREE.CylinderGeometry(r, r * 0.95, BENCH.long, 9, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
  for (const z of [-0.1, 0.12]) b.add(half(0.125).rotateX(Math.PI / 2), M.timber, [0, BENCH.seat, z]);
  b.add(beam(BENCH.long * 0.96, 0.17, 0.05), M.timber, [0, 0.78, -0.27], [-0.16, 0, 0]);
  b.add(beam(BENCH.long * 0.94, 0.14, 0.05), M.timber, [0.02, 0.99, -0.305], [-0.16, 0, 0.012]);
  for (const s of [-0.66, 0.66]) {
    b.add(beam(0.27, BENCH.seat + 0.3, BENCH.deep), M.stone, [s, (BENCH.seat - 0.3) / 2, 0.01]);
    b.add(beam(0.075, 1.02, 0.07), M.timber, [s, 0.6, -0.315], [-0.16, 0, 0]);
  }
}

function table(b, M) {
  b.local([TABLE.x, 0, TABLE.z], 0, () => {
    b.add(new THREE.CylinderGeometry(0.25, 0.34, TABLE.up + 0.3, 11), M.stone, [0, TABLE.up / 2 - 0.15, 0]);
    b.add(new THREE.CylinderGeometry(TABLE.radius, TABLE.radius * 0.92, 0.11, 22), M.stone, [0, TABLE.up, 0], [-TABLE.lean, 0, 0]);
  });
}

function rail(b, M, floor) {
  const heads = RAIL.posts.map((x) => ({ x, y: floor(x, RAIL.z) }));
  for (const { x, y } of heads) b.add(new THREE.CylinderGeometry(0.055, 0.065, RAIL.height + 0.4, 8), M.timber, [x, y + (RAIL.height - 0.4) / 2, RAIL.z], [0.02, x, 0.02 * x]);
  heads.slice(1).forEach((to, i) => {
    const from = heads[i];
    for (const h of [0.52, 0.94]) rod(b, M.timber, [from.x - 0.14, from.y + h, RAIL.z + 0.03], [to.x + 0.14, to.y + h + 0.02, RAIL.z - 0.03], 0.042, 7);
  });
}

/**
 * Le point de vue en { x, z, turn (rad : vers où l'on regarde) }, dans le lot batch ; M : palette.js ; ground(x, z). Rend
 * le disque de la table (sa gravure est à lui).
 */
export function lookout(batch, { x, z, turn }, { M, ground }) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const top = Math.max(ground(x, z), ground(x + cos * 0.8, z - sin * 0.8), ground(x - cos * 0.8, z + sin * 0.8));
  const floor = (lx, lz) => ground(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - top;
  batch.local([x, top, z], turn, () => {
    bench(batch, M);
    table(batch, M);
    rail(batch, M, floor);
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(TABLE.radius * 0.93, 28), new THREE.MeshStandardMaterial({ map: engraving(), roughness: 0.42, metalness: 0.35 }));
  const holder = new THREE.Group();
  holder.position.set(x, top, z);
  holder.rotation.y = turn;
  // (penché vers le banc : on le lit assis)
  disc.rotation.set(-Math.PI / 2 - TABLE.lean, 0, 0, 'YXZ');
  disc.position.set(TABLE.x, TABLE.up + 0.062, TABLE.z - 0.015);
  disc.receiveShadow = true;
  holder.add(disc);
  return holder;
}

