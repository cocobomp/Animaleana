// Un onglon de chèvre vu par-dessous, sculpté : la paroi de corne, la ligne blanche, la sole claire, le talon souple ;
// puis la corne qui a trop poussé et se replie. Repère du pied (goatHoof.js) : x vers la pince, y hors de la sole, z en
// travers, l'onglon du côté +z ; L : la longueur de la sole (m).

import * as THREE from 'three';

import { polarMesh } from './polarMesh.js';

const AROUND = 72;
const RINGS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.73, 0.78, 0.81, 0.835, 0.86, 0.885, 0.92, 0.955, 0.98, 1];
const LINE = { from: 0.8, to: 0.85 };
/** Le flanc : [profondeur, où finit la pince, où finit le talon (part de L), largeur (part)]. */
const FLANK = [[0.03, 0.512, -0.51, 1.03], [0.12, 0.49, -0.515, 1.05], [0.25, 0.445, -0.525, 1.05], [0.38, 0.39, -0.54, 1.02], [0.52, 0.32, -0.56, 0.97], [0.66, 0.21, -0.6, 0.88], [0.76, 0.1, -0.6, 0.76]];
const SOLE = { rim: 0.62, hollow: 0.34 };
const HEEL = { at: -0.33, half: 0.2, high: 0.62 };
const SKIN = { line: new THREE.Color(0xe6dabd), sole: new THREE.Color(0xcbb795), flake: new THREE.Color(0xa58f70), heel: new THREE.Color(0x8d6f64) };

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, k) => a + (b - a) * k;
const ripple = (x, z) => 0.5 * Math.sin(x * 23 + Math.sin(z * 17) * 1.6) + 0.5 * Math.sin(z * 31 - x * 11 + Math.sin(x * 29));

/** Le contour (parts : x de -0.5 à 0.5, z de 0, la fente, à 1) : droit côté fente, bombé dehors, effilé à la pince. */
function outlineAt(angle) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const x = 0.5 * Math.sign(c) * Math.abs(c) ** 0.9;
  const middle = 0.5 - 0.2 * smooth(0, 0.5, x);
  const taper = 1 - 0.32 * smooth(0.05, 0.48, x) - 0.1 * smooth(-0.3, -0.5, x);
  const half = s > 0 ? (1 - middle) * taper : middle * (1 - 0.12 * smooth(0.2, 0.5, x));
  return { x, z: middle + Math.sign(s) * half * Math.abs(s) ** 0.62 };
}

/** L'onglon du côté +z. o : { L, wide (sa largeur, m), gap (demi-fente), wallH (hauteur de la paroi), horn (couleur) }. */
export function clawGeometry({ L, wide, gap, wallH, horn }) {
  const dark = horn.clone().multiplyScalar(0.72);
  const tint = new THREE.Color();
  const surface = (x, z, k) => {
    const [u, w] = [x / L, (z - gap) / wide];
    const wall = smooth(LINE.to, LINE.to + 0.03, k) * smooth(-0.36, -0.22, u);
    const line = smooth(LINE.from - 0.02, LINE.from + 0.01, k) * (1 - smooth(LINE.to, LINE.to + 0.03, k)) * smooth(-0.3, -0.15, u);
    const heel = Math.exp(-(((u - HEEL.at) / HEEL.half) ** 2)) * (1 - k ** 5);
    const grain = ripple(u, w);
    const sole = SOLE.rim - SOLE.hollow * (1 - Math.min(1, k / LINE.from) ** 2) + 0.05 * grain + HEEL.high * heel;
    const top = 1 - 0.35 * smooth(0.93, 1, k) ** 2;
    tint.copy(SKIN.sole).lerp(SKIN.flake, 0.7 * smooth(-0.2, 0.9, grain)).lerp(SKIN.line, line);
    tint.lerp(SKIN.heel, smooth(-0.12, -0.3, u) * (0.85 + 0.15 * grain)).lerp(horn, wall).lerp(dark, wall * smooth(0.93, 1, k) * 0.6);
    return { y: wallH * lerp(sole, top, wall), color: tint };
  };
  const skirt = FLANK.map(([deep, toe, heel, broad]) => (edge) => {
    const along = edge.x / L + 0.5;
    const [u, w] = [lerp(heel, toe, along), (edge.z - gap) / wide];
    // (la corne pousse en anneaux, du poil vers la sole)
    const ring = 0.5 + 0.5 * Math.sin(deep * 46 + u * 3);
    return { x: u * L, y: wallH - deep * L, z: gap + wide * (0.5 + (w - 0.5) * broad), color: tint.copy(horn).lerp(dark, 0.55 * ring) };
  });
  const place = (p) => ({ x: p.x * L, z: gap + p.z * wide });
  return polarMesh({ around: AROUND, rings: RINGS, outline: (a) => place(outlineAt(a)), surface, skirt, center: place({ x: -0.03, z: 0.47 }), uvScale: 5 / L });
}

