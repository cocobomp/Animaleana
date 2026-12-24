// Les rayons de la grande animalerie : le meuble (montants, étagères, la niche éclairée où l'article choisi tourne) et
// ce qui le remplit. Tout est peint dans un même ensemble (paintedSet.js) ; les images vont dans signs, la lumière des
// niches dans glow, le verre des bocaux dans glass : quatre appels de dessin pour tous les rayons.
//
// Repère d'un rayon : u le long du mur, y, v vers la pièce ; le mur est à v = 0, le milieu du rayon à u = 0.

import * as THREE from 'three';

import { BOWL_COLORS, BOWL_MODELS } from '../../sim/petBowls.js';
import { BLANKET_COLORS } from '../../sim/gear.js';
import { TREATS } from '../../sim/petMarket.js';
import { PET_TOYS } from '../../sim/petToys.js';
import { addBowl, addJar } from '../models/petBowlModels.js';
import { standing } from '../models/petHarness.js';
import { addToy } from '../models/petToyModels.js';
import { ball, placed, shade } from '../models/petToyShapes.js';
import { DISC, FLOOR, NICHE_Y, SHELF_PLAN } from './petMarketPlan.js';

const OAK = 0xd8b98a;
const PALE = 0xf4ecdd;
const DEPTH = 0.42;
const TOP = 2.02; // (hauteur du meuble)
const NICHE = { w: 0.86, h: 0.66, v: 0.24 };
const ROWS = [0.16, 0.62, 1.08, 1.54]; // (dessus des étagères)
const SIGN_H = 0.44;
const FRONT = DEPTH - 0.13; // (rangée de devant)
const REAR = 0.14;

/** La niche du milieu : un meuble bas, le plateau tournant, un fond de lumière, un fronton. */
function niche(set, glow, accent) {
  const { w, h, v } = NICHE;
  set.box([w, NICHE_Y - 0.04, DEPTH], PALE, [0, (NICHE_Y - 0.04) / 2, DEPTH / 2]);
  set.box([w - 0.1, NICHE_Y - 0.24, 0.02], accent, [0, NICHE_Y / 2 - 0.02, DEPTH + 0.004]);
  set.box([w, 0.04, DEPTH + 0.04], OAK, [0, NICHE_Y - 0.02, DEPTH / 2 + 0.02]);
  set.add(new THREE.CylinderGeometry(DISC.niche, DISC.niche + 0.006, 0.02, 40), 0xffffff, [0, NICHE_Y + 0.01, v]);
  for (const s of [-1, 1]) set.box([0.04, TOP - NICHE_Y, DEPTH], OAK, [s * (w / 2 - 0.02), (TOP + NICHE_Y) / 2, DEPTH / 2]);
  set.box([w, TOP - NICHE_Y - h, DEPTH], PALE, [0, NICHE_Y + h + (TOP - NICHE_Y - h) / 2, DEPTH / 2]);
  set.box([w, 0.05, DEPTH + 0.02], accent, [0, NICHE_Y + h + 0.025, DEPTH / 2 + 0.01]);
  glow.add(new THREE.PlaneGeometry(w - 0.08, h), new THREE.Color(accent).lerp(new THREE.Color(0xfff0d6), 0.62).getHex(), [0, NICHE_Y + h / 2, 0.03]);
}

/** Une travée d'étagères de u0 à u1. */
function bay(set, u0, u1, accent) {
  const w = u1 - u0;
  const mid = (u0 + u1) / 2;
  set.box([w, TOP, 0.03], PALE, [mid, TOP / 2, 0.015]);
  for (const u of [u0 + 0.02, u1 - 0.02]) set.box([0.04, TOP, DEPTH], OAK, [u, TOP / 2, DEPTH / 2]);
  set.box([w, ROWS[0] - 0.03, DEPTH - 0.03], shade(accent, 0.7), [mid, (ROWS[0] - 0.03) / 2, DEPTH / 2 - 0.02]);
  for (const y of ROWS) {
    set.box([w, 0.03, DEPTH], OAK, [mid, y - 0.015, DEPTH / 2]);
    set.box([w - 0.08, 0.042, 0.008], 0xffffff, [mid, y - 0.016, DEPTH + 0.005]); // (la bande des prix)
  }
  set.box([w, 0.04, DEPTH + 0.02], OAK, [mid, TOP + 0.02, DEPTH / 2]);
}

/** Répète make(u, i) le long d'une étagère, tous les step mètres, centré. */
function along(u0, u1, step, make) {
  const n = Math.floor((u1 - u0 - 0.1) / step);
  const first = (u0 + u1) / 2 - ((n - 1) * step) / 2;
  for (let i = 0; i < n; i++) make(first + i * step, i);
}

const colorOf = (id, i) => PET_TOYS[id].colors[i % PET_TOYS[id].colors.length];

/** Une rangée du même jouet, dans toutes ses couleurs. pose : { step, v, turn, tilt }. */
function toyRow(set, id, [u0, u1, y], { step, vs = [FRONT], turn = 0, tilt = [0, 0], up = 0 }) {
  for (const v of vs) along(u0, u1, step, (u, i) => addToy(set, id, { color: colorOf(id, i + (v < FRONT ? 1 : 0)), at: [u, y + up, v], turn: turn + ((i * 37) % 10) * 0.03, tilt, lite: true }));
}

