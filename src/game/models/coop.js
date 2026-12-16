// 🐔 Le poulailler (construction 'coop', 6 m × 5 m) : la cabane en bois sur pilotis au fond, avec sa rampe, sa petite
// trappe et son coffre de pondoirs au toit rouge ; devant, le petit enclos grillagé où les poules se promènent, avec
// le perchoir, la mangeoire à grain et l'abreuvoir. Tout est généré par le code.
// Repère local : l'entrée regarde vers +z (comme les autres constructions), origine au sol, au centre.
// Les poules elles-mêmes (createHen, src/game/models/henReal.js) sont posées par src/game/HenHouse.js dans RUN.

import * as THREE from 'three';
import { signTexture, planksTexture, roofTexture, strawTexture, buildingNormal } from '../textures.js';
import { MeshBatch } from './shapes.js';

/** Le petit enclos (où vivent les poules le jour), en mètres dans le repère du poulailler. */
export const RUN = { x0: -2.6, x1: 2.6, z0: -0.2, z1: 2.1 };
/** La cabane : centre, largeur (x), profondeur (z), hauteur du plancher, des murs. */
export const HOUSE = { x: -0.4, z: -1.45, w: 3.6, d: 1.9, floor: 0.55, wall: 1.25 };
/** Le perchoir, la mangeoire et l'abreuvoir dans l'enclos ([x, z]). */
export const PERCH = { x0: -2.3, x1: -1.1, z: 1.5, y: 0.42 };
export const FEEDER = [1.1, 1.5];
export const WATERER = [2.1, 0.7];

const FENCE = { x: 2.9, zFront: 2.45, h: 1.35, post: 1.3 };
const NESTS = { x0: HOUSE.x + HOUSE.w / 2, w: 0.6, z0: HOUSE.z - 0.75, z1: HOUSE.z + 0.75, y0: HOUSE.floor + 0.08, h: 0.55 };
const TRAPDOOR = { x: HOUSE.x - 0.9, w: 0.34, h: 0.4 };
const MESH_CELL = 16;

const mat = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function tiled(tex, rx = 1, ry = 1) {
  const t = tex.clone();
  t.repeat.set(rx, ry);
  t.userData = {};
  return t;
}

/** Bois peint ou brut, avec son relief en qualité haute. */
function planks(color, rx = 1, ry = 1) {
  const extra = { map: tiled(planksTexture(), rx, ry) };
  const n = buildingNormal('planks');
  if (n) extra.normalMap = tiled(n, rx, ry);
  return mat(color, 0.85, extra);
}

/** Le grillage à poules : des mailles fines sur fond transparent (une texture partagée). */
let meshTex = null;
function chickenWire() {
  if (meshTex) return meshTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(205, 210, 214, 1)';
  x.lineWidth = 2;
  for (let i = 0; i <= 64; i += MESH_CELL) {
    x.beginPath();
    x.moveTo(i, 0);
    x.lineTo(i + MESH_CELL / 2, 64);
    x.moveTo(i, 0);
    x.lineTo(i - MESH_CELL / 2, 64);
    x.stroke();
  }
  meshTex = new THREE.CanvasTexture(c);
  meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping;
  meshTex.colorSpace = THREE.SRGBColorSpace;
  return meshTex;
}

/** Les pièces fixes, fusionnées par matière (un appel de rendu par matière). */
function batcher(parent) {
  const b = new MeshBatch();
  return {
    add: (geo, material, pos, rot) => b.add(geo, material, pos, rot),
    flush: () => b.build(parent),
  };
}

