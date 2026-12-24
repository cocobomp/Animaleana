// 🎾 Les douze jouets (src/sim/petToys.js), à leur vraie taille, posés sur leur dessous (y = 0). Un jouet seul :
// petToyModel ; tout un rayon ou un coin de jeu dans un même maillage : addToy.

import * as THREE from 'three';

import { PET_TOYS, TOY_COLORS, toyColor } from '../../sim/petToys.js';
import { CAT_TOYS } from './catToyModels.js';
import { PaintedSet } from './paintedSet.js';
import { TAU, ball, placed, shade, strand, turned } from './petToyShapes.js';

const CREAM = 0xf3e9d6;
const DARK = 0x2b2622;
const SCARF = 0x4f9bcb;

/** Balle qui couine : caoutchouc à picots, une ceinture claire. */
function squeakyBall(set, color, lite) {
  const r = 0.036;
  const y = r + 0.004;
  set.add(ball(r, lite), color, [0, y, 0]);
  set.add(new THREE.TorusGeometry(r, 0.0032, lite ? 4 : 8, lite ? 12 : 36), shade(color, 1.55), [0, y, 0], [Math.PI / 2 + 0.3, 0.2, 0]);
  const n = lite ? 10 : 34;
  for (let i = 0; i < n; i++) {
    // (picots répartis en spirale, ni sur la ceinture ni sur le sifflet)
    const h = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996;
    const k = Math.sqrt(1 - h * h);
    set.add(new THREE.SphereGeometry(0.0046, lite ? 5 : 8, lite ? 2 : 6), shade(color, 1.18), [Math.cos(a) * k * r, y + h * r, Math.sin(a) * k * r]);
  }
  if (!lite) set.add(new THREE.CylinderGeometry(0.004, 0.004, 0.003, 10), DARK, [0, y + r, 0]);
}

/** Os à mâcher : un manche à anneaux, quatre bouts ronds. */
function chewBone(set, color, lite) {
  const y = 0.021;
  const seg = lite ? 8 : 18;
  set.add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.1, seg), color, [0, y, 0], [0, 0, Math.PI / 2]);
  for (const x of [-0.03, -0.015, 0, 0.015, 0.03]) set.add(new THREE.TorusGeometry(0.0138, 0.0026, lite ? 4 : 7, seg), shade(color, 0.9), [x, y, 0], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) {
    for (const o of [-1, 1]) set.add(ball(0.0195, lite), color, [s * 0.056, y, o * 0.0155], [0, 0, 0], [1, 0.98, 1]);
    set.add(ball(0.013, lite), shade(color, 1.12), [s * 0.066, y + 0.003, 0], [0, 0, 0], [0.7, 0.9, 1]);
  }
}

/** Corde à nœuds : trois brins torsadés, un nœud et une houppe à chaque bout. */
function knotRope(set, color, lite) {
  const y = 0.022;
  const tones = [color, CREAM, shade(color, 1.35)];
  tones.forEach((c, i) => set.add(strand({ from: -0.115, to: 0.115, r: 0.0075, phase: (i * TAU) / 3, twists: 5, lite }), c, [0, y, 0]));
  for (const s of [-1, 1]) {
    set.add(new THREE.TorusKnotGeometry(0.0145, 0.0085, lite ? 18 : 56, lite ? 5 : 9, 2, 3), tones[s > 0 ? 0 : 2], [s * 0.085, y + 0.002, 0], [0, Math.PI / 2, 0]);
    const n = lite ? 5 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const open = 0.35 + (i % 3) * 0.16;
      set.add(new THREE.CylinderGeometry(0.0011, 0.0024, 0.042, 5), tones[i % 3], [s * 0.134, y + Math.cos(a) * 0.008, Math.sin(a) * 0.008], [Math.sin(a) * open * -s, 0, (-Math.PI / 2 + Math.cos(a) * open * 0.6) * s]);
    }
  }
}

