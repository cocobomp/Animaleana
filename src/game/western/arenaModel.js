// 🤠 Le décor de l'arène western, posé sur la carrière le temps d'une épreuve (WesternArena.js) : barrière de rondins,
// grande porte et son enseigne, bottes de paille, roues de chariot, façade de bois, fanions. Repère : la carrière,
// centre en 0, entrée vers +x. Rien dans la piste : tout est sur la barrière ou derrière elle.
import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { bunting } from '../models/arenaDecor.js';
import { beam, hay, iron, painted, PAINT, plain, rod, roofing, squareBale, wood, WOOD } from '../models/propKit.js';
import { MeshBatch } from '../models/shapes.js';
import { signTexture } from '../textures.js';

export const GATE = 2.2; // (demi-largeur de l'entrée : la même que les barrières du monde)
const GATE_TOP = 5.1;
const POST_GAP = 2.9;
const RAILS = [0.42, 0.82, 1.22];
const BUNTING = [PAINT.oxblood, PAINT.cream, PAINT.navy];
const TOWN_Z = -6; // (la cabane, au fond)
const LIGHT_Y = 3.35;
const PORCH_Y = 2.5; // (le bord de son auvent)

/** Un rondin entre deux points : un peu conique, tourné au hasard (seed). */
export function log(b, mat, a, c, r, seed = 0) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...c);
  const len = from.distanceTo(to);
  const geo = new THREE.CylinderGeometry(r * 0.86, r, len, gfx.quality === 'high' ? 9 : 6);
  geo.rotateY(seed * 1.7);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  b.add(geo, mat, from.add(to).multiplyScalar(0.5).toArray(), new THREE.Euler().setFromQuaternion(q));
}

/** Un côté de la barrière, de a à c ([x, z]) : poteaux enfoncés, trois rondins qui se croisent aux poteaux. */
export function logFence(b, a, c, mats) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const n = Math.max(1, Math.round(len / POST_GAP));
  const at = (k) => [a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n];
  for (let i = 0; i <= n; i++) {
    const [x, z] = at(i);
    log(b, mats.post, [x, -0.05, z], [x, 1.42 + ((i * 7) % 3) * 0.03, z], 0.085, i);
    if (i === n) break;
    const [x2, z2] = at(i + 1);
    const ends = [(x2 - x) / (len / n), (z2 - z) / (len / n)].map((d) => d * 0.12);
    RAILS.forEach((y, j) => {
      const dip = ((i + j) % 2 ? 1 : -1) * 0.02;
      log(b, mats.rail, [x - ends[0], y + dip, z - ends[1]], [x2 + ends[0], y - dip, z2 + ends[1]], 0.05, i * 3 + j);
    });
  }
}

/** Roue de chariot appuyée (rayon r), debout dans le plan xy. */
function wagonWheel(b, r, mats) {
  const seg = gfx.quality === 'high' ? 28 : 16;
  b.add(new THREE.TorusGeometry(r, 0.045, 6, seg), mats.rail);
  b.add(new THREE.TorusGeometry(r + 0.045, 0.014, 4, seg), mats.iron);
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 12), mats.post, null, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    rod(b, mats.rail, [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.02, 5);
  }
}

/** La grande porte de rondins, l'enseigne pendue à ses chaînes, un fer à cheval au-dessus. */
function gateway(g, b, x, label, mats) {
  for (const s of [-1, 1]) {
    const z = s * (GATE + 0.35);
    log(b, mats.post, [x, -0.05, z], [x, GATE_TOP, z], 0.17, s);
    log(b, mats.rail, [x, GATE_TOP - 1.05, z], [x, GATE_TOP - 0.15, z - s * 0.9], 0.07, s);
    for (const dz of [0.5, 0.75]) rod(b, mats.iron, [x, GATE_TOP - 0.1, s * (GATE - dz)], [x, GATE_TOP - 0.52, s * (GATE - dz)], 0.012, 4);
  }
  log(b, mats.post, [x, GATE_TOP, -GATE - 1.2], [x, GATE_TOP + 0.05, GATE + 1.2], 0.15, 3);
  b.add(beam(0.07, 0.95, 3.7, 0.02), mats.plank, [x, GATE_TOP - 0.98, 0]);
  const face = new THREE.MeshStandardMaterial({ map: signTexture(label, '#6b4426', '#f6e3bd'), roughness: 0.75 });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.86), face);
    m.position.set(x + s * 0.041, GATE_TOP - 0.98, 0);
    m.rotation.y = (s * Math.PI) / 2;
    g.add(m);
  }
  b.add(new THREE.TorusGeometry(0.2, 0.035, 6, 18, Math.PI * 1.55), mats.iron, [x, GATE_TOP + 0.42, 0], [0, Math.PI / 2, -Math.PI * 0.275]);
}

