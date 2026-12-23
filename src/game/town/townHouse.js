// 🏘️ Une maison de la rue : enduit de couleur, chaînes d'angle, fenêtres à petits bois, volets, géraniums, toit à deux
// pans (la gouttière ou le pignon sur la rue), lucarnes, cheminée ; au rez-de-chaussée, une vitrine sous son store, une
// arcade ou une porte. Repère local : la façade sur le plan z = 0, tournée vers +z ; la maison derrière.

import * as THREE from 'three';

import { ironSign } from './townSigns.js';

const GROUND_FLOOR = 3.3; // (m)
const FLOOR = 2.75; // (m)
const TRIM = 0xf1ebdf;
const SILL = 0xcfc8ba;
const LEAF = 0x4c8038;
const GERANIUM = [0xd23a3f, 0xe0566b, 0xcf3340, 0xf0e6e4];
const SOIL_BOX = 0x6b4a33;
const WINDOW = { w: 0.92, h: 1.32, bay: 1.85 };

/** Une fenêtre : cadre, vitre, croisillons, appui, volets ouverts à deux couleurs, jardinière. */
function windowAt(b, x, y, { w = WINDOW.w, h = WINDOW.h, shutter = null, stripe = null, flowers = false, seed = 0 } = {}) {
  b.put('glass', new THREE.PlaneGeometry(w, h), 0, [x, y, 0.015]);
  for (const s of [-1, 1]) {
    b.box('paint', [w + 0.18, 0.09, 0.1], TRIM, [x, y + s * (h / 2 + 0.045), 0.03]);
    b.box('paint', [0.09, h, 0.1], TRIM, [x + s * (w / 2 + 0.045), y, 0.03]);
  }
  b.box('paint', [0.05, h, 0.05], TRIM, [x, y, 0.03]);
  b.box('paint', [w, 0.045, 0.05], TRIM, [x, y + h * 0.16, 0.03]);
  b.box('stone', [w + 0.34, 0.09, 0.2], SILL, [x, y - h / 2 - 0.13, 0.07]);
  if (shutter !== null) shutters(b, x, y, { w, h, shutter, stripe });
  if (flowers) flowerBox(b, x, y - h / 2 - 0.02, w, seed);
}

/** Les volets, parfois à chevrons (les « flammes » des maisons de la région). */
function shutters(b, x, y, { w, h, shutter, stripe }) {
  const sw = w / 2 + 0.02;
  for (const s of [-1, 1]) {
    const cx = x + s * (w / 2 + 0.12 + sw / 2);
    b.box('planks', [sw, h + 0.12, 0.05], shutter, [cx, y, 0.045]);
    if (stripe === null) continue;
    for (const k of [-0.26, 0.06, 0.38]) b.box('paint', [sw * 1.02, 0.1, 0.012], stripe, [cx, y + k * h, 0.076], [0, 0, s * 0.62]);
  }
}

/** Une jardinière de géraniums qui débordent. */
function flowerBox(b, x, y, w, seed) {
  b.box('planks', [w + 0.16, 0.18, 0.22], SOIL_BOX, [x, y, 0.2]);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const fx = x + (i / (n - 1) - 0.5) * (w + 0.04);
    const up = ((i * 7 + seed) % 3) * 0.035;
    b.put('leaf', new THREE.IcosahedronGeometry(0.12, 0), LEAF, [fx, y + 0.12 + up, 0.22], [i, seed, 0]);
    b.put('bloom', new THREE.IcosahedronGeometry(0.095, 0), GERANIUM[(i + seed) % GERANIUM.length], [fx + 0.03, y + 0.21 + up, 0.26 + (i % 2) * 0.04], [seed, i, 0]);
    if (i % 2) b.put('bloom', new THREE.IcosahedronGeometry(0.075, 0), GERANIUM[(i + seed + 1) % GERANIUM.length], [fx, y + 0.03, 0.34], [i, 0, seed]);
  }
}