/** Disque volant : souple, un bord rond, des anneaux moulés. */
function frisbee(set, color, lite) {
  const seg = lite ? 20 : 48;
  const over = [[0, 0.021], [0.03, 0.0208], [0.034, 0.0222], [0.04, 0.0208], [0.062, 0.02], [0.066, 0.0214], [0.071, 0.02], [0.092, 0.0175], [0.105, 0.012], [0.111, 0.004], [0.109, 0]];
  const under = [[0.109, 0], [0.105, 0.0015], [0.1, 0.009], [0.088, 0.0145], [0, 0.0175]];
  set.add(turned([...over].reverse(), seg), color);
  set.add(turned([...under].reverse(), seg), shade(color, 0.8));
  set.add(new THREE.TorusGeometry(0.05, 0.0028, lite ? 4 : 8, seg), shade(color, 1.6), [0, 0.0206, 0], [Math.PI / 2, 0, 0], [1, 1, 0.5]);
  if (!lite) for (const [x, z, r] of [[0, 0.006, 0.0085], [-0.011, -0.006, 0.0048], [-0.004, -0.0125, 0.0048], [0.0055, -0.0125, 0.0048], [0.0125, -0.0055, 0.0048]]) set.add(new THREE.CylinderGeometry(r, r, 0.0014, 16), shade(color, 1.6), [x, 0.0214, z]);
}

/** Canard en peluche : assis, les ailes contre lui. */
function plushDuck(set, color, lite) {
  set.add(ball(0.055, lite), color, [0, 0.047, -0.006], [0.12, 0, 0], [0.95, 0.85, 1.18]);
  set.add(ball(0.037, lite), color, [0, 0.112, 0.034]);
  set.add(ball(0.03, lite), color, [0, 0.083, 0.024], [0.3, 0, 0], [0.95, 1, 0.95]);
  set.add(new THREE.ConeGeometry(0.02, 0.045, lite ? 7 : 14), color, [0, 0.066, -0.076], [-1.05, 0, 0], [1.3, 1, 0.7]);
  for (const s of [-1, 1]) {
    set.add(ball(0.034, lite), shade(color, 0.88), [s * 0.049, 0.053, -0.012], [0.35, 0, s * 0.12], [0.32, 0.72, 1.25]);
    set.add(ball(0.0056, lite), DARK, [s * 0.0175, 0.121, 0.0655]);
    if (!lite) set.add(ball(0.0016, true), 0xffffff, [s * 0.0168, 0.1232, 0.0706]);
    set.add(ball(0.021, lite), 0xe58a35, [s * 0.026, 0.009, 0.052], [0, s * 0.3, 0], [0.95, 0.4, 1.3]);
  }
  set.add(ball(0.0175, lite), 0xe58a35, [0, 0.107, 0.073], [0.1, 0, 0], [1.05, 0.36, 1.05]);
  set.add(ball(0.0155, lite), 0xcf7527, [0, 0.1015, 0.0705], [0.1, 0, 0], [0.95, 0.3, 0.95]);
  duckScarf(set, lite);
}

// Le nœud du foulard : le milieu, puis les deux boucles.
const LOOP = { r: 0.0125, tone: 1, scale: [1.15, 0.72, 0.42] };
const BOW = [
  { r: 0.0066, tone: 0.8, scale: [0.9, 1.1, 0.8], at: [0, 0.0705, 0.0655], turn: [0, 0, 0] },
  { ...LOOP, at: [-0.0145, 0.0705, 0.0625], turn: [0, -0.35, -0.3] },
  { ...LOOP, at: [0.0145, 0.0705, 0.0625], turn: [0, 0.35, 0.3] },
];

/** Son foulard descend sur la poitrine, nœud sous le bec : caché par la tête, ses deux bouts bleus lui faisaient des larmes. */
function duckScarf(set, lite) {
  set.add(new THREE.TorusGeometry(0.034, 0.0065, lite ? 4 : 8, lite ? 12 : 26), SCARF, [0, 0.0835, 0.024], [Math.PI / 2 + 0.35, 0, 0]);
  if (lite) return;
  for (const { r, tone, at, turn, scale } of BOW) set.add(new THREE.SphereGeometry(r, 18, 12), shade(SCARF, tone), at, turn, scale);
}