/** Bottes de paille empilées en p ([x, z]), à l'angle rot. */
function bales(b, mat, [x, z], rot, count, seed) {
  const spots = [[0, 0, 0], [1.02, 0, 0.05], [0.5, 0.42, 0.02], [-1.0, 0, 0.1], [-0.45, 0.42, -0.04]];
  b.local([x, 0, z], rot, () => {
    for (const [i, [px, py, pz]] of spots.slice(0, count).entries()) b.add(squareBale(0.98, 0.42, 0.52, seed + i), mat, [px, py, pz], [0, ((i * 5) % 3) * 0.06 - 0.06, 0]);
  });
}

/** La façade de bois du fond (l'annonceur), tournée vers +z : bardage, fronton à gradins, auvent sur deux poteaux. */
function townFront(label, mats) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const [w, d] = [4.6, 2];
  const boards = 19;
  for (let i = 0; i < boards; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / boards;
    const off = Math.abs(x) / (w / 2);
    let top = 4.35;
    if (off > 0.45) top = 3.9;
    if (off > 0.78) top = 3.45;
    b.add(beam(w / boards - 0.012, top, 0.04), i % 3 ? mats.plank : mats.plank2, [x, top / 2, d / 2]);
  }
  for (const s of [-1, 1]) b.add(beam(0.05, 2.9, d), mats.plank2, [s * (w / 2 - 0.05), 1.45, 0]);
  b.add(beam(w, 2.9, 0.05), mats.plank2, [0, 1.45, -d / 2]);
  b.add(beam(w + 0.1, 0.05, d + 0.1), mats.roof, [0, 2.95, 0], [-0.06, 0, 0]);
  // auvent, trottoir de planches, porte et deux fenêtres
  b.add(beam(w + 0.3, 0.05, 1.5), mats.roof, [0, 2.62, d / 2 + 0.72], [0.14, 0, 0]);
  b.add(beam(w + 0.2, 0.14, 1.35), mats.plank, [0, 0.07, d / 2 + 0.7]);
  for (const x of [-2.1, 2.1]) log(b, mats.post, [x, 0, d / 2 + 1.25], [x, 2.55, d / 2 + 1.25], 0.06, x);
  b.add(beam(0.95, 1.95, 0.05), mats.door, [0, 1.12, d / 2 + 0.03]);
  for (const x of [-1.45, 1.45]) {
    b.add(new THREE.BoxGeometry(0.86, 0.92, 0.03), mats.glass, [x, 1.5, d / 2 + 0.03]);
    const bars = [[0, 0.5, 1.0, 0.09], [0, -0.5, 1.0, 0.09], [-0.47, 0, 0.08, 1], [0.47, 0, 0.08, 1], [0, 0, 0.05, 0.95]];
    for (const [px, py, pw, ph] of bars) b.add(beam(pw, ph, 0.06), mats.door, [x + px, 1.5 + py, d / 2 + 0.045]);
  }
  b.build(g);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.675), new THREE.MeshStandardMaterial({ map: signTexture(label, '#7c3b32', '#f6e3bd'), roughness: 0.75 }));
  sign.position.set(0, 3.45, d / 2 + 0.03);
  g.add(sign);
  return g;
}

const materials = () => ({
  post: wood(WOOD.dark, { rotate: true }),
  rail: wood(WOOD.mid),
  plank: wood(WOOD.mid, { rotate: true }),
  plank2: wood(WOOD.grey, { rotate: true }),
  iron: iron(),
  hay: hay(),
  roof: roofing(0x5b4a3c, 'slate', { scale: 0.8 }),
  door: painted(PAINT.oxblood),
  glass: plain(0x2a3338, 0.15, { envMapIntensity: 1.3, emissive: 0xffa94f, emissiveIntensity: 0 }), // (allumées le soir)
});

