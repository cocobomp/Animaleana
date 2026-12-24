// Ce qui rend un accueil vivant (refuge et clinique, careInteriors.js) : les photos des animaux adoptés sur leur liège,
// la guirlande de fanions, l'ardoise de chaque box, la table basse et ses revues, la fontaine à eau.

import * as THREE from 'three';

import { rng } from '../care/textures.js';
import { painted } from './insideTextures.js';
import { TintBatch, pillow, roundBox, turned } from './tintKit.js';

const FLOOR = 0.14;
const WOOD = 0x94704a;
const PETS = ['🐶', '🐱', '🐰', '🐕', '🐈', '🐩', '🐇', '🐾'];
const SKIES = ['#c9dbe0', '#e8d9bd', '#cfdcc2', '#e6cfc4', '#d6d0e0', '#dfe3cf', '#f0e2c8', '#c8d6d0'];

/** Les photos des adoptés, épinglées de travers sur un panneau de liège. */
const photoBoard = () => painted('photos-adoptes', 768, 320, (c, w, h, r) => {
  c.fillStyle = '#b98d5c';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = r() > 0.5 ? `rgba(94,60,32,${r() * 0.4})` : `rgba(226,188,138,${r() * 0.4})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const [x, y] = [70 + (i % 6) * 125 + (r() - 0.5) * 18, 84 + Math.floor(i / 6) * 148 + (r() - 0.5) * 16];
    c.save();
    c.translate(x, y);
    c.rotate((r() - 0.5) * 0.2);
    c.shadowColor = 'rgba(30,16,6,0.55)';
    c.shadowBlur = 8;
    c.shadowOffsetY = 4;
    c.fillStyle = '#f7f3ea';
    c.fillRect(-48, -56, 96, 116);
    c.shadowColor = 'transparent';
    const sky = c.createLinearGradient(0, -48, 0, 32);
    sky.addColorStop(0, SKIES[i % SKIES.length]);
    sky.addColorStop(1, '#8fa077');
    c.fillStyle = sky;
    c.fillRect(-41, -49, 82, 80);
    c.font = '54px sans-serif';
    c.fillText(PETS[(i * 3) % (PETS.length - 1)], 0, -4);
    c.strokeStyle = 'rgba(70,60,60,0.6)';
    c.lineWidth = 2;
    c.beginPath();
    for (let k = 0; k <= 10; k++) c.lineTo(-26 + k * 5.2, 45 + Math.sin(k * 1.9 + i) * 3);
    c.stroke();
    c.fillStyle = ['#b5432f', '#3d6a8c', '#d2a13a', '#4c7a4a'][i % 4];
    c.beginPath();
    c.arc(0, -52, 5, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
});

/** Le panneau des adoptés, dans son cadre : w de large, au mur (repère du mur : +z vers la pièce). */
export function adoptionBoard({ u, y, w = 1.92 }) {
  const h = (w * 320) / 768;
  const g = new THREE.Group();
  const b = new TintBatch();
  for (const s of [-1, 1]) {
    b.tint('matte', WOOD, roundBox(w + 0.09, 0.05, 0.035, 0.006), { at: [u, y + (s * h) / 2, 0.025] });
    b.tint('matte', WOOD, roundBox(0.05, h + 0.09, 0.035, 0.006), { at: [u + (s * w) / 2, y, 0.025] });
  }
  b.build(g, { shadow: false });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: photoBoard(), roughness: 0.9 }));
  board.position.set(u, y, 0.02);
  g.add(board);
  return g;
}

const FLAGS = [0x9c4b3c, 0xd8c79c, 0x5f7f8e, 0xc39a45, 0x7e9474];

/** Une guirlande de fanions qui pend entre deux clous : de u0 à u1, à la hauteur y (repère du mur). */
export function bunting({ u0, u1, y, sag = 0.2, n = 13 }) {
  const b = new TintBatch();
  const at = (k) => [u0 + (u1 - u0) * k, y - sag * 4 * k * (1 - k), 0.05];
  const line = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...at(i / 8))));
  b.tint('matte', 0xe8dfca, new THREE.TubeGeometry(line, 40, 0.004, 5, false));
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const flag = new THREE.Shape([[-0.085, 0], [0.085, 0], [0, -0.2]].map((p) => new THREE.Vector2(...p)));
    const lean = -Math.atan((sag * 4 * (1 - 2 * k)) / (u1 - u0));
    b.tint('cloth', FLAGS[i % FLAGS.length], new THREE.ShapeGeometry(flag), { at: at(k), rot: [0.08 * Math.sin(i * 2.3), 0.12 * Math.sin(i * 1.7), lean] });
  }
  const g = new THREE.Group();
  b.build(g, { shadow: false });
  return g;
}

/** L'ardoise d'un box, accrochée à sa grille : une patte et deux lignes à la craie. */
const slateTexture = () => painted('ardoise-box', 128, 96, (c, w, h, r) => {
  c.fillStyle = '#2d3433';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(230,235,230,${r() * 0.07})`;
    c.fillRect(r() * w, r() * h, 4 + r() * 18, 1);
  }
  c.fillStyle = 'rgba(240,240,232,0.85)';
  for (const [x, y, rx, ry] of [[28, 56, 11, 9], [14, 42, 4, 6], [23, 34, 4, 6], [34, 34, 4, 6], [43, 42, 4, 6]]) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = 'rgba(240,240,232,0.8)';
  c.lineWidth = 3;
  for (const [y, end] of [[38, 116], [56, 102]]) {
    c.beginPath();
    for (let x = 58; x < end; x += 5) c.lineTo(x, y + Math.sin(x * 0.7) * 3.4);
    c.stroke();
  }
});