/** Jouet à friandises : trois bourrelets de caoutchouc, un biscuit qui dépasse. */
function treatToy(set, color, lite) {
  const seg = lite ? 12 : 30;
  const body = [[0.02, 0], [0.031, 0.004], [0.036, 0.015], [0.034, 0.027], [0.0275, 0.034], [0.0315, 0.042], [0.0318, 0.05], [0.0255, 0.059], [0.0215, 0.063], [0.0245, 0.07], [0.0242, 0.078], [0.0185, 0.087], [0.012, 0.0885], [0.0105, 0.084]];
  set.add(turned(body, seg), color);
  set.add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.002, seg), DARK, [0, 0.084, 0]);
  set.add(new THREE.BoxGeometry(0.0125, 0.026, 0.006), 0xc98f4e, [0.001, 0.094, 0], [0.1, 0.4, 0.12]);
  for (const o of [-1, 1]) set.add(ball(0.0052, lite), 0xc98f4e, [0.001 + o * 0.0048, 0.1075, -0.002 * o], [0, 0.4, 0]);
}

/** Balle d'osier du lapin : des brins de rotin croisés. */
function wickerBall(set, color, lite) {
  const r = 0.042;
  const n = lite ? 7 : 15;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const b = Math.acos(1 - (2 * (i + 0.5)) / n);
    set.add(new THREE.TorusGeometry(r - (i % 3) * 0.0012, 0.0024, lite ? 3 : 6, lite ? 12 : 34), shade(color, 0.86 + (i % 4) * 0.1), [0, r, 0], [b, a, 0]);
  }
}

const DOG_TOYS = { squeakyBall, chewBone, knotRope, frisbee, plushDuck, treatToy, wickerBall };
const BUILDERS = { ...DOG_TOYS, ...CAT_TOYS };

// Peluche et coton : mats ; caoutchouc et plastique : un léger reflet.
const SOFT = new Set(['plushDuck', 'knotRope', 'mouse', 'catTree', 'tunnel', 'wickerBall', 'featherWand']);

/** Encombrement (m) : r (rayon au sol) et h (hauteur), pour le poser, le cadrer ou le prendre dans la gueule. */
export const TOY_SIZE = {
  squeakyBall: { r: 0.04, h: 0.08 },
  chewBone: { r: 0.077, h: 0.042 },
  knotRope: { r: 0.155, h: 0.046 },
  frisbee: { r: 0.112, h: 0.024 },
  plushDuck: { r: 0.085, h: 0.15 },
  treatToy: { r: 0.037, h: 0.11 },
  wickerBall: { r: 0.045, h: 0.087 },
  mouse: { r: 0.075, h: 0.04 },
  bellBall: { r: 0.024, h: 0.047 },
  featherWand: { r: 0.26, h: 0.05 },
  tunnel: { r: 0.6, h: 0.36 },
  catTree: { r: 0.42, h: 1.42 },
};

// Ceux qui ne sont pas ronds : la moitié de leur largeur et de leur profondeur (m).
const FOOT = { chewBone: [0.075, 0.035], knotRope: [0.15, 0.04], plushDuck: [0.06, 0.08], mouse: [0.03, 0.05], tunnel: [0.6, 0.19], catTree: [0.42, 0.36] };

/** La place qu'il prend au sol, pour son ombre (softShadow.js). */
export const toyFoot = (id) => FOOT[id] ?? [TOY_SIZE[id].r, TOY_SIZE[id].r];

/** Pose un jouet dans un ensemble peint. o : { color (clé), at, turn, tilt, scale, lite }. */
export function addToy(set, id, { color = null, lite = false, ...where } = {}) {
  const hex = TOY_COLORS[toyColor(id, color)];
  placed(set, where, (s) => BUILDERS[id](s, hex, lite));
}

/** Le jouet seul, en un maillage. À libérer avec disposeToy. */
export function petToyModel(id, color = null) {
  if (!Object.hasOwn(PET_TOYS, id)) return new THREE.Mesh();
  const set = new PaintedSet();
  addToy(set, id, { color });
  const mesh = set.build({ roughness: SOFT.has(id) ? 0.96 : 0.42 });
  mesh.userData.toy = id;
  return mesh;
}

export function disposeToy(mesh) {
  mesh.removeFromParent();
  mesh.geometry?.dispose();
  mesh.material?.dispose?.();
}