/** Les deux battants de l'entrée, fermés : trois rondins, une écharpe et un loquet chacun. */
function closedGate(b, x, mats) {
  for (const s of [-1, 1]) {
    const [near, far] = [s * 0.03, s * (GATE - 0.12)];
    for (const y of RAILS) rod(b, mats.rail, [x, y, near], [x, y, far], 0.036, 6);
    for (const z of [near + s * 0.04, far]) rod(b, mats.post, [x, 0.2, z], [x, 1.38, z], 0.045, 6);
    rod(b, mats.rail, [x, 0.36, far], [x, 1.26, near + s * 0.05], 0.03, 6);
    for (const y of [0.55, 1.1]) rod(b, mats.iron, [x, y, far], [x, y, s * (GATE + 0.1)], 0.02, 5);
  }
  b.add(beam(0.05, 0.07, 0.34, 0.01), mats.iron, [x - 0.05, 1.02, 0]);
}

/** Le côté de l'entrée, à part : caché quand la caméra passe derrière lui (WesternArena.js), sinon il masque le cheval. */
function frontModel(hw, hd, label, mats) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  for (const s of [-1, 1]) logFence(b, [hw, s * hd], [hw, s * GATE], mats);
  gateway(g, b, hw + 0.35, label, mats);
  closedGate(b, hw, mats);
  for (const z of [-4.2, 4.2]) b.local([hw + 0.32, 0.66, z], Math.PI / 2, () => wagonWheel(b, 0.62, mats));
  bales(b, mats.hay, [hw + 0.75, -7.4], Math.PI / 2, 5, 0);
  bales(b, mats.hay, [hw + 0.75, 7.6], Math.PI / 2, 3, 9);
  b.build(g);
  return g;
}

/** Les guirlandes d'ampoules : le grand côté de mât en mât, puis le fond, en passant par l'auvent de la cabane. */
function lightSpans(masts, ends, x) {
  const up = ([mx, mz]) => [mx, LIGHT_Y, mz + 0.12];
  const side = masts.slice(0, -1).map((m, i) => [up(m), up(masts[i + 1])]);
  const porch = [[x, PORCH_Y, TOWN_Z - 2.3], [x, PORCH_Y, TOWN_Z + 2.3]];
  return [...side, [up(masts[0]), porch[0]], porch, [porch[1], up(ends[0])], [up(ends[0]), up(ends[1])]];
}

/** Tout le décor fixe. hw, hd : demi-dimensions de la carrière ; labels : { gate, town }. */
export function arenaDecorModel(hw, hd, labels) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const mats = materials();
  logFence(b, [-hw, -hd], [hw, -hd], mats);
  logFence(b, [-hw, -hd], [-hw, hd], mats);
  // Une roue de chariot et des bottes de paille contre la barrière, dehors.
  b.local([-6, 0.66, -hd - 0.3], 0, () => wagonWheel(b, 0.62, mats));
  const stacks = [[-12, -hd - 0.75, 0, 5], [4, -hd - 0.75, 0, 3], [13, -hd - 0.75, 0, 5], [-hw - 0.75, 6.4, Math.PI / 2, 5], [-hw - 0.75, 10.8, Math.PI / 2, 2]];
  stacks.forEach(([x, z, rot, n], i) => bales(b, mats.hay, [x, z], rot, n, 18 + i * 9));
  // Fanions : le long du grand côté, d'un mât à l'autre.
  const masts = [[-hw + 0.1, -hd - 0.25], [-hw / 3, -hd - 0.25], [hw / 3, -hd - 0.25], [hw - 0.1, -hd - 0.25]];
  const ends = [[-hw - 0.3, 3.6], [-hw - 0.3, hd + 0.2]];
  [...masts, ...ends].forEach(([x, z], i) => log(b, mats.post, [x, -0.05, z], [x, 3.7, z], 0.075, i));
  for (let i = 0; i < 3; i++) bunting(g, [masts[i][0], 3.6, masts[i][1]], [masts[i + 1][0], 3.6, masts[i + 1][1]], BUNTING);
  b.build(g);
  const town = townFront(labels.town, mats);
  town.position.set(-hw - 2.6, 0, TOWN_Z);
  town.rotation.y = Math.PI / 2;
  const front = frontModel(hw, hd, labels.gate, mats);
  const near = new THREE.Group(); // (la barrière de la tribune, à part : la caméra passe parfois derrière elle)
  const rails = new MeshBatch();
  logFence(rails, [-hw, hd], [hw, hd], mats);
  rails.build(near);
  g.add(town, front, near);
  g.userData.lights = lightSpans(masts, ends, -hw - 0.1);
  g.userData.windows = mats.glass;
  Object.assign(g.userData, { front, near });
  return g;
}
