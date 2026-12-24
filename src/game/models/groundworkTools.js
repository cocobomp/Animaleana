// Ce que tu tiens au travail à pied : le stick (une tige légère, sa poignée en caoutchouc et sa petite boucle au bout) et la
// longue longe enroulée, pour la boutique (sur le cercle : src/game/groundwork/lungeLine.js).
import * as THREE from 'three';

import { COLORS } from '../../sim/gear.js';
import { ropeTube } from './rope.js';
import { MeshBatch } from './shapes.js';
import { ropeMat, steelMat } from './tackModels.js';

export const STICK = { length: 1.22, hold: 0.1 }; // (m) sa longueur ; ta main, au-dessus du bout de la poignée
const GRIP = 0.23;
const RIBS = 9;
const RUBBER = 0x1c1c1f;
const WHITE = 0xf3efe6;

/** Le profil de la poignée : un pommeau rond, des petites côtes sous les doigts, puis elle s'affine. */
function gripProfile() {
  const pts = [[0, 0], [0.013, 0.001], [0.0175, 0.008], [0.0175, 0.018], [0.0145, 0.026]];
  for (let i = 0; i < RIBS; i++) {
    const y = 0.032 + (i * (GRIP - 0.06)) / RIBS;
    pts.push([0.0148, y], [0.0135, y + 0.012]);
  }
  pts.push([0.0125, GRIP - 0.018], [0.0085, GRIP], [0, GRIP + 0.001]);
  return pts.map(([x, y]) => new THREE.Vector2(x, y));
}

/** Le stick, debout : ta main est à l'origine, la tige monte le long de Y. À libérer avec disposeModel. */
export function workStickModel(color = 'orange') {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const rod = new THREE.MeshStandardMaterial({ color: COLORS[color] ?? COLORS.orange, roughness: 0.32 });
  const rubber = new THREE.MeshStandardMaterial({ color: RUBBER, roughness: 0.85 });
  const tape = new THREE.MeshStandardMaterial({ color: color === 'black' ? COLORS.grey : WHITE, roughness: 0.6 });
  const top = STICK.length - STICK.hold;
  const at = (y) => [0, y - STICK.hold, 0];
  const len = STICK.length - GRIP;
  b.add(new THREE.CylinderGeometry(0.0048, 0.0078, len, 10), rod, at(GRIP + len / 2));
  b.add(new THREE.LatheGeometry(gripProfile(), 16), rubber, at(0));
  for (const y of [GRIP + 0.03, STICK.length * 0.62]) b.add(new THREE.CylinderGeometry(0.0082, 0.0084, 0.02, 10), tape, at(y));
  b.add(new THREE.CylinderGeometry(0.0066, 0.0066, 0.035, 10), rubber, [0, top - 0.012, 0]);
  b.add(new THREE.TorusGeometry(0.008, 0.0022, 6, 12), rubber, [0, top + 0.012, 0]);
  b.build(g);
  return g;
}

const LOOPS = { turns: 9, points: 260, r: 0.21, rope: 0.0095 }; // (r : 21 cm, la largeur d'une main à l'autre)

/** La longue longe rangée : des boucles les unes sur les autres, tenues par un dernier tour, et son mousqueton. */
export function lungeCoilModel(color = 'navy') {
  const g = new THREE.Group();
  const coil = Array.from({ length: LOOPS.points + 1 }, (_, i) => {
    const f = i / LOOPS.points;
    const a = f * LOOPS.turns * Math.PI * 2;
    const r = LOOPS.r * (1 + 0.09 * Math.sin(a * 0.83 + 1));
    return new THREE.Vector3(Math.cos(a) * r, 0.012 + 0.035 * f + 0.009 * Math.sin(a * 2.3), Math.sin(a) * r * 0.8);
  });
  const tie = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 39) * Math.PI * 2 * 2.4;
    return new THREE.Vector3(-LOOPS.r + Math.cos(a) * 0.044, 0.034 + Math.sin(a) * 0.042, -0.03 + (i / 39) * 0.055);
  });
  const tail = new THREE.CatmullRomCurve3([[-0.17, 0.034, 0.03], [-0.1, 0.02, 0.09], [0.0, 0.012, 0.08], [0.07, 0.012, 0.01]].map((p) => new THREE.Vector3(...p))).getPoints(24);
  for (const pts of [coil, tie, tail]) g.add(new THREE.Mesh(ropeTube(pts, { r: LOOPS.rope, radial: 7 }), ropeMat(color)));
  g.add(...snapHook([0.075, 0.014, 0.002]));
  for (const m of g.children) m.castShadow = true;
  return g;
}

/** Un mousqueton : l'œil, le tourillon et le crochet. */
function snapHook([x, y, z]) {
  const parts = [
    [new THREE.TorusGeometry(0.011, 0.003, 7, 16), 0],
    [new THREE.CylinderGeometry(0.0055, 0.0055, 0.016, 10).rotateZ(Math.PI / 2), 0.018],
    [new THREE.TorusGeometry(0.013, 0.0033, 7, 18, Math.PI * 1.75), 0.038],
  ];
  return parts.map(([geometry, dx]) => {
    const m = new THREE.Mesh(geometry.rotateX(Math.PI / 2), steelMat());
    m.position.set(x + dx, y, z - dx * 0.35);
    m.rotation.y = 0.35;
    return m;
  });
}