/** Toit à deux pans (faîte le long de x). */
function gableGeo(w, d, h, overhang) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2 - overhang, -0.06);
  s.lineTo(d / 2 + overhang, -0.06);
  s.lineTo(d / 2 + overhang, 0);
  s.lineTo(0, h);
  s.lineTo(-d / 2 - overhang, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: w + overhang * 2, bevelEnabled: false });
  geo.translate(0, 0, -(w + overhang * 2) / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/** La cabane sur pilotis : plancher, murs, toit, trappe, rampe à barreaux. */
function house(b, m) {
  const H = HOUSE;
  const top = H.floor + H.wall;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) b.add(new THREE.BoxGeometry(0.12, top, 0.12), m.post, [H.x + sx * (H.w / 2 - 0.06), top / 2, H.z + sz * (H.d / 2 - 0.06)]);
  }
  b.add(new THREE.BoxGeometry(H.w, 0.08, H.d), m.post, [H.x, H.floor, H.z]);
  b.add(new THREE.BoxGeometry(H.w, H.wall, 0.06), m.wall, [H.x, H.floor + H.wall / 2, H.z - H.d / 2]);
  for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.06, H.wall, H.d), m.wall, [H.x + sx * H.w / 2, H.floor + H.wall / 2, H.z]);
  // la façade, percée de la trappe des poules (deux morceaux de mur de part et d'autre, un au-dessus)
  const fz = H.z + H.d / 2;
  const left = TRAPDOOR.x - TRAPDOOR.w / 2 - (H.x - H.w / 2);
  const right = H.x + H.w / 2 - (TRAPDOOR.x + TRAPDOOR.w / 2);
  b.add(new THREE.BoxGeometry(left, H.wall, 0.06), m.wall, [H.x - H.w / 2 + left / 2, H.floor + H.wall / 2, fz]);
  b.add(new THREE.BoxGeometry(right, H.wall, 0.06), m.wall, [H.x + H.w / 2 - right / 2, H.floor + H.wall / 2, fz]);
  b.add(new THREE.BoxGeometry(TRAPDOOR.w, H.wall - TRAPDOOR.h, 0.06), m.wall, [TRAPDOOR.x, H.floor + TRAPDOOR.h + (H.wall - TRAPDOOR.h) / 2, fz]);
  b.add(new THREE.BoxGeometry(TRAPDOOR.w + 0.08, TRAPDOOR.h + 0.06, 0.02), m.dark, [TRAPDOOR.x, H.floor + TRAPDOOR.h / 2, fz - 0.05]);
  // une petite fenêtre en losange, et les bandes blanches des coins
  b.add(new THREE.BoxGeometry(0.32, 0.32, 0.03), m.trim, [H.x + 0.6, H.floor + H.wall * 0.62, fz + 0.02], [0, 0, Math.PI / 4]);
  b.add(new THREE.BoxGeometry(0.24, 0.24, 0.035), m.dark, [H.x + 0.6, H.floor + H.wall * 0.62, fz + 0.025], [0, 0, Math.PI / 4]);
  b.add(gableGeo(H.w, H.d, 0.75, 0.22), m.roof, [H.x, top, H.z]);
  // la rampe : de la trappe au sol, avec ses barreaux
  const run = 1.05;
  const slope = Math.atan2(H.floor, run);
  const len = Math.hypot(H.floor, run);
  b.add(new THREE.BoxGeometry(0.3, 0.03, len), m.post, [TRAPDOOR.x, H.floor / 2, fz + run / 2], [slope, 0, 0]);
  for (let i = 1; i < 5; i++) {
    const k = i / 5;
    b.add(new THREE.BoxGeometry(0.3, 0.025, 0.025), m.trim, [TRAPDOOR.x, H.floor * (1 - k) + 0.025, fz + run * k], [slope, 0, 0]);
  }
}

/** Le coffre des pondoirs, collé au côté de la cabane : trois nids de paille sous un toit rouge qui se soulève. */
function nestBox(b, m) {
  const N = NESTS;
  const cx = N.x0 + N.w / 2;
  const cz = (N.z0 + N.z1) / 2;
  const d = N.z1 - N.z0;
  b.add(new THREE.BoxGeometry(N.w, N.h, d), m.wall, [cx, N.y0 + N.h / 2, cz]);
  b.add(new THREE.BoxGeometry(N.w + 0.12, 0.05, d + 0.12), m.roof, [cx + 0.03, N.y0 + N.h + 0.07, cz], [0, 0, -0.32]);
  for (const sz of [-1, 1]) b.add(new THREE.BoxGeometry(0.08, N.y0, 0.08), m.post, [N.x0 + N.w - 0.06, N.y0 / 2, cz + sz * (d / 2 - 0.06)]);
  // la paille qui dépasse des nids, et les trois petites portes rondes
  for (let i = 0; i < 3; i++) {
    const z = N.z0 + (d * (i + 0.5)) / 3;
    b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 14), m.dark, [N.x0 + N.w + 0.005, N.y0 + N.h * 0.45, z], [0, 0, Math.PI / 2]);
    b.add(new THREE.BoxGeometry(0.06, 0.05, 0.2), m.straw, [N.x0 + N.w + 0.01, N.y0 + N.h * 0.22, z]);
  }
}

/** La clôture grillagée de l'enclos (devant, sur les côtés), sa porte, ses poteaux qui suivent le sol. */
function fence(g, b, m, ground) {
  const F = FENCE;
  const backZ = HOUSE.z + HOUSE.d / 2 - 0.05;
  const sides = [
    [[-F.x, backZ], [-F.x, F.zFront]],
    [[-F.x, F.zFront], [F.x, F.zFront]],
    [[F.x, F.zFront], [F.x, backZ]],
  ];
  for (const [[ax, az], [bx, bz]] of sides) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / F.post));
    const angle = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n;
      const z = az + ((bz - az) * i) / n;
      b.add(new THREE.BoxGeometry(0.09, F.h, 0.09), m.post, [x, ground(x, z) + F.h / 2, z]);
    }
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const y = ground(mx, mz);
    b.add(new THREE.BoxGeometry(0.05, 0.06, len), m.post, [mx, y + F.h - 0.03, mz], [0, angle, 0]);
    b.add(new THREE.BoxGeometry(0.05, 0.06, len), m.post, [mx, y + 0.12, mz], [0, angle, 0]);
    const wire = new THREE.Mesh(new THREE.PlaneGeometry(len, F.h - 0.1), m.wire(len, F.h));
    wire.position.set(mx, y + F.h / 2, mz);
    wire.rotation.y = angle + Math.PI / 2;
    g.add(wire);
  }
  // la porte de l'enclos (fermée), un peu plus sombre
  b.add(new THREE.BoxGeometry(0.9, 1.1, 0.04), m.gate, [1.9, ground(1.9, F.zFront) + 0.62, F.zFront + 0.04]);
}

