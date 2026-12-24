// 🎄 Un sapin de Noël : un vrai épicéa (conifers.js) dans un bac de bois, une guirlande de lumières qui monte en tournant,
// des boules au bout des branches, une étoile à la cime, des paquets au pied. Le grand de la place : src/game/town/townFir.js ;
// celui de la ferme : src/game/farmChristmas.js. s : l'échelle de l'épicéa (haut de 9,1 m à l'échelle 1).

import * as THREE from 'three';

import { star } from './christmasLights.js';
import { spruceGeometry } from './conifers.js';
import { plantOne } from './treeMeshes.js';

const POT = { r: 0.72, h: 0.56 };
/** Sa forme : la première de kitForest quand il n'en tire qu'une. */
const KIND = { species: 'spruce', shape: 0, season: 'winter' };
const LIGHTS = { count: 72, turns: 7, from: 0, to: 0.97, r: 0.045, depths: [1, 0.84, 0.68] };
const BALLS = { count: 30, from: 0.02, to: 0.86, r: 0.1, hang: 0.1, colors: [0xc23a3a, 0xd9ae4f, 0xf1ece2, 0xc23a3a, 0x3f6f9c] };
const GOLDEN = 2.39996; // (rad) : jamais deux boules l'une au-dessus de l'autre
const HEIGHT_FIRST = 7; // (rad pour toute la hauteur) : la branche voulue est d'abord à la bonne hauteur
const STAR = { r: 0.36, up: 0.18 };
const GIFTS = [[0.95, 0.75, 0xb23a3a], [-0.9, 0.85, 0x3f6f9c], [0.1, 1.12, 0xf1e6cf], [-1.05, -0.35, 0x4c7a5c]];

/** Où pousse l'épicéa d'un sapin au pied de (x, y, z) : voir kitForest. */
export const firSpot = ({ x, y = 0, z, s }) => ({ x, y: y + POT.h, z, s, r: 0 });

/** Du repère de l'épicéa à celui du pied du bac. */
const planted = (s) => plantOne(firSpot({ x: 0, z: 0, s }), KIND).matrix;

/** L'étoile, au bout de la cime (depuis le pied du bac). */
export function starSpot(s) {
  const at = spruceGeometry(KIND.shape, 'near').userData.top.clone().applyMatrix4(planted(s));
  return at.setY(at.y + STAR.up);
}

/** Ses branches : { at (leur bout), t (0 en bas, 1 à la cime), turn (autour du tronc, rad) }. */
export function firBranches(s) {
  const { tips, top } = spruceGeometry(KIND.shape, 'near').userData;
  const matrix = planted(s);
  const foot = Math.min(...tips.map((p) => p.y));
  return tips.map((p) => ({ at: p.clone().applyMatrix4(matrix), t: (p.y - foot) / (top.y - foot), turn: Math.atan2(p.z, p.x) }));
}

/** Prend, parmi les branches libres, la plus proche de cette hauteur et de cet angle. */
function takeBranch(free, t, turn) {
  const miss = (b) => Math.abs(b.t - t) * HEIGHT_FIRST + Math.abs(Math.atan2(Math.sin(b.turn - turn), Math.cos(b.turn - turn)));
  let best = 0;
  free.forEach((b, i) => { if (miss(b) < miss(free[best])) best = i; });
  return free.splice(best, 1)[0].at;
}

/** Au même endroit pour chaque i : de from à to. */
const along = ({ from, to, count }, i) => from + ((to - from) * i) / (count - 1);

/** Une boule pend au bout de sa branche. */
function balls(b, free) {
  for (let i = 0; i < BALLS.count; i++) {
    const { x, y, z } = takeBranch(free, along(BALLS, i), i * GOLDEN);
    b.put('gloss', new THREE.SphereGeometry(BALLS.r, 10, 8), BALLS.colors[i % BALLS.colors.length], [x, y - BALLS.hang, z]);
  }
}

/** La guirlande monte en tournant, plus ou moins enfoncée dans les branches. */
function lights(b, free) {
  for (let i = 0; i < LIGHTS.count && free.length; i++) {
    const { x, y, z } = takeBranch(free, along(LIGHTS, i), (i / LIGHTS.count) * LIGHTS.turns * Math.PI * 2);
    const k = LIGHTS.depths[i % LIGHTS.depths.length];
    b.put('glass', new THREE.SphereGeometry(LIGHTS.r, 6, 5), 0, [x * k, y + LIGHTS.r, z * k]);
  }
}

function gifts(b) {
  GIFTS.forEach(([x, z, color], i) => {
    const s = 0.32 + (i % 3) * 0.08;
    b.box('paint', [s, s * 0.8, s], color, [x, s * 0.4, z], [0, i, 0]);
    b.box('paint', [s + 0.01, s * 0.82, 0.05], 0xe7c766, [x, s * 0.4, z], [0, i, 0]);
  });
}

/** Ses décorations et son bac, dans le lot b ; at : { x, y, z, s }. */
export function dressFir(b, { x, y = 0, z, s }) {
  b.local([x, y, z], 0, () => {
    b.put('planks', new THREE.CylinderGeometry(POT.r, POT.r * 0.84, POT.h, 12), 0x7a5a3e, [0, POT.h / 2, 0]);
    b.put('iron', new THREE.TorusGeometry(POT.r * 0.97, 0.025, 5, 20), 0x4a4a48, [0, POT.h * 0.78, 0], [Math.PI / 2, 0, 0]);
    const free = firBranches(s);
    balls(b, free);
    lights(b, free);
    gifts(b);
    const top = starSpot(s);
    star(b, top.x, top.y, top.z, STAR.r);
  });
}
