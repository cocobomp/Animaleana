// Le terrain de concours : lices, portique d'entrée, tribune, cabane du jury, mâts et guirlandes. Repère du terrain :
// centre en 0, entrée vers +X. Le sable vient de buildings.js (sandMaterial).

import * as THREE from 'three';

import { signTexture } from '../textures.js';
import { sandMaterial } from './buildings.js';
import { veilFence } from './fenceVeil.js';
import { beam, canvasCloth, iron, painted, PAINT, plain, rod, roofing, wood, WOOD } from './propKit.js';
import { MeshBatch } from './shapes.js';

/** Couleurs des fanions et des drapeaux : trois tons du lieu, pas un arc-en-ciel. */
export const FLAG_COLORS = [PAINT.fir, PAINT.cream, PAINT.oxblood];
const GATE = 2.2; // demi-largeur de l'ouverture
const GATE_TOP = 4.9; // hauteur des mâts du portique
const ROWS = 3;
const ROW = { rise: 0.45, depth: 0.8 };

/** Fanion pointu un peu gonflé (a : largeur, h : hauteur), pointe en bas. */
function pennant(a, h) {
  const geo = new THREE.BufferGeometry();
  const bulge = a * 0.14;
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-a, 0, 0, 0, -h * 0.45, bulge, a, 0, 0, -a, 0, 0, 0, -h, 0, 0, -h * 0.45, bulge, 0, -h * 0.45, bulge, 0, -h, 0, a, 0, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(18), 2));
  geo.computeVertexNormals();
  return geo;
}

/** Guirlande de fanions entre deux points (x, y, z), sur sa cordelette. */
export function bunting(parent, a, b, colors = FLAG_COLORS) {
  const batch = new MeshBatch();
  const cloth = colors.map((c) => canvasCloth(c));
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.85));
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.6, a[2] + (b[2] - a[2]) * t];
  const cord = plain(0x6d6254, 0.9);
  for (let i = 0; i < 12; i++) rod(batch, cord, at(i / 12), at((i + 1) / 12), 0.008, 3);
  const yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]);
  for (let i = 1; i < n; i++) batch.add(pennant(0.13, 0.27), cloth[i % cloth.length], at(i / n), [((i * 7) % 5) * 0.09 - 0.18, yaw, 0]);
  batch.build(parent, { receive: false });
}

/** Tribune en bois : gradins de planches sur leurs montants, garde-corps, toit de bardeaux. Regarde vers -Z. */
export function grandstand(len) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const frame = wood(WOOD.dark, { rotate: true });
  const deck = wood(WOOD.grey);
  const seat = wood(WOOD.light);
  const front = painted(PAINT.fir);
  const backZ = ROWS * ROW.depth - 0.35;
  const bays = Math.max(2, Math.round(len / 4.5));
  for (let r = 0; r < ROWS; r++) {
    const y = ROW.rise * (r + 1);
    const z = r * ROW.depth;
    b.add(beam(len, 0.06, ROW.depth), deck, [0, y - 0.27, z]);
    b.add(beam(len, y - 0.3 > 0.2 ? 0.4 : 0.14, 0.03), r ? deck : front, [0, y - (r ? 0.46 : 0.36), z - 0.39]);
    // (deux lattes par banc, posées sur leurs pieds)
    for (const dz of [-0.09, 0.09]) b.add(beam(len - 0.2, 0.045, 0.15), seat, [0, y - 0.155, z + 0.05 + dz]);
    for (let i = 0; i <= bays * 2; i++) b.add(beam(0.06, 0.1, 0.3), frame, [-len / 2 + 0.2 + (i * (len - 0.4)) / (bays * 2), y - 0.21, z + 0.05]);
  }
  // dossier du fond, en planches espacées
  for (let i = 0; i < 6; i++) b.add(beam(len, 0.19, 0.03), deck, [0, 0.62 + i * 0.22, backZ]);
  const roofY = (z) => 3.42 - (z - 0.9) * Math.sin(0.12);
  for (let i = 0; i <= bays; i++) {
    const x = -len / 2 + 0.15 + (i * (len - 0.3)) / bays;
    b.add(beam(0.14, roofY(backZ), 0.14, 0.015), frame, [x, roofY(backZ) / 2, backZ + 0.05]);
    b.add(beam(0.1, 0.14, 2.9), frame, [x, roofY(0.9) - 0.02, 0.9], [0.12, 0, 0]);
    rod(b, frame, [x, 2.35, backZ], [x, roofY(0.75) - 0.08, 0.75], 0.045, 6);
  }
  for (const s of [-1, 1]) {
    for (const h of [0.55, 0.95]) b.add(beam(0.05, 0.09, ROWS * ROW.depth - 0.3), frame, [s * len / 2, h + 0.75, 0.75], [-0.5, 0, 0]);
    b.add(beam(0.08, 1.15, 0.08), frame, [s * len / 2, 0.55, -0.35]);
  }
  for (const z of [-0.45, 0.45, 1.35, 2.2]) b.add(beam(len + 0.3, 0.08, 0.08), frame, [0, roofY(z) + 0.08, z]);
  b.add(beam(len + 0.5, 0.05, 3.15), roofing(0x50575a, 'slate', { scale: 0.8 }), [0, roofY(0.9) + 0.15, 0.9], [0.12, 0, 0]);
  b.add(beam(len + 0.52, 0.16, 0.035), front, [0, roofY(-0.67) + 0.12, -0.68]);
  b.build(g);
  // Places des spectateurs (repère de la tribune)
  g.userData.seats = [];
  for (let r = 0; r < ROWS; r++) {
    for (let x = -len / 2 + 0.5; x < len / 2 - 0.3; x += 0.62) g.userData.seats.push([x, ROW.rise * (r + 1) - 0.13, r * ROW.depth + 0.05]);
  }
  return g;
}

