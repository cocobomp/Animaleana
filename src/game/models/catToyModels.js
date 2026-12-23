// 🐭 Les jouets des chats : souris, balle à grelot, plumeau, tunnel et arbre à chat (petToyModels.js les réunit).

import * as THREE from 'three';

import { ball, cord, shade, turned } from './petToyShapes.js';

const CREAM = 0xf3e9d6;
const DARK = 0x2b2622;
const PINK = 0xe6a4a8;
const WOOD = 0xc79a63;
const SISAL = 0xc9a873;

/** Souris de tissu : rebondie derrière, le museau pointu, une longue queue. */
function mouse(set, color, lite) {
  set.add(ball(0.0225, lite), color, [0, 0.0195, -0.008], [0, 0, 0], [0.92, 0.86, 1.25]);
  set.add(ball(0.0165, lite), color, [0, 0.0165, 0.018], [0.12, 0, 0], [0.86, 0.84, 1.3]);
  set.add(ball(0.0035, lite), PINK, [0, 0.0165, 0.0395]);
  for (const s of [-1, 1]) {
    set.add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.0022, lite ? 8 : 18), shade(color, 0.86), [s * 0.0125, 0.0345, 0.0115], [Math.PI / 2 - 0.45, 0, s * -0.35]);
    set.add(new THREE.CylinderGeometry(0.0066, 0.0066, 0.0026, lite ? 8 : 16), PINK, [s * 0.0125, 0.0344, 0.0122], [Math.PI / 2 - 0.45, 0, s * -0.35]);
    set.add(ball(0.0024, lite), DARK, [s * 0.0088, 0.0222, 0.031]);
    if (!lite) for (const k of [-1, 0, 1]) set.add(new THREE.CylinderGeometry(0.0004, 0.0004, 0.026, 4), 0x6a615a, [s * 0.017, 0.0165 + k * 0.002, 0.0345], [0.15 * k, s * -0.35, Math.PI / 2 + k * 0.18]);
  }
  set.add(cord([[0, 0.015, -0.034], [0.006, 0.01, -0.05], [0.018, 0.006, -0.064], [0.014, 0.005, -0.082], [0.0, 0.006, -0.094]], 0.0022, { lite }), PINK);
}

/** Balle à grelot : une cage ronde ajourée, le grelot doré dedans. */
function bellBall(set, color, lite) {
  const r = 0.0225;
  const seg = lite ? 14 : 32;
  for (let i = 0; i < 4; i++) set.add(new THREE.TorusGeometry(r, 0.0022, lite ? 4 : 7, seg), i % 2 ? shade(color, 1.4) : color, [0, r, 0], [0, (i * Math.PI) / 4, 0]);
  for (const [dy, k] of [[0, 1], [0.0125, 0.83], [-0.0125, 0.83]]) set.add(new THREE.TorusGeometry(r * k, 0.0022, lite ? 4 : 7, seg), color, [0, r + dy, 0], [Math.PI / 2, 0, 0]);
  set.add(ball(0.0095, lite), 0xd9ad45, [0.002, r - 0.0095, 0.001]);
  set.add(new THREE.TorusGeometry(0.0096, 0.0009, 4, lite ? 10 : 20), 0xa67b22, [0.002, r - 0.0095, 0.001], [Math.PI / 2, 0, 0]);
}

/** Une plume : sa tige et ses barbes, un ovale effilé. */
function feather(set, color, { at, rot, len, lite }) {
  const g = new THREE.SphereGeometry(len / 2, lite ? 6 : 12, lite ? 5 : 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / len + 0.5; // (0 : la base, 1 : la pointe)
    const w = 0.34 * Math.sin(Math.min(1, k * 1.15 + 0.08) * Math.PI) ** 0.7;
    p.setXYZ(i, p.getX(i) * w, p.getY(i), p.getZ(i) * 0.05 + Math.sin(k * 2.2) * len * 0.12);
  }
  g.computeVertexNormals();
  set.add(g, color, at, rot);
}

/** Plumeau : une baguette, son fil, un bouquet de plumes. Le bout des plumes est du côté +x. */
function featherWand(set, color, lite) {
  const y = 0.008;
  set.add(new THREE.CylinderGeometry(0.0038, 0.0045, 0.36, lite ? 6 : 12), WOOD, [-0.07, y, 0], [0, 0, Math.PI / 2]);
  set.add(new THREE.CylinderGeometry(0.0072, 0.0072, 0.085, lite ? 7 : 14), color, [-0.21, y, 0], [0, 0, Math.PI / 2]);
  for (const x of [-0.252, -0.168]) set.add(new THREE.TorusGeometry(0.0072, 0.0018, 5, lite ? 8 : 16), shade(color, 0.75), [x, y, 0], [0, Math.PI / 2, 0]);
  set.add(cord([[0.108, y, 0], [0.14, 0.004, 0.03], [0.175, 0.003, 0.045], [0.2, 0.006, 0.03]], 0.0011, { lite }), CREAM);
  set.add(ball(0.0072, lite), shade(color, 1.3), [0.204, 0.0085, 0.026]);
  const tones = [color, CREAM, shade(color, 1.45), shade(color, 0.8), CREAM];
  tones.forEach((c, i) => feather(set, c, { at: [0.232 + (i % 2) * 0.004, 0.011 + (i % 3) * 0.004, 0.012 + (i - 2) * 0.0145], rot: [0.12 * (i - 2), 0, -Math.PI / 2 - (i - 2) * 0.26], len: 0.068 + (i % 2) * 0.012, lite }));
}