/** Une ardoise par box : spots = [[x, y, z], …] (repère du bâtiment, face à +z). */
export function kennelSlates(spots) {
  const g = new THREE.Group();
  const b = new TintBatch();
  const face = new THREE.MeshStandardMaterial({ map: slateTexture(), roughness: 0.9 });
  for (const [x, y, z] of spots) {
    b.tint('matte', WOOD, roundBox(0.3, 0.23, 0.018, 0.006), { at: [x, y, z] });
    const slate = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.19), face);
    slate.position.set(x, y, z + 0.0105);
    g.add(slate);
  }
  b.build(g, { shadow: true });
  return g;
}

function magazines(b, [x, y, z]) {
  const r = rng(77);
  [0x5f7f8e, 0xb5684a, 0x7e9474, 0xe6dfd0].forEach((color, i) => {
    const turn = (r() - 0.5) * 1.1;
    const at = [x + (r() - 0.5) * 0.1 + (i === 3 ? 0.2 : 0), y + (i === 3 ? 0.004 : 0.004 + i * 0.008), z + (r() - 0.5) * 0.08];
    b.tint('glossy', color, new THREE.BoxGeometry(0.21, 0.006, 0.28), { at, rot: [0, turn, 0], shade: (p, c, n) => { if (n.y > 0.5 && p.z < -0.05) c.set(0xf0ebdf); } });
  });
}

