// 🎄 L'hiver, le grand sapin de la place, à droite de l'animalerie : un vrai sapin (leafyTree.js) dans un bac de bois, une
// guirlande de lumières qui monte en tournant, des boules au bout des branches, des paquets au pied.

import * as THREE from 'three';

import { FIR_AT } from './townPlaces.js';

const POT = { r: 0.72, h: 0.56 };
const SIZE = 0.74; // (échelle du sapin de leafyTree.js, haut de 9,2 m)
const TREE = { base: 0.7, tall: 7.85, wide: 2.3, up: 0.9 }; // (ses étages : firGeometry ; up : placeInstances l'écrase un peu)
const DROOP = { low: 0.42, top: -0.75 };
const TIP = 0.9; // (part de la branche où l'on accroche)
const LIGHTS = { count: 72, turns: 7, from: 0.03, to: 0.94, r: 0.045 };
const BALLS = { count: 30, from: 0.04, to: 0.86, r: 0.1, hang: 0.13, colors: [0xc23a3a, 0xd9ae4f, 0xf1ece2, 0xc23a3a, 0x3f6f9c] };
const GOLDEN = 2.39996; // (rad) : jamais deux boules l'une au-dessus de l'autre
const GIFTS = [[0.95, 0.75, 0xb23a3a], [-0.9, 0.85, 0x3f6f9c], [0.1, 1.12, 0xf1e6cf], [-1.05, -0.35, 0x4c7a5c]];

/** Où il pousse (voir kitForest). */
export const FIR_SPOT = { x: FIR_AT.x, y: POT.h, z: FIR_AT.z, s: SIZE, r: 0 };
/** L'étoile, et sa lueur le soir. */
export const FIR_STAR = { x: FIR_AT.x, y: POT.h + (TREE.base + TREE.tall + 0.35) * TREE.up * SIZE, z: FIR_AT.z };

/** Le bout d'une branche : t de 0 (en bas) à 1 (la cime), a autour du tronc. */
export function branchTip(t, a, part = TIP) {
  const reach = Math.max(0.5, TREE.wide * Math.pow(1 - t, 0.85)) * part;
  const droop = THREE.MathUtils.lerp(DROOP.low, DROOP.top, Math.pow(t, 1.6));
  const out = reach / Math.hypot(1, droop);
  const y = TREE.base + TREE.tall * Math.pow(t, 0.8) - droop * out;
  return [Math.cos(a) * out * SIZE, POT.h + y * TREE.up * SIZE, Math.sin(a) * out * SIZE];
}

/** Au même endroit pour chaque i : de from à to, en tournant de step. */
const along = ({ from, to, count }, i) => from + ((to - from) * i) / (count - 1);

function lights(b) {
  for (let i = 0; i < LIGHTS.count; i++) {
    const at = branchTip(along(LIGHTS, i), (i / LIGHTS.count) * LIGHTS.turns * Math.PI * 2, 1);
    b.put('glass', new THREE.SphereGeometry(LIGHTS.r, 6, 5), 0, at);
  }
}

function balls(b) {
  for (let i = 0; i < BALLS.count; i++) {
    const [x, y, z] = branchTip(along(BALLS, i), i * GOLDEN);
    b.put('gloss', new THREE.SphereGeometry(BALLS.r, 10, 8), BALLS.colors[i % BALLS.colors.length], [x, y - BALLS.hang, z]);
  }
}

function gifts(b) {
  GIFTS.forEach(([x, z, color], i) => {
    const s = 0.32 + (i % 3) * 0.08;
    b.box('paint', [s, s * 0.8, s], color, [x, s * 0.4, z], [0, i, 0]);
    b.box('paint', [s + 0.01, s * 0.82, 0.05], 0xe7c766, [x, s * 0.4, z], [0, i, 0]);
  });
}

/** Ses décorations et son bac, dans le lot de la rue ; star : l'étoile (townSeason.js). */
export function dressFir(b, world, star) {
  b.local([FIR_AT.x, 0, FIR_AT.z], 0, () => {
    b.put('planks', new THREE.CylinderGeometry(POT.r, POT.r * 0.84, POT.h, 12), 0x7a5a3e, [0, POT.h / 2, 0]);
    b.put('iron', new THREE.TorusGeometry(POT.r * 0.97, 0.025, 5, 20), 0x4a4a48, [0, POT.h * 0.78, 0], [Math.PI / 2, 0, 0]);
    lights(b);
    balls(b);
    gifts(b);
    star(b, 0, FIR_STAR.y, 0, 0.36);
  });
  world.colliders.push({ x: FIR_AT.x, z: FIR_AT.z, hw: 1.15, hd: 1.15, equip: true });
}