// ---------------------------------------------------------------- la corne en trop

const HORN = { along: 30, around: 20, half: 0.33, tip: 0.1, thick: 0.13, gutter: 0.3 };

/** Un anneau de la corne en trop : une lame creusée en gouttière, effilée, avec ses anneaux de pousse. */
function hornRing(path, wide, u, toe) {
  const p = path.at(u);
  const t = path.tan(u);
  const up = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), t).normalize();
  const side = new THREE.Vector3().crossVectors(t, up).normalize();
  const k = clamp01((u - toe) / (1 - toe));
  const growth = 1 + 0.045 * Math.sin(u * 95);
  const half = wide * lerp(HORN.half, HORN.tip, k ** 1.7) * growth;
  const thick = wide * HORN.thick * (1 - 0.5 * k) * growth;
  return Array.from({ length: HORN.around }, (_, j) => {
    const a = (j / HORN.around) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const lift = s * thick * (s > 0 ? 1 : 0.8) + HORN.gutter * half * (c * c - 0.5) * smooth(0, 0.35, k);
    return p.clone().addScaledVector(side, c * half).addScaledVector(up, lift);
  });
}

/** La corne en trop de u0 à u1. toe : le bout de la sole ; colors : { horn, inside } (inside : la coupe, claire ou rose). */
export function hornGeometry(path, { wide, toe, colors }, u0, u1) {
  const [pos, color, index] = [[], [], []];
  const tint = new THREE.Color();
  const put = (p, c) => {
    pos.push(p.x, p.y, p.z);
    color.push(c.r, c.g, c.b);
  };
  const n = HORN.around;
  const at = (i) => u0 + (u1 - u0) * (i / HORN.along);
  for (let i = 0; i <= HORN.along; i++) {
    const shade = 0.82 + 0.18 * Math.sin(at(i) * 95) - 0.25 * smooth(0.8, 1, at(i));
    for (const p of hornRing(path, wide, at(i), toe)) put(p, tint.copy(colors.horn).multiplyScalar(shade));
  }
  for (let i = 0; i < HORN.along; i++) {
    for (let j = 0; j < n; j++) {
      const [a, b] = [i * n + j, i * n + ((j + 1) % n)];
      index.push(a, a + n, b, b, a + n, b + n);
    }
  }
  // les deux bouts, fermés : une coupe nette, plus claire que la corne
  for (const [u, isEnd] of [[u0, false], [u1, true]]) {
    const from = pos.length / 3;
    const ring = hornRing(path, wide, u, toe);
    put(path.at(u), colors.inside);
    for (const p of ring) put(p, tint.copy(colors.inside).lerp(colors.horn, 0.25));
    for (let j = 0; j < n; j++) {
      const [a, b] = [from + 1 + j, from + 1 + ((j + 1) % n)];
      index.push(from, ...(isEnd ? [a, b] : [b, a]));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 === 0 ? [pos[i] * 60, pos[i + 2] * 60] : [])), 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