/** Le perchoir, la mangeoire à grain (galvanisée) et l'abreuvoir à socle rouge. */
function runProps(b, m, ground) {
  for (const x of [PERCH.x0, PERCH.x1]) b.add(new THREE.BoxGeometry(0.07, PERCH.y + 0.05, 0.07), m.post, [x, ground(x, PERCH.z) + (PERCH.y + 0.05) / 2, PERCH.z]);
  b.add(new THREE.CylinderGeometry(0.03, 0.03, PERCH.x1 - PERCH.x0 + 0.1, 8), m.trim, [(PERCH.x0 + PERCH.x1) / 2, ground(PERCH.x0, PERCH.z) + PERCH.y, PERCH.z], [0, 0, Math.PI / 2]);
  const [fx, fz] = FEEDER;
  const fy = ground(fx, fz);
  b.add(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 20), m.metal, [fx, fy + 0.03, fz]);
  b.add(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 16), m.metal, [fx, fy + 0.23, fz]);
  b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20), m.grain, [fx, fy + 0.065, fz]);
  const [wx, wz] = WATERER;
  const wy = ground(wx, wz);
  b.add(new THREE.CylinderGeometry(0.2, 0.21, 0.05, 20), m.red, [wx, wy + 0.025, wz]);
  b.add(new THREE.CylinderGeometry(0.13, 0.15, 0.3, 16), m.water, [wx, wy + 0.2, wz]);
  b.add(new THREE.SphereGeometry(0.13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.red, [wx, wy + 0.35, wz]);
}

/** Les matières du poulailler (une par sorte de bois, de métal…). */
function materials() {
  const wireMats = new Map();
  return {
    wall: planks(0xc98b52, 0.8, 0.8),
    post: planks(0x7a5236, 0.3, 0.6),
    trim: mat(0xf5efe2, 0.8),
    dark: mat(0x2a1e16, 1),
    roof: mat(0xb8402f, 0.75, { map: tiled(roofTexture('shingle'), 0.6, 0.6) }),
    gate: planks(0x9a6a3e, 0.5, 0.5),
    straw: mat(0xffffff, 1, { map: tiled(strawTexture(), 1, 1) }),
    metal: mat(0xb9c1c8, 0.35, { metalness: 0.6 }),
    grain: mat(0xd8b25a, 0.9),
    red: mat(0xc8392f, 0.5),
    water: mat(0xdfe8ee, 0.25, { transparent: true, opacity: 0.75 }),
    wire(len, h) {
      const key = `${len.toFixed(2)}x${h}`;
      if (!wireMats.has(key)) {
        wireMats.set(key, new THREE.MeshStandardMaterial({ map: tiled(chickenWire(), len * 3, h * 3), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.6 }));
      }
      return wireMats.get(key);
    },
  };
}

/** Le sol de l'enclos : de la terre et un peu de paille éparpillée. */
function runFloor(g) {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(FENCE.x * 2 - 0.1, FENCE.zFront - (HOUSE.z + HOUSE.d / 2) + 0.4),
    mat(0xc9b083, 1, { map: tiled(strawTexture(), 3, 2) }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.025, (FENCE.zFront + HOUSE.z + HOUSE.d / 2) / 2 - 0.1);
  floor.receiveShadow = true;
  g.add(floor);
}

/** Le poulailler. def : le catalogue (STRUCTURES.coop) ; label : le nom sur le panneau ; ground : la pente du sol. */
export function coopModel(def, label = '', ground = () => 0) {
  const g = new THREE.Group();
  const m = materials();
  const b = batcher(g);
  house(b, m);
  nestBox(b, m);
  fence(g, b, m, ground);
  runProps(b, m, ground);
  b.flush();
  runFloor(g);
  if (label) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), mat(0xffffff, 0.7, { map: signTexture(label, '#7a4b2a', '#fff8e8', '🐔') }));
    sign.position.set(HOUSE.x, HOUSE.floor + HOUSE.wall + 0.32, HOUSE.z + HOUSE.d / 2 + 0.26);
    g.add(sign);
  }
  g.userData.coop = { w: def?.w ?? 6, d: def?.d ?? 5 };
  return g;
}