/** Longueur et rayon du tunnel, le long de x. */
export const TUNNEL = { len: 1.16, r: 0.17 };

/** Tunnel de tissu : des cerceaux, la toile qui se creuse entre eux, deux tons, un pompon à l'entrée. */
function tunnel(set, color, lite) {
  const { len, r } = TUNNEL;
  const hoops = 6;
  const step = len / hoops;
  const seg = lite ? 16 : 36;
  const lie = [0, 0, -Math.PI / 2];
  for (let k = 0; k < hoops; k++) {
    const y0 = -len / 2 + k * step;
    const out = [];
    for (let i = 0; i <= 6; i++) out.push([r - Math.sin((i / 6) * Math.PI) * 0.012, y0 + (step * i) / 6]);
    const c = k % 2 ? CREAM : color;
    set.add(turned(out, seg), c, [0, r + 0.004, 0], lie);
    set.add(turned(out.map(([a, y]) => [a - 0.004, y]).reverse(), seg), shade(c, 0.5), [0, r + 0.004, 0], lie);
  }
  for (let k = 0; k <= hoops; k++) set.add(new THREE.TorusGeometry(r, k % hoops ? 0.005 : 0.009, lite ? 5 : 8, seg), shade(color, 0.7), [-len / 2 + k * step, r + 0.004, 0], [0, Math.PI / 2, 0]);
  set.add(new THREE.CylinderGeometry(0.0012, 0.0012, 0.09, 4), CREAM, [len / 2 + 0.004, r * 2 - 0.045, 0]);
  set.add(ball(0.02, lite), shade(color, 1.3), [len / 2 + 0.004, r * 2 - 0.105, 0]);
}

/** Où le chat se pose sur son arbre (repère de l'arbre) : le plateau du milieu, puis le nid d'en haut. */
export const TREE_SPOTS = { floor: [0.36, 0, 0.36], mid: [0.17, 0.79, 0.09], top: [-0.17, 1.34, -0.1] };

/** Un poteau de sisal : la corde enroulée. */
function post(set, [x, y0, z], h, lite) {
  const turns = Math.round(h / (lite ? 0.032 : 0.016));
  const points = [];
  for (let i = 0; i <= turns * 2; i++) points.push([i % 2 ? 0.049 : 0.0445, (h * i) / (turns * 2)]);
  set.add(turned(points, lite ? 14 : 22), SISAL, [x, y0, z]);
}

/** Arbre à chat : un socle, une niche ronde, un plateau, un nid tout en haut, une balle qui pend. */
function catTree(set, color, lite) {
  const seg = lite ? 28 : 40;
  const edge = shade(color, 0.82);
  set.add(new THREE.CylinderGeometry(0.41, 0.42, 0.045, seg), color, [0, 0.0225, 0], [0, 0, 0], [1, 1, 0.84]);
  post(set, [-0.17, 0.045, -0.1], 1.25, lite);
  post(set, [0.22, 0.045, 0.12], 0.7, lite);
  // La niche : une demi-tonne de bois clair, l'entrée ronde devant.
  set.add(new THREE.CylinderGeometry(0.17, 0.18, 0.3, seg), WOOD, [-0.13, 0.195, 0.05]);
  set.add(new THREE.CylinderGeometry(0.176, 0.176, 0.02, seg), color, [-0.13, 0.352, 0.05]);
  set.add(new THREE.CircleGeometry(0.093, lite ? 14 : 28), 0x2f2620, [-0.13, 0.19, 0.2275], [-0.035, 0, 0]);
  set.add(new THREE.TorusGeometry(0.095, 0.011, lite ? 5 : 9, lite ? 16 : 32), color, [-0.13, 0.19, 0.2255], [-0.035, 0, 0]);
  // Le plateau du milieu et son rebord.
  set.add(new THREE.CylinderGeometry(0.235, 0.235, 0.035, seg), color, [0.17, 0.7625, 0.09]);
  set.add(new THREE.TorusGeometry(0.228, 0.017, lite ? 5 : 9, seg), edge, [0.17, 0.782, 0.09], [Math.PI / 2, 0, 0]);
  // Le nid d'en haut : un bord rond, un coussin.
  set.add(turned([[0.02, 0], [0.17, 0.004], [0.215, 0.03], [0.232, 0.075], [0.222, 0.1], [0.2, 0.098], [0.186, 0.07], [0.15, 0.046], [0, 0.044]], seg), color, [-0.17, 1.294, -0.1]);
  set.add(new THREE.TorusGeometry(0.22, 0.019, lite ? 5 : 9, seg), edge, [-0.17, 1.394, -0.1], [Math.PI / 2, 0, 0]);
  // La balle au bout de son fil.
  set.add(new THREE.CylinderGeometry(0.0016, 0.0016, 0.2, 4), CREAM, [0.33, 0.645, 0.2]);
  set.add(ball(0.03, lite), 0xd0473f, [0.33, 0.53, 0.2]);
}

export const CAT_TOYS = { mouse, bellBall, featherWand, tunnel, catTree };