const STOCK = {
  toys(set, signs, glow, half) {
    const [a, b] = [[-half, -NICHE.w / 2], [NICHE.w / 2, half]];
    toyRow(set, 'plushDuck', [...a, ROWS[0]], { step: 0.2, vs: [REAR + 0.02, FRONT] });
    toyRow(set, 'frisbee', [...a, ROWS[1]], { step: 0.25, vs: [0.2], tilt: [1.32, 0], up: 0.11 });
    toyRow(set, 'squeakyBall', [...a, ROWS[2]], { step: 0.1, vs: [REAR, FRONT] });
    toyRow(set, 'chewBone', [...a, ROWS[3]], { step: 0.18, vs: [REAR + 0.02, FRONT], turn: 0.3 });
    toyRow(set, 'plushDuck', [...b, ROWS[0]], { step: 0.2, vs: [REAR + 0.02, FRONT] });
    toyRow(set, 'knotRope', [...b, ROWS[1]], { step: 0.33, vs: [REAR, 0.22, FRONT] });
    toyRow(set, 'treatToy', [...b, ROWS[2]], { step: 0.11, vs: [REAR, FRONT] });
    toyRow(set, 'wickerBall', [...b, ROWS[3]], { step: 0.12, vs: [REAR, FRONT] });
  },
  bowls(set, signs, glow, half) {
    const models = Object.keys(BOWL_MODELS);
    const colors = Object.keys(BOWL_COLORS);
    for (const [u0, u1] of [[-half, -NICHE.w / 2], [NICHE.w / 2, half]]) {
      ROWS.forEach((y, k) => {
        const model = models[k % 2];
        const isDuo = k === 1;
        along(u0, u1, isDuo ? 0.38 : 0.235, (u, i) => addBowl(set, isDuo ? 'duo' : model, { color: colors[(i + k + (u > 0 ? 2 : 0)) % colors.length], at: [u, y, 0.25], lite: true, full: false }));
      });
    }
  },
  treats(set, signs, glow, half, glass) {
    const kinds = Object.keys(TREATS);
    for (const [s, u0, u1] of [[0, -half, -NICHE.w / 2], [1, NICHE.w / 2, half]]) {
      along(u0, u1, 0.33, (u, i) => bag(set, signs, ['dog', 'cat', 'puppy', 'paw'][(i + s * 2) % 4], { at: [u, ROWS[0], 0.2], w: 0.29, h: 0.39 }));
      along(u0, u1, 0.24, (u, i) => bag(set, signs, ['cat', 'paw', 'dog'][(i + s) % 3], { at: [u, ROWS[1], 0.2], w: 0.21, h: 0.3 }));
      for (const y of [ROWS[2], ROWS[3]]) along(u0, u1, 0.165, (u, i) => addJar(set, glass, kinds[(i + s * 2 + (y > ROWS[2] ? 3 : 0)) % kinds.length], { at: [u, y, 0.25], turn: i, lite: true }));
    }
  },
  wear(set, signs, glow, half) {
    const colors = Object.values(BLANKET_COLORS);
    // À gauche, un panneau de crochets : les colliers, puis les laisses. À droite, les manteaux sur leurs bustes.
    const left = [-half, -NICHE.w / 2];
    for (const [k, y] of [1.86, 1.62, 1.38].entries()) along(...left, 0.2, (u, i) => collarOnHook(set, colors[(i + k) % colors.length], [u, y, 0.05]));
    along(...left, 0.26, (u, i) => leashOnHook(set, colors[(i * 2 + 1) % colors.length], [u, 1.12, 0.05]));
    const right = [NICHE.w / 2, half];
    for (const [k, y] of ROWS.entries()) along(...right, k ? 0.46 : 0.62, (u, i) => coatOnBust(set, colors[(i + k * 2) % colors.length], { at: [u, y, 0.23], scale: k ? 0.82 : 1.05, turn: Math.PI / 2 - 0.5 }));
    for (const y of [ROWS[0], ROWS[1]]) along(...left, 0.34, (u, i) => harnessOnBust(set, colors[(i + (y > ROWS[0] ? 3 : 1)) % colors.length], { at: [u, y, 0.21], scale: 1.05, turn: 0.45 }));
  },
};

/** Un sac de croquettes : le papier rebondi, les soudures, son étiquette devant. */
export function bag(set, signs, kind, { at: [x, y, z], w, h, turn = 0 }) {
  const paper = { dog: 0xb84d38, cat: 0x456f8d, puppy: 0xc79334, paw: 0x63894f }[kind];
  const g = new THREE.SphereGeometry(0.5, 12, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // (une boule rendue presque carrée : un sac plein)
    const c = [p.getX(i) * 2, p.getY(i) * 2, p.getZ(i) * 2].map((v) => Math.sign(v) * Math.abs(v) ** 0.36 * 0.5);
    p.setXYZ(i, c[0], c[1], c[2]);
  }
  g.computeVertexNormals();
  set.add(g, paper, [x, y + h / 2, z], [0, turn, 0], [w * 1.02, h * 1.02, w * 0.52]);
  set.box([w * 0.94, 0.03, 0.012], shade(paper, 0.8), [x, y + h + 0.008, z], [0, turn, 0]);
  const out = w * 0.262;
  signs.bag(kind, { at: [x + Math.sin(turn) * out, y + h * 0.5, z + Math.cos(turn) * out], turn, size: w * 0.68 });
}