/** Une porte pleine à deux marches, sous son linteau. */
function doorAt(b, x, color, w = 1) {
  b.box('stone', [w + 0.7, 0.14, 0.55], SILL, [x, 0.07, 0.24]);
  b.box('planks', [w, 2.15, 0.09], color, [x, 1.2, 0.03]);
  for (const s of [-1, 1]) b.box('stone', [0.16, 2.3, 0.14], SILL, [x + s * (w / 2 + 0.08), 1.25, 0.05]);
  b.box('stone', [w + 0.4, 0.2, 0.18], SILL, [x, 2.42, 0.07]);
  b.put('gloss', new THREE.SphereGeometry(0.04, 8, 6), 0xb58a3c, [x + w * 0.36, 1.15, 0.1]);
}

/** Un store à rayures, au-dessus d'une vitrine. */
function awning(b, x, w, [c1, c2]) {
  const n = Math.max(4, Math.round(w / 0.42));
  const [y0, y1, out] = [2.95, 2.45, 1.15];
  for (let i = 0; i < n; i++) {
    const [xa, xb] = [x - w / 2 + (i / n) * w, x - w / 2 + ((i + 1) / n) * w];
    const color = i % 2 ? c1 : c2;
    b.put('cloth', quad([xa, y0, 0.06], [xb, y0, 0.06], [xb, y1, out], [xa, y1, out]), color);
    b.put('cloth', quad([xa, y1, out], [xb, y1, out], [xb, y1 - 0.2, out + 0.01], [xa, y1 - 0.2, out + 0.01]), color);
  }
  for (const s of [-1, 1]) b.rod('iron', [x + s * (w / 2 - 0.05), 2.35, 0.05], [x + s * (w / 2 - 0.05), y1 - 0.02, out - 0.03], 0.018, 0x2c2c30, 5);
}

/** Un panneau à quatre coins (a, b, c, d dans le sens direct vu de dehors). */
function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...d, ...c, ...a, ...c, ...b], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
  g.computeVertexNormals();
  return g;
}

/** Une vitrine éclairée entre deux piliers, sa porte vitrée, son étal derrière la vitre, son store. */
function shopFront(b, w, shop, seed) {
  const { frame = 0x3a4a44, stripes = [0xf2ece0, 0x8a3b36], goods = [0xd9b36c] } = shop;
  const side = shop.door === 'left' ? -1 : 1;
  const doorW = 1.05;
  const glassW = w - doorW - 1.5;
  const gx = -side * (doorW + 0.35) / 2;
  const dx = side * (w / 2 - doorW / 2 - 0.45);
  b.box('paint', [glassW + 0.3, 0.55, 0.14], frame, [gx, 0.36, 0.04]);
  b.put('glass', new THREE.PlaneGeometry(glassW, 1.75), 0, [gx, 1.5, 0.035]);
  for (const s of [-1, 0, 1]) b.box('paint', [0.1, 1.85, 0.12], frame, [gx + (s * (glassW + 0.1)) / 2, 1.5, 0.05]);
  b.box('paint', [w - 0.7, 0.34, 0.16], frame, [0, 2.57, 0.06]);
  b.put('glass', new THREE.PlaneGeometry(doorW - 0.24, 1.7), 0, [dx, 1.35, 0.05]);
  for (const s of [-1, 1]) b.box('paint', [0.12, 2.35, 0.13], frame, [dx + (s * (doorW - 0.1)) / 2, 1.2, 0.05]);
  b.box('paint', [doorW - 0.2, 0.45, 0.1], frame, [dx, 0.27, 0.04]);
  b.box('stone', [w - 0.6, 0.1, 0.4], SILL, [0, 0.05, 0.2]);
  // (devant la vitrine : ce qu'on y vend, en caisses ou en pots)
  for (let i = 0; i < 3; i++) {
    const x = gx + (i - 1) * Math.min(0.75, glassW / 3.2);
    b.box('planks', [0.55, 0.32, 0.36], 0x8a6a46, [x, 0.16, 0.5]);
    for (let k = 0; k < 5; k++) {
      b.put('paint', new THREE.IcosahedronGeometry(0.1, 0), goods[(k + i + seed) % goods.length], [x + (k % 3 - 1) * 0.16, 0.36 + (k > 2 ? 0.05 : 0), 0.42 + (k % 2) * 0.15], [k, i, 0]);
    }
  }
  awning(b, 0, w - 0.5, stripes);
}

