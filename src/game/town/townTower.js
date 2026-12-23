// 🏘️ Au bout de la rue : la tour-porte du château (ses créneaux, son toit pointu, son horloge et son drapeau) entre deux
// pans du vieux rempart ; derrière, le donjon rond sur sa butte. Repère local : la porte regarde vers +z.

import * as THREE from 'three';

import { windowAt } from './townHouse.js';

const WALL = 0xb9ae9b;
const WALL_DARK = 0xa39886;
const TOWER = { w: 6.4, d: 6, h: 12.5, roof: 5.2 };
const GATE = { r: 1.55, spring: 2.5 };
const RAMPART = { h: 5.4, thick: 1.3 };

/** Un mur percé d'une porte en arc (w × h, épais de d). */
function gateWall(w, h, d) {
  const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map((p) => new THREE.Vector2(...p)));
  const hole = new THREE.Path();
  hole.moveTo(-GATE.r, 0.01);
  hole.lineTo(-GATE.r, GATE.spring);
  hole.absarc(0, GATE.spring, GATE.r, Math.PI, 0, true);
  hole.lineTo(GATE.r, 0.01);
  s.holes.push(hole);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 12 });
}

/** Des créneaux le long de x, à la hauteur y. */
function battlements(b, w, y, z, color) {
  const n = Math.round(w / 1.1);
  for (let i = 0; i < n; i++) b.box('stone', [0.62, 0.75, 0.4], color, [((i + 0.5) / n - 0.5) * w, y + 0.37, z]);
}

/** L'horloge de la tour : cadran blanc, aiguilles dorées, douze repères. */
function clock(b, y, z) {
  b.put('paint', new THREE.CylinderGeometry(0.95, 0.95, 0.08, 28), 0xf3efe4, [0, y, z], [Math.PI / 2, 0, 0]);
  b.put('gloss', new THREE.TorusGeometry(0.95, 0.05, 6, 28), 0xc39a45, [0, y, z + 0.04]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.box('gloss', [0.045, i % 3 ? 0.12 : 0.22, 0.03], 0x2f2b26, [Math.sin(a) * 0.78, y + Math.cos(a) * 0.78, z + 0.05], [0, 0, -a]);
  }
  b.box('gloss', [0.07, 0.5, 0.03], 0x2f2b26, [0.12, y + 0.18, z + 0.07], [0, 0, -0.6]);
  b.box('gloss', [0.05, 0.72, 0.03], 0x2f2b26, [-0.2, y + 0.26, z + 0.08], [0, 0, 0.65]);
}

/** La tour-porte, le rempart de part et d'autre (half : demi-longueur), et le donjon derrière. */
export function castleGate(b, { half = 9 }) {
  const { w, d, h, roof } = TOWER;
  b.put('stone', gateWall(w, h, 0.9), WALL, [0, 0, d / 2 - 0.9]);
  b.box('stone', [0.8, h, d - 0.9], WALL, [-w / 2 + 0.4, h / 2, -0.45]);
  b.box('stone', [0.8, h, d - 0.9], WALL, [w / 2 - 0.4, h / 2, -0.45]);
  b.box('stone', [w, h - 4.4, 0.8], WALL, [0, 4.4 + (h - 4.4) / 2, -d / 2 + 0.4]);
  // (le passage : la herse à demi levée, et la lourde porte fermée au fond)
  b.box('planks', [GATE.r * 2 + 0.2, 4.4, 0.18], 0x5a4331, [0, 2.2, -d / 2 + 0.6]);
  for (let i = -2; i <= 2; i++) b.box('iron', [0.07, 1.5, 0.07], 0x2a2b2e, [i * 0.62, GATE.spring + 0.9, d / 2 - 0.5]);
  for (const y of [GATE.spring + 0.5, GATE.spring + 1.1]) b.box('iron', [GATE.r * 2, 0.07, 0.07], 0x2a2b2e, [0, y, d / 2 - 0.5]);
  for (const [x, y] of [[-1.5, 6.2], [1.5, 6.2]]) b.local([x, y, d / 2], 0, () => windowAt(b, 0, 0, { w: 0.6, h: 1.1 }));
  clock(b, 9.2, d / 2 + 0.05);
  // (encorbellement, puis le toit à quatre pans et sa boule)
  b.box('stone', [w + 0.7, 0.55, d + 0.7], WALL_DARK, [0, h + 0.1, 0]);
  battlements(b, w + 0.5, h + 0.35, d / 2 + 0.12, WALL_DARK);
  b.put('tiles', new THREE.ConeGeometry((w + 0.2) / Math.SQRT2, roof, 4), 0xe9ded2, [0, h + 0.35 + roof / 2, 0], [0, Math.PI / 4, 0]);
  b.put('gloss', new THREE.SphereGeometry(0.16, 10, 8), 0xc39a45, [0, h + roof + 0.45, 0]);
  b.rod('iron', [0, h + roof + 0.4, 0], [0, h + roof + 1.9, 0], 0.03, 0x2c2c30, 5);
  // (bannières au-dessus de la porte : rouge et blanc, vert et or)
  for (const [x, c] of [[-2.35, 0xb23a36], [2.35, 0x2f6b4f]]) {
    b.box('cloth', [0.75, 2.6, 0.03], c, [x, 3.6, d / 2 + 0.1]);
    b.box('cloth', [0.26, 2.6, 0.035], 0xf1ebdd, [x, 3.6, d / 2 + 0.1]);
  }
  for (const s of [-1, 1]) {
    const len = half - w / 2;
    b.box('stone', [len, RAMPART.h, RAMPART.thick], WALL_DARK, [s * (w / 2 + len / 2), RAMPART.h / 2, -0.4]);
    b.local([s * (w / 2 + len / 2), 0, 0], 0, () => battlements(b, len, RAMPART.h, 0.05, WALL_DARK));
  }
  keep(b);
}

/** Le donjon rond et son corps de logis, sur la butte, plus loin. */
function keep(b) {
  b.local([9, 0, -26], 0, () => {
    b.put('stone', new THREE.CylinderGeometry(4.2, 4.6, 24, 18), WALL, [0, 10, 0]);
    b.put('stone', new THREE.CylinderGeometry(4.7, 4.3, 1.1, 18), WALL_DARK, [0, 22.2, 0]);
    b.put('tiles', new THREE.ConeGeometry(5, 7.5, 18), 0xe9ded2, [0, 26.4, 0]);
    b.box('plaster', [15, 13, 9], 0xd9cdb8, [-11, 5, 1]);
    for (const s of [-1, 1]) b.put('tiles', new THREE.BoxGeometry(16, 0.25, 6.6), 0xe9ded2, [-11, 13.3, 1 + s * 2.5], [s * 0.72, 0, 0]);
    for (let i = 0; i < 5; i++) b.local([-16.5 + i * 2.7, 8.4, 5.5], 0, () => windowAt(b, 0, 0, { w: 0.8, h: 1.4 }));
  });
}

export const GATE_HALF = { w: TOWER.w / 2 + 0.2, d: TOWER.d / 2 + 0.2 };