/** Lices blanches de la carrière : poteaux ronds, deux lisses en planches, ouverture côté +X. */
function rails(b, hw, hd, white) {
  const post = (x, z) => {
    b.add(new THREE.CylinderGeometry(0.06, 0.07, 1.14, 8), white, [x, 0.55, z]);
    b.add(new THREE.ConeGeometry(0.06, 0.04, 8), white, [x, 1.14, z]);
  };
  for (let x = -hw; x <= hw + 0.01; x += 2.5) for (const s of [-1, 1]) post(x, s * hd);
  for (let z = -hd + 2.5; z < hd; z += 2.5) {
    post(-hw, z);
    if (Math.abs(z) > GATE) post(hw, z);
  }
  const rail = (len, x, z, alongX) => {
    for (const y of [0.52, 1.0]) b.add(beam(alongX ? len : 0.045, 0.12, alongX ? 0.045 : len), white, [x, y, z]);
  };
  rail(hw * 2, 0, -hd, true);
  rail(hw * 2, 0, hd, true);
  rail(hd * 2, -hw, 0, false);
  for (const s of [-1, 1]) rail(hd - GATE, hw, (s * (hd + GATE)) / 2, false);
}

/** Portique d'entrée : deux mâts de bois, une traverse sous son petit toit, l'enseigne suspendue, assez haut
 * pour que la caméra voie la cavalière dessous au départ d'une reprise. */
function gateway(g, b, x, label) {
  const frame = wood(WOOD.dark, { rotate: true });
  const metal = iron();
  const base = wood(WOOD.grey);
  const top = GATE_TOP;
  for (const s of [-1, 1]) {
    const z = s * (GATE + 0.3);
    b.add(beam(0.2, top, 0.2, 0.025), frame, [x, top / 2, z]);
    b.add(beam(0.34, 0.3, 0.34, 0.03), base, [x, 0.12, z]);
    rod(b, frame, [x, top - 0.7, z], [x, top - 0.08, z - s * 0.62], 0.05, 6);
  }
  b.add(beam(0.18, 0.2, GATE * 2 + 1.5, 0.02), frame, [x, top + 0.02, 0]);
  b.add(beam(0.62, 0.04, GATE * 2 + 1.8), roofing(0x50575a), [x - 0.02, top + 0.2, 0], [0, 0, 0.12]);
  for (const s of [-1, 1]) rod(b, metal, [x, top - 0.06, s * 1.7], [x, top - 0.3, s * 1.7], 0.012, 5);
  b.add(beam(0.07, 0.86, 4.1, 0.015), wood(WOOD.mid), [x, top - 0.72, 0]);
  // (deux faces dos à dos : l'enseigne se lit à l'endroit des deux côtés)
  const face = new THREE.MeshStandardMaterial({ map: signTexture(label, '#2a4a3b'), roughness: 0.7 });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.96, 0.72), face);
    m.position.set(x + s * 0.041, top - 0.72, 0);
    m.rotation.y = (s * Math.PI) / 2;
    g.add(m);
  }
}