/** Des arcades de pierre : deux arches profondes, une porte dans l'ombre. */
function arcade(b, w, wall, door) {
  const n = w > 7 ? 3 : 2;
  const bay = (w - 0.5) / n;
  const r = bay / 2 - 0.28;
  const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, GROUND_FLOOR], [-w / 2, GROUND_FLOOR]].map((p) => new THREE.Vector2(...p)));
  for (let i = 0; i < n; i++) {
    const cx = (i - (n - 1) / 2) * bay;
    const hole = new THREE.Path();
    hole.moveTo(cx - r, 0.02);
    hole.lineTo(cx - r, 1.75);
    hole.absarc(cx, 1.75, r, Math.PI, 0, true);
    hole.lineTo(cx + r, 0.02);
    shape.holes.push(hole);
  }
  b.put('stone', new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: 10 }), 0xc9bfae, [0, 0, 0.02]);
  b.box('plaster', [w - 0.1, GROUND_FLOOR, 0.1], wall, [0, GROUND_FLOOR / 2, -0.02]);
  b.put('glass', new THREE.PlaneGeometry(1.2, 1.4), 0, [-(n - 1) * bay / 2, 1.5, 0.05]);
  b.box('planks', [1.05, 2.2, 0.08], door, [(n - 1) * bay / 2, 1.1, 0.06]);
}

/** Le toit : deux pans débordants ; side 'eave' : la gouttière sur la rue ; 'gable' : le pignon. */
function roof(b, { w, d, top, rise, side, kind, tint, wall, boards }) {
  const over = 0.55;
  const isGable = side === 'gable';
  const [half, len] = isGable ? [w / 2, d] : [d / 2, w];
  const slope = Math.atan2(rise, half);
  const run = (half + over) / Math.cos(slope);
  const thick = 0.16;
  b.local([0, top, -d / 2], isGable ? 0 : Math.PI / 2, () => {
    // (repère du toit : le faîte le long de z, les pans vers ±x)
    for (const s of [-1, 1]) {
      const mid = run / 2;
      b.put(kind, new THREE.BoxGeometry(run, thick, len + (isGable ? over * 1.4 : 0.1)), tint, [s * Math.cos(slope) * mid, rise - Math.sin(slope) * mid + thick / 2, isGable ? over * 0.3 : 0], [0, 0, -s * slope]);
      b.box('planks', [0.1, 0.16, len + 0.1], 0x6d5641, [s * (half + over - 0.04), -Math.tan(slope) * over - 0.02, 0]);
    }
    b.put(kind, new THREE.CylinderGeometry(0.13, 0.13, len + (isGable ? over * 1.4 : 0.1), 7), tint, [0, rise + 0.16, isGable ? over * 0.3 : 0], [Math.PI / 2, 0, 0]);
    const tri = new THREE.Shape([[-half, -0.02], [half, -0.02], [0, rise]].map((p) => new THREE.Vector2(...p)));
    for (const s of [-1, 1]) b.put(boards ? 'planks' : 'plaster', new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), boards ?? wall, [0, 0, s > 0 ? len / 2 - 0.12 : -len / 2]);
  });
  return { slope, over };
}

/** Des lucarnes dans le pan de la rue (toit à gouttière). */
function dormers(b, { w, d, top, rise, kind, tint, wall }, n) {
  const back = 0.95;
  const deep = Math.min(d / 2 - 1.1, (1.35 * d) / (2 * rise));
  for (let i = 0; i < n; i++) {
    b.local([(i - (n - 1) / 2) * (w / (n + 0.3)), top + (rise * back) / (d / 2) - 0.12, -back], 0, () => {
      b.box('plaster', [1.15, 1.25, deep], wall, [0, 0.6, -deep / 2]);
      windowAt(b, 0, 0.68, { w: 0.6, h: 0.78 });
      const gable = new THREE.Shape([[-0.58, 0], [0.58, 0], [0, 0.42]].map((p) => new THREE.Vector2(...p)));
      b.put('plaster', new THREE.ExtrudeGeometry(gable, { depth: 0.1, bevelEnabled: false }), wall, [0, 1.22, -0.1]);
      for (const s of [-1, 1]) b.put(kind, new THREE.BoxGeometry(0.92, 0.1, deep + 0.4), tint, [s * 0.37, 1.45, -deep / 2 + 0.14], [0, 0, -s * 0.62]);
    });
  }
}

