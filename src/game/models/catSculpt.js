// Vraie forme de la tête du chat, sculptée dans les sommets à la construction d'une race (catReal.deformCat), et paupières
// en amande posées autour du globe. Le modèle d'origine a un crâne en boîte, un museau en poire sans relief et des yeux
// ronds de poupée : tout le reste (narines, sillon, lèvres) n'était que peint.
//
// Unité : le demi-écart des yeux. Origine : le milieu des deux yeux ; x vers la gauche du chat, y en haut, z devant.

import * as THREE from 'three';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const blob = (dx, dy, dz, r) => Math.exp(-(dx * dx + dy * dy + dz * dz) / (r * r));

/** Hauteur du nez sous les yeux visée (le modèle l'a plus bas : une tête de renard). */
const NOSE_DROP = 0.92;
/** Crâne : resserrement au-dessus des yeux, à la base des oreilles (part de la largeur). */
const SKULL_TAPER = 0.2;
const SKULL_TOP = 2;

/** Déplacement (dans out) d'un point p de la tête ; nose : bout du nez, w : poids du museau, k : force. */
function headShift(p, nose, w, k, out) {
  const { x, y, z } = p;
  const s = Math.sign(x);
  const ax = Math.abs(x);
  // Repère du museau : même échelle, origine au bout du nez.
  const my = y - nose.y;
  const mz = z - nose.z;
  const front = smooth(-1.6, -0.6, mz) * w;
  out.set(0, 0, 0);
  // Nez remonté vers les yeux, sans toucher aux yeux ni au dessous de la mâchoire.
  const lift = Math.max(0, -nose.y - NOSE_DROP);
  out.y += front * lift * smooth(-0.1, nose.y * 0.9, y) * (1 - 0.6 * smooth(0.5, 1.1, -my));
  // Stop : creux entre les yeux ; arête du nez étroite, joues en retrait de part et d'autre.
  const between = smooth(-0.95, -0.55, y) * (1 - smooth(0.25, 0.75, y));
  out.z -= front * 0.13 * between * (1 - smooth(0.5, 1, ax));
  out.z -= front * 0.2 * smooth(0.2, 0.52, ax) * (1 - smooth(0.62, 1.05, ax)) * smooth(0.08, 0.4, my) * (1 - smooth(0.75, 1.15, my));
  // Coussinets des moustaches, joue pincée derrière eux, menton, dessous de la mâchoire moins lourd.
  const pad = blob(ax - 0.4, my + 0.34, mz + 0.22, 0.36);
  const pinch = blob(ax - 1.12, my + 0.2, mz + 0.85, 0.42);
  const chin = blob(ax * 0.8, my + 0.84, mz + 0.42, 0.3);
  const lip = blob(ax * 0.6, my + 0.56, mz + 0.24, 0.16);
  out.x += s * w * (0.13 * pad - 0.17 * pinch);
  out.z += w * (0.15 * pad - 0.05 * pinch + 0.12 * chin - 0.09 * lip);
  out.y += w * (-0.03 * pad - 0.05 * chin + 0.2 * blob(ax * 0.6, my + 1.35, mz + 1.35, 0.6));
  // Pommettes et arcade au-dessus de l'œil : la face a des plans.
  const cheek = blob(ax - 1.75, y + 0.75, z + 0.1, 0.6);
  out.x += s * 0.1 * cheek;
  out.z += 0.1 * cheek + 0.07 * blob(ax - 0.95, y - 0.72, z - 0.75, 0.35);
  // Crâne : plus étroit vers les oreilles, bombé au milieu, front qui fuit en arrondi.
  const up = smooth(0.35, SKULL_TOP, Math.min(y, SKULL_TOP));
  out.x -= s * SKULL_TAPER * up * Math.min(ax, 2.1);
  out.y += 0.17 * up * (1 - smooth(0.3, 1.5, ax)) * smooth(-2.6, -1.2, z);
  out.z -= 0.12 * smooth(0.5, 1.4, y) * (1 - smooth(1.4, 2.2, y)) * smooth(-0.3, 0.4, z);
  return out.multiplyScalar(k);
}

/**
 * Sculpte la tête d'une race. get/set : lecture et écriture d'un point (sommets, os, yeux) ; wHead, wNose : son
 * appartenance à la tête et au museau ; isEye : point de l'œil (il ne bouge pas) ; eyes : centres des yeux ; tip : bout du
 * nez déformé ; clear(j) : 1 contre un globe, 0 plus loin ; k : force.
 */
