// 🏘️ Les enseignes en fer forgé de la rue : une potence à volutes, un médaillon peint et son emblème doré (pain, fromage,
// fleur, tasse, clé, livre, fer à cheval). Repère local : la façade sur z = 0 ; le médaillon se lit en marchant dans la rue.

import * as THREE from 'three';

const IRON = 0x26272a;
const GOLD = 0xd9ae4f;
const REACH = 0.95; // (m) : la potence, depuis le mur
const DISC = 0.36; // (m) : rayon du médaillon
const THICK = 0.05;

const shape = (points) => new THREE.Shape(points.map((p) => new THREE.Vector2(...p)));

/** Croissant : deux arcs. */
function crescent() {
  const s = new THREE.Shape();
  s.absarc(0, -0.03, 0.22, Math.PI * 1.08, Math.PI * -0.08, true);
  s.absarc(0, -0.13, 0.17, Math.PI * 0.1, Math.PI * 0.9, false);
  return [s];
}

function cheese() {
  const s = shape([[-0.22, -0.12], [0.22, -0.12], [0.22, 0.02], [-0.22, 0.12]]);
  for (const [x, y, r] of [[-0.08, -0.02, 0.035], [0.08, -0.05, 0.045], [-0.15, -0.07, 0.02]]) {
    const hole = new THREE.Path();
    hole.absarc(x, y, r, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return [s];
}

function flower() {
  return Array.from({ length: 7 }, (_, i) => {
    const s = new THREE.Shape();
    const a = (i / 6) * Math.PI * 2;
    const r = i === 6 ? 0 : 0.13;
    s.absarc(Math.cos(a) * r, Math.sin(a) * r, i === 6 ? 0.07 : 0.075, 0, Math.PI * 2, false);
    return s;
  });
}

function cup() {
  const handle = new THREE.Shape();
  handle.absarc(0.15, 0, 0.09, -Math.PI / 2, Math.PI / 2, false);
  handle.absarc(0.15, 0, 0.05, Math.PI / 2, -Math.PI / 2, true);
  return [shape([[-0.17, 0.12], [0.15, 0.12], [0.1, -0.14], [-0.12, -0.14]]), handle, shape([[-0.22, -0.17], [0.2, -0.17], [0.2, -0.2], [-0.22, -0.2]])];
}

function key() {
  const ring = new THREE.Shape();
  ring.absarc(-0.13, 0, 0.1, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(-0.13, 0, 0.055, 0, Math.PI * 2, true);
  ring.holes.push(hole);
  return [ring, shape([[-0.04, -0.022], [0.24, -0.022], [0.24, 0.022], [-0.04, 0.022]]), shape([[0.13, -0.1], [0.16, -0.1], [0.16, 0], [0.13, 0]]), shape([[0.2, -0.12], [0.23, -0.12], [0.23, 0], [0.2, 0]])];
}

function book() {
  return [shape([[-0.23, 0.12], [-0.02, 0.07], [-0.02, -0.15], [-0.23, -0.1]]), shape([[0.23, 0.12], [0.23, -0.1], [0.02, -0.15], [0.02, 0.07]])];
}

function horseshoe() {
  const s = new THREE.Shape();
  s.absarc(0, 0.02, 0.21, Math.PI * 1.32, Math.PI * -0.32, true);
  s.absarc(0, 0.02, 0.13, Math.PI * -0.36, Math.PI * 1.36, false);
  return [s];
}

const EMBLEMS = { bread: crescent, cheese, flower, cup, key, book, horseshoe };

/** Pose l'enseigne : { emblem, color, x, y }. */
export function ironSign(b, { emblem, color = 0x35503f, x, y }) {
  b.rod('iron', [x, y + 0.35, 0], [x, y + 0.35, REACH], 0.02, IRON);
  b.rod('iron', [x, y - 0.1, 0.02], [x, y + 0.34, REACH * 0.62], 0.014, IRON, 5);
  // (deux volutes)
  b.put('iron', new THREE.TorusGeometry(0.13, 0.012, 4, 12, Math.PI * 1.6), IRON, [x, y + 0.5, 0.2], [0, Math.PI / 2, 0.4]);
  b.put('iron', new THREE.TorusGeometry(0.09, 0.012, 4, 12, Math.PI * 1.6), IRON, [x, y + 0.45, REACH - 0.12], [0, Math.PI / 2, 2.2]);
  const z = REACH - DISC - 0.06;
  const cy = y - 0.12;
  b.rod('iron', [x, y + 0.35, z], [x, cy + DISC, z], 0.008, IRON, 4);
  b.put('paint', new THREE.CylinderGeometry(DISC, DISC, THICK, 24), color, [x, cy, z], [0, 0, Math.PI / 2]);
  b.put('gloss', new THREE.TorusGeometry(DISC, 0.022, 6, 24), GOLD, [x, cy, z], [0, Math.PI / 2, 0]);
  for (const s of EMBLEMS[emblem]?.() ?? []) {
    b.put('gloss', new THREE.ExtrudeGeometry(s, { depth: THICK + 0.03, bevelEnabled: false, curveSegments: 6 }), GOLD, [x - (THICK + 0.03) / 2, cy, z], [0, Math.PI / 2, 0]);
  }
}