/** Cabane du jury (face à +Z) : bardage peint, baie vitrée, auvent. */
function juryHut() {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const wall = painted(PAINT.cream);
  const trim = painted(PAINT.fir);
  const [w, h, d] = [2.6, 2.3, 2.2];
  for (let i = 0; i < 12; i++) {
    const y = 0.12 + (i + 0.5) * ((h - 0.1) / 12);
    // (planches à clin, sauf devant la baie)
    if (y < 0.95 || y > 1.95) b.add(beam(w, 0.2, 0.05), wall, [0, y, d / 2 - 0.02], [-0.09, 0, 0]);
    b.add(beam(w, 0.2, 0.05), wall, [0, y, -d / 2 + 0.02], [0.09, 0, 0]);
    for (const s of [-1, 1]) b.add(beam(0.05, 0.2, d), wall, [s * (w / 2 - 0.02), y, 0], [0, 0, s * 0.09]);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(beam(0.12, h, 0.12), trim, [sx * w / 2, h / 2, sz * d / 2]);
  b.add(beam(w + 0.1, 0.16, d + 0.1), wood(WOOD.grey), [0, 0.07, 0]);
  b.add(new THREE.BoxGeometry(w - 0.1, 1.0, 0.03), plain(0x26323a, 0.1, { envMapIntensity: 1.3 }), [0, 1.45, d / 2 - 0.04]);
  for (const y of [0.95, 1.95]) b.add(beam(w, 0.08, 0.09), trim, [0, y, d / 2]);
  for (const x of [-0.45, 0.45]) b.add(beam(0.06, 1, 0.07), trim, [x, 1.45, d / 2]);
  b.add(beam(w + 0.2, 0.05, 0.3), wood(WOOD.light), [0, 0.92, d / 2 + 0.12]);
  b.add(beam(w + 0.7, 0.06, d + 1), roofing(0x50575a), [0, h + 0.16, 0.12], [0.1, 0, 0]);
  b.build(g);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.275), new THREE.MeshStandardMaterial({ map: signTexture('Jury', '#2a4a3b'), roughness: 0.7 }));
  plate.position.set(0, 2.14, d / 2 + 0.06);
  g.add(plate);
  return g;
}

/** Le terrain de concours complet. hw, hd : demi-dimensions de la carrière. */
export function showgroundModel(hw, hd, label) {
  const g = new THREE.Group();
  // Sable : au ras du terrain (bien plat ici), là où marchent cavaliers et chevaux ; décalage de profondeur pour
  // passer devant le terrain. (À 3,5 cm, il cachait l'ombre de contact des chevaux et les sabots s'y enfonçaient.)
  // (le sable du paddock, ratissé pour le concours)
  const [sandW, sandD] = [hw * 2 - 0.2, hd * 2 - 0.2];
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(sandW, sandD), sandMaterial(0xb39d76, { w: sandW, d: sandD, raked: 1 }));
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = 0.004;
  sand.receiveShadow = true;
  g.add(sand);
  g.userData.sand = sand;
  const b = new MeshBatch();
  const white = painted();
  rails(b, hw, hd, veilFence(painted()));
  gateway(g, b, hw + 0.4, label);
  const stand = grandstand(hw * 1.3);
  stand.position.set(-2, 0, hd + 1.4);
  g.add(stand);
  g.userData.stand = stand;
  const jury = juryHut();
  jury.position.set(-hw - 2.6, 0, -6);
  jury.rotation.y = Math.PI / 2;
  g.add(jury);
  // Mâts, drapeaux et guirlandes (la tribune occupe le côté +Z)
  const corners = [[-hw - 0.6, -hd - 0.6], [hw + 0.6, -hd - 0.6], [hw + 0.6, hd + 0.6], [-hw - 0.6, hd + 0.6]];
  const metal = iron();
  const cloths = FLAG_COLORS.map((c) => canvasCloth(c));
  corners.forEach(([x, z], i) => {
    b.add(new THREE.CylinderGeometry(0.045, 0.07, 5.5, 10), white, [x, 2.75, z]);
    b.add(new THREE.SphereGeometry(0.07, 10, 8), metal, [x, 5.54, z]);
    // (le drapeau ondule : une bande de six plis)
    const cloth = new THREE.PlaneGeometry(1.1, 0.62, 6, 1);
    const p = cloth.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getX(k) + 0.55) * 5.5) * 0.07 * (p.getX(k) + 0.55));
    cloth.computeVertexNormals();
    b.add(cloth, cloths[i % cloths.length], [x + 0.6, 5.12, z]);
  });
  for (const [i, j] of [[0, 1], [1, 2], [3, 0]]) bunting(g, [corners[i][0], 4.6, corners[i][1]], [corners[j][0], 4.6, corners[j][1]]);
  b.build(g);
  return g;
}