/** Les fenêtres d'un étage, réparties sur la largeur. */
function row(b, w, y, o) {
  const n = Math.max(1, Math.floor((w - 0.9) / WINDOW.bay));
  for (let i = 0; i < n; i++) windowAt(b, (i - (n - 1) / 2) * ((w - 0.5) / n), y, { ...o, seed: (o.seed ?? 0) + i * 5 });
}

/**
 * Construit une maison dans le lot b, au repère courant (b.local). spec : { w, d, floors, wall, shutter, stripe, side,
 * roofKind, tint, rise, ground: 'shop' | 'arcade' | 'door', shop, sign, boards, dormers, chimney, seed }.
 */
export function townHouse(b, spec) {
  const { w, d = 8, floors = 2, wall, shutter, stripe = null, side = 'eave', roofKind = 'tiles', tint = 0xffffff, rise = 2.6, ground = 'door', seed = 0 } = spec;
  const top = GROUND_FLOOR + floors * FLOOR;
  b.box('plaster', [w, top, d], wall, [0, top / 2, -d / 2]);
  if (ground !== 'arcade') b.box('stone', [w + 0.06, 0.45, 0.12], 0xb7ad9c, [0, 0.22, 0]);
  b.box('stone', [w + 0.04, 0.16, 0.12], SILL, [0, GROUND_FLOOR + 0.02, 0.02]);
  for (const s of [-1, 1]) for (let y = 0.6, i = 0; y < top - 0.3; y += 0.5, i++) b.box('stone', [i % 2 ? 0.34 : 0.5, 0.42, 0.05], 0xcabfad, [s * (w / 2 - (i % 2 ? 0.17 : 0.25)), y, 0.012]);
  if (ground === 'shop') shopFront(b, w, spec.shop ?? {}, seed);
  else if (ground === 'arcade') arcade(b, w, wall, spec.door ?? 0x5a4030);
  else {
    const doorX = (seed % 2 ? 1 : -1) * (w / 2 - 1.3);
    doorAt(b, doorX, spec.door ?? 0x4f5f4a);
    for (let x = doorX - Math.sign(doorX) * 2; Math.abs(x) < w / 2 - 0.8; x -= Math.sign(doorX) * WINDOW.bay) windowAt(b, x, 1.75, { h: 1.25, shutter, stripe, flowers: true, seed });
  }
  for (let f = 0; f < floors; f++) row(b, w, GROUND_FLOOR + f * FLOOR + 1.45, { shutter, stripe, flowers: (f + seed) % 2 === 0 || floors < 3, seed: seed + f });
  const R = { w, d, top, rise, side, kind: roofKind, tint, wall, boards: spec.boards };
  roof(b, R);
  if (side === 'gable') windowAt(b, 0, top + rise * 0.36, { w: 0.7, h: 0.85 });
  if (spec.dormers) dormers(b, R, spec.dormers);
  if (spec.chimney !== false) {
    const cx = (seed % 3 - 1) * w * 0.26;
    b.box('plaster', [0.62, 1.7, 0.62], 0xd8cdbb, [cx, top + rise * 0.72 + 0.35, -d * 0.62]);
    b.box('stone', [0.78, 0.12, 0.78], 0xb0a797, [cx, top + rise * 0.72 + 1.22, -d * 0.62]);
  }
  if (spec.sign) ironSign(b, { ...spec.sign, x: (spec.sign.side ?? -1) * (w / 2 - 0.6), y: GROUND_FLOOR + 0.55 });
}

export { quad, windowAt };