export function sculptCatHead({ get, set, wHead, wNose, isEye, eyes, tip, clear, total, k }) {
  const mid = eyes[0].clone().add(eyes[1]).multiplyScalar(0.5);
  const u = Math.abs(eyes[0].x - eyes[1].x) / 2;
  const nose = tip.clone().sub(mid).divideScalar(u);
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const shift = new THREE.Vector3();
  for (let j = 0; j < total; j++) {
    const w = wHead(j);
    if (!(w > 0) || isEye(j)) continue;
    get(j, p);
    q.copy(p).sub(mid).divideScalar(u);
    headShift(q, nose, wNose(j), k, shift);
    set(j, p.addScaledVector(shift, u * w * (1 - clear(j))));
  }
}

/** Amande de l'œil, en rayons du globe : coins interne et externe, hauteur des paupières (0 : œil rond, 1 : très étiré). */
export function almondOf(B) {
  if (B.flat) return 0.15;
  const round = smooth(1.12, 1.28, B.headW ?? 1);
  return Math.max(0.3, 0.75 - 0.4 * round + 0.35 * smooth(1.1, 1.4, B.snout ?? 1));
}

const RIM_STEPS = 28;
/** Rangs de la paupière : [écart au bord de l'amande (rad), rayon (globes), liseré sombre, écart du repère de robe]. */
const RIM_ROWS = [[0, 1.0, 1, 1.35], [0.012, 1.05, 1, 1.35], [0.06, 1.09, 0.4, 1.38], [0.16, 1.1, 0, 1.45], [0.3, 1.07, 0, 1.55], [0.55, 0.98, 0, 1.6]];

/** Point k (0 à RIM_STEPS) du bord de l'amande, dans le plan du regard (x vers l'extérieur, y en haut, rayons du globe). */
function almondPoint(k, sharp, out) {
  const a = (k / RIM_STEPS) * Math.PI * 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const inner = [-0.62 - 0.14 * sharp, -0.04 - 0.14 * sharp];
  const outer = [0.5 + 0.03 * sharp, 0.03 + 0.09 * sharp];
  const t = (c + 1) / 2;
  const high = s > 0 ? 0.51 - 0.04 * sharp : 0.47 - 0.07 * sharp;
  // (pincée aux coins : la puissance > 1 rend le coin aigu)
  const arc = Math.sign(s) * Math.abs(s) ** (1 + 0.35 * sharp);
  const skew = s > 0 ? -0.07 * sharp * Math.abs(s) : 0.08 * sharp * Math.abs(s);
  return out.set(inner[0] + (outer[0] - inner[0]) * t + skew, inner[1] + (outer[1] - inner[1]) * t + high * arc);
}

/**
 * Paupières immobiles : pour l'œil side (1 gauche, -1 droit), un anneau de peau du bord de l'amande jusque sous la face.
 * yaw : regard vers l'extérieur (rad). push(point, repos, normale, liseré) reçoit chaque sommet dans l'espace du globe
 * (directions × rayons) ; renvoie les triangles, à décaler de l'index du premier sommet.
 */
export function almondRim({ side, yaw, sharp, push }) {
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * yaw);
  const edge = new THREE.Vector2();
  const dir = new THREE.Vector3();
  for (const [off, radius, rim, coat] of RIM_ROWS) {
    for (let k = 0; k <= RIM_STEPS; k++) {
      almondPoint(k % RIM_STEPS, sharp, edge);
      const len = edge.length();
      const ang = Math.asin(Math.min(0.98, len)) + off;
      dir.set((side * edge.x * Math.sin(ang)) / len, (edge.y * Math.sin(ang)) / len, Math.cos(ang)).applyQuaternion(turn);
      push(dir, radius, coat, rim);
    }
  }
  const idx = [];
  const row = RIM_STEPS + 1;
  for (let v = 0; v < RIM_ROWS.length - 1; v++) {
    for (let k = 0; k < RIM_STEPS; k++) {
      const a = v * row + k;
      const quad = side > 0 ? [a, a + row, a + 1, a + 1, a + row, a + row + 1] : [a, a + 1, a + row, a + 1, a + row + 1, a + row];
      idx.push(...quad);
    }
  }
  return idx;
}