/** La table basse de l'attente, ses revues et un petit bouquet. */
export function waitingTable([x, z]) {
  const b = new TintBatch();
  b.tint('matte', 0xa9824f, new THREE.CylinderGeometry(0.4, 0.39, 0.035, 36), { at: [x, FLOOR + 0.42, z], shade: (p, c, n) => { if (n.y > 0.5) c.multiplyScalar(0.94 + 0.1 * Math.sin(p.x * 46 + Math.sin(p.z * 9) * 2)); } });
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    b.tint('matte', 0x8a6640, new THREE.CylinderGeometry(0.018, 0.013, 0.43, 10), { at: [x + Math.cos(a) * 0.27, FLOOR + 0.205, z + Math.sin(a) * 0.27], rot: [Math.sin(a) * 0.2, 0, -Math.cos(a) * -0.2] });
  }
  const top = FLOOR + 0.438;
  magazines(b, [x - 0.1, top, z + 0.05]);
  const vase = [x + 0.14, top, z - 0.16];
  b.tint('glossy', 0x7f9da1, turned([[0, 0], [0.036, 0], [0.05, 0.035], [0.04, 0.09], [0.022, 0.12], [0.027, 0.135]], 20), { at: vase });
  for (let i = 0; i < 9; i++) {
    const [a, k] = [i * 2.4, 0.03 + (i % 3) * 0.028];
    const tip = [vase[0] + Math.cos(a) * k, vase[1] + 0.24 + (i % 4) * 0.022, vase[2] + Math.sin(a) * k];
    const stem = new THREE.CatmullRomCurve3([new THREE.Vector3(vase[0], vase[1] + 0.12, vase[2]), new THREE.Vector3(...tip)]);
    b.tint('matte', 0x5c7a45, new THREE.TubeGeometry(stem, 4, 0.0025, 4, false));
    b.tint('matte', [0xe9dfc8, 0xd59a4a, 0xb5684a][i % 3], new THREE.SphereGeometry(0.021, 10, 7), { at: tip, scale: [1, 0.7, 1] });
  }
  const g = new THREE.Group();
  b.build(g);
  return g;
}

/** La fontaine à eau, sa bonbonne bleue, ses gobelets, et la gamelle pour les chiens qui attendent. */
export function waterCooler([x, z], turn = 0) {
  const b = new TintBatch();
  b.tint('glossy', 0xe8e9e6, roundBox(0.31, 0.92, 0.31, 0.03, 3), { at: [0, 0.46, 0] });
  b.tint('matte', 0x3c4143, roundBox(0.22, 0.2, 0.02, 0.01), { at: [0, 0.68, 0.153] });
  for (const [s, color] of [[-1, 0x3d6a8c], [1, 0xb5432f]]) b.tint('glossy', color, roundBox(0.03, 0.035, 0.045, 0.006), { at: [s * 0.045, 0.74, 0.18] });
  b.tint('glossy', 0x6f9fb8, turned([[0.05, 0], [0.06, 0.03], [0.128, 0.09], [0.132, 0.2], [0.124, 0.215], [0.132, 0.23], [0.13, 0.35], [0.1, 0.39], [0, 0.4]], 28), { at: [0, 0.92, 0], shade: (p, c) => c.multiplyScalar(p.y > 0.29 ? 1.35 : 0.9 + p.y * 0.6) });
  b.tint('matte', 0xf4f2ec, new THREE.CylinderGeometry(0.036, 0.03, 0.26, 16), { at: [0.19, 0.6, 0] });
  b.tint('glossy', 0x8fa9ad, turned([[0.05, 0.02], [0.115, 0], [0.12, 0.012], [0.1, 0.065], [0.09, 0.068], [0.075, 0.03], [0, 0.026]], 24), { at: [0.02, 0, 0.38] });
  const g = new THREE.Group();
  b.build(g);
  g.position.set(x, FLOOR, z);
  g.rotation.y = turn;
  return g;
}

/** Des couvertures pliées, en pile. */
export function blanketPile([x, y, z], turn = 0) {
  const b = new TintBatch();
  [0x7e9474, 0xcdbfa0, 0x9c5a45, 0x5f7f8e].forEach((color, i) => b.tint('cloth', color, roundBox(0.46 - i * 0.012, 0.06, 0.34, 0.028, 3), { at: [0, 0.031 + i * 0.061, 0], rot: [0, (i % 2 ? 0.07 : -0.04), 0] }));
  b.tint('cloth', 0xd8cdb8, pillow(0.4, 0.32, 0.1), { at: [0, 0.29, 0] });
  const g = new THREE.Group();
  b.build(g);
  g.position.set(x, y, z);
  g.rotation.y = turn;
  return g;
}