function hook(set, [u, y, v]) {
  set.add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.07, 6), 0xb9bec2, [u, y, v], [Math.PI / 2 - 0.2, 0, 0]);
}

/** Un collier pendu : la bande, la boucle dorée, la médaille. */
function collarOnHook(set, color, [u, y, v]) {
  hook(set, [u, y + 0.052, v]);
  set.add(new THREE.TorusGeometry(0.056, 0.0085, 5, 18), color, [u, y, v + 0.02], [0.12, 0, 0], [0.86, 1, 1.5]);
  set.add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.003, 10), 0xd2ab4e, [u, y - 0.075, v + 0.025], [Math.PI / 2, 0, 0]);
}

/** Une laisse enroulée, pendue. */
function leashOnHook(set, color, [u, y, v]) {
  hook(set, [u, y + 0.13, v]);
  for (let k = 0; k < 3; k++) set.add(new THREE.TorusGeometry(0.075, 0.0055, 5, 18), color, [u + (k - 1) * 0.007, y + 0.02 - k * 0.012, v + 0.012 + k * 0.011], [0, 0, (k - 1) * 0.12], [0.62, 1.5, 1]);
  set.add(new THREE.CylinderGeometry(0.006, 0.006, 0.04, 7), 0xc3c8cc, [u + 0.02, y - 0.13, v + 0.03]);
}

/** Un manteau sur son buste de chien : dos, encolure, poitrail, deux sangles. */
function coatOnBust(set, color, where) {
  placed(set, where, (s) => {
    const along90 = [Math.PI / 2, 0, 0];
    s.add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), 0xc79a63, [0, 0.08, 0]);
    s.add(new THREE.CylinderGeometry(0.075, 0.08, 0.014, 16), 0xc79a63, [0, 0.007, 0]);
    s.add(ball(0.078, true), PALE, [0, 0.22, 0], [0, 0, 0], [0.95, 1, 2.05]);
    s.add(ball(0.05, true), PALE, [0, 0.292, 0.142], [0.75, 0, 0], [0.9, 1.35, 0.9]);
    s.add(new THREE.CylinderGeometry(0.083, 0.08, 0.235, 16, 1, true, -Math.PI * 0.64, Math.PI * 1.28), color, [0, 0.224, -0.01], along90);
    s.add(new THREE.TorusGeometry(0.0565, 0.0105, 5, 16), shade(color, 1.45), [0, 0.268, 0.118], [0.75, 0, 0]);
    for (const z of [-0.085, 0.055]) s.add(new THREE.TorusGeometry(0.081, 0.006, 4, 16), 0x3a3330, [0, 0.221, z], [0, 0, 0], [0.97, 1.02, 1.4]);
  });
}

/** Un harnais sur son petit support de bois. */
function harnessOnBust(set, color, where) {
  placed(set, where, (s) => {
    s.add(ball(0.074, true), PALE, [0, 0.112, 0], [0, 0, 0], [1, 1.28, 1.35]);
    s.add(new THREE.CylinderGeometry(0.07, 0.076, 0.014, 16), 0xc79a63, [0, 0.007, -0.02]);
    standing(s, color);
  });
}

/** Un rayon contre un mur, rempli. sets : { still, signs, glow, glass }. */
export function wallShelf(id, { still, signs, glow, glass }) {
  const { wall: [x, z], turn, w, accent } = SHELF_PLAN[id];
  const where = { at: [x, FLOOR, z], turn };
  const half = w / 2;
  // (les images se posent d'elles-mêmes dans le repère du bâtiment)
  const local = {
    bag: (kind, o) => signs.bag(kind, { ...o, at: toRoom(where, o.at), turn: (o.turn ?? 0) + turn }),
  };
  placed(glow, where, (g) => placed(still, where, (s) => {
    niche(s, g, accent);
    bay(s, -half, -NICHE.w / 2, accent);
    bay(s, NICHE.w / 2, half, accent);
    s.box([Math.min(w, 2.1), SIGN_H + 0.06, 0.05], shade(accent, 0.72), [0, TOP + 0.36, 0.12]);
    placed(glass, where, (j) => STOCK[id](s, local, g, half, j));
  }));
  signs.sign(id, { at: toRoom(where, [0, TOP + 0.36, 0.148]), turn, size: [SIGN_H * 4 > Math.min(w, 2.1) - 0.06 ? Math.min(w, 2.1) - 0.06 : SIGN_H * 4, SIGN_H] });
}

/** Un point d'un rayon, dans le repère du bâtiment. */
export function toRoom({ at: [x, y, z], turn }, [u, h, v]) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return [x + u * c + v * s, y + h, z - u * s + v * c];
}
