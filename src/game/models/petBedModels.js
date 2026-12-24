// 🧺 Les six paniers des chiens et des chats (modèles et couleurs : src/sim/petBeds.js), bâtis à la taille de celui qui
// dort dedans : la place { w, d } est la sienne, le bord garde son épaisseur. Tous les paniers d'une pièce tiennent en
// quatre appels de dessin au plus : osier, tissu, peluche et bois.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { BED_COLORS } from '../../sim/petBeds.js';
import { fabricTexture, wickerTexture } from './insideFabrics.js';
import { PaintedSet } from './paintedSet.js';
import { clothUv, loop, padShape, plank, plushTexture, sheet, timberTexture } from './petBedShapes.js';

const WICKER = 0xe2bd8c;
const LINEN = 0xeee3cf;
const WOODS = [0xd2a877, 0xc99c69, 0xdab384];
const TAU = Math.PI * 2;
const MID = 0.86; // (la largeur d'un panier de chien moyen : hauteurs à l'échelle 1)

/** Hauteurs d'un panier de cette taille : ni bord d'enfant pour un géant, ni mur pour un chihuahua. */
const heightScale = ({ w }) => THREE.MathUtils.clamp(w / MID, 0.42, 1.45);
const tint = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

/** Ce que les modèles remplissent : un ensemble peint par matière. */
class BedParts {
  constructor() {
    this.sets = { wicker: new PaintedSet(), cloth: new PaintedSet(), plush: new PaintedSet(), wood: new PaintedSet() };
    this.start = {};
  }

  /** Les pièces ajoutées ensuite forment un panier. */
  begin() {
    for (const [name, set] of Object.entries(this.sets)) this.start[name] = set.parts.length;
  }

  /** Pose ce panier à sa place dans la pièce. */
  end(at, turn) {
    const m = new THREE.Matrix4().makeRotationY(turn).setPosition(...at);
    for (const [name, set] of Object.entries(this.sets)) set.parts.slice(this.start[name]).forEach((g) => g.applyMatrix4(m));
  }

  build() {
    const looks = {
      wicker: () => ({ map: wickerTexture(), roughness: 0.85 }),
      cloth: () => ({ map: fabricTexture(), roughness: 1 }),
      plush: () => ({ map: plushTexture(), bumpMap: plushTexture(), bumpScale: 1.6, roughness: 1 }),
      wood: () => ({ map: timberTexture(), roughness: 0.72 }),
    };
    const group = new THREE.Group();
    for (const [name, set] of Object.entries(this.sets)) {
      if (set.parts.length) group.add(set.build({ ...looks[name](), side: THREE.DoubleSide }));
    }
    return group;
  }
}

// ---------------------------------------------------------------- les six modèles (chacun renvoie la hauteur où l'on dort)

/** Osier : un bord roulé qui descend devant, un coussin de la couleur choisie. */
function wicker({ wicker: set, cloth }, size, color) {
  const k = heightScale(size);
  const dip = (a) => Math.max(0, Math.cos(a)) ** 3 * 0.45;
  const rim = [[-0.01, 0], [0.04, 0.05], [0.068, 0.12], [0.074, 0.175], [0.058, 0.205], [0.03, 0.205], [0.014, 0.175], [0.002, 0.1], [-0.01, 0.03]];
  const profile = rim.map(([o, y]) => [o, y * k]);
  set.add(loop(profile, { ...size, tile: 0.42, lump: (a, i) => [0, -profile[i][1] * dip(a)] }), WICKER);
  set.add(loop([[0, 0.02], [0, 0.02, 0]], { ...size, seg: 24 }), WICKER);
  const top = 0.1 * k;
  cloth.add(padShape({ w: size.w - 0.01, d: size.d - 0.01 }, 0.03, top), color);
  return top;
}

/** Donut : un gros boudin de peluche plissé, un creux moelleux. */
function donut({ plush }, size, color) {
  const k = heightScale(size);
  const r = 0.032 + 0.068 * k;
  const out = 0.1 - r;
  const ring = Array.from({ length: 13 }, (_, i) => {
    const a = -Math.PI * 0.42 + (i / 12) * Math.PI * 1.84;
    return [out + Math.cos(a) * r, r * 0.94 + Math.sin(a) * r * 0.98];
  });
  const folds = Math.round(9 + size.w * 7);
  const lump = (a, i) => {
    const fold = Math.abs(Math.sin(a * folds * 0.5 + Math.sin(a * 3) * 0.6)) ** 0.5;
    const soft = Math.sin(a * 5 + i * 0.4) * 0.07 + Math.sin(a * 2 + 1) * 0.05;
    const s = (fold - 0.8) * 0.2 + soft;
    return [(ring[i][0] - out) * s, (ring[i][1] - r * 0.94) * s];
  };
  plush.add(loop(ring, { ...size, seg: 84, lump, tile: 0.17 }), color);
  const top = r * 0.85;
  plush.add(padShape({ w: size.w + 0.02, d: size.d + 0.02 }, 0.01, top, 2.2, 0.17), tint(color, 1.08));
  return top;
}

/** Coussin : un épais matelas à passepoil, un traversin au fond. */
function cushion({ cloth }, size, color) {
  const k = heightScale(size);
  const n = 5;
  const h = 0.035 + 0.065 * k;
  cloth.add(loop([
    [0.03, 0.004], [0.072, h * 0.25], [0.082, h * 0.55], [0.07, h * 0.86], [0.03, h * 1.1], [0, h * 1.16, 0.9], [0, h * 1.06, 0.6], [0, h, 0.3], [0, h, 0],
  ], { ...size, n, seg: 48, tile: 0.12 }), color);
  for (const y of [h * 0.3, h * 0.84]) {
    const o = y > h / 2 ? 0.074 : 0.077;
    const pipe = [0, 1, 2, 3, 4].map((i) => [o + Math.cos((i / 4) * TAU) * 0.007, y + Math.sin((i / 4) * TAU) * 0.007]);
    cloth.add(loop(pipe, { ...size, n, seg: 48 }), LINEN);
  }
  const roll = 0.03 + 0.036 * k;
  const back = -size.d / 2 - 0.09 + roll;
  cloth.add(clothUv(new THREE.CapsuleGeometry(roll, size.w - roll * 1.2, 6, 14)), tint(color, 1.12), [0, h * 1.04 + roll * 0.8, back], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) cloth.add(new THREE.TorusGeometry(roll * 0.97, 0.007, 5, 16), LINEN, [s * (size.w / 2 - roll * 1.1), h * 1.04 + roll * 0.8, back], [0, Math.PI / 2, 0]);
  return h;
}

/** Caisse : des lattes de bois clair, l'avant bas pour entrer, un coussin épais. */
function crate({ wood, cloth }, size, color) {
  const k = heightScale(size);
  const [hw, hd] = [size.w / 2 + 0.04, size.d / 2 + 0.04];
  const slat = 0.075 * k;
  const step = slat + 0.013;
  const put = (geo, i, pos, rot) => wood.add(geo, WOODS[i % WOODS.length], pos, rot);
  put(plank(hw * 2, 0.02, hd * 2), 1, [0, 0.03, 0]);
  for (let i = 0; i < 4; i++) {
    const y = 0.03 + slat / 2 + i * step;
    put(plank(hw * 2, slat, 0.018), i, [0, y, -hd]);
    if (i < 3) for (const s of [-1, 1]) put(plank(0.018, slat, hd * 2), i + s + 1, [s * hw, y, 0]);
    if (i < 1) put(plank(hw * 2, slat, 0.018), i + 2, [0, y, hd]);
  }
  const post = 0.034;
  const tall = [0.03 + step * 4, 0.03 + step * 3 + 0.004];
  for (const s of [-1, 1]) {
    put(plank(post, tall[0], post), 2, [s * (hw - 0.02), tall[0] / 2, -hd + 0.024]);
    put(plank(post, tall[1], post), 0, [s * (hw - 0.02), tall[1] / 2, hd - 0.024]);
    cloth.add(new THREE.TorusGeometry(0.05 + 0.014 * k, 0.008, 6, 14, Math.PI), 0xcdb48c, [s * (hw + 0.012), 0.03 + step * 2.35, 0], [Math.PI, Math.PI / 2, 0]);
  }
  const top = 0.055 + 0.05 * k;
  cloth.add(padShape({ w: hw * 2 - 0.05, d: hd * 2 - 0.05 }, 0.04, top, 6), color);
  return top;
}

const APEX = { low: 0.24, grow: 0.96, max: 1.3 }; // (hauteur de la tente, m)
const FLAP = 0.15; // (part de l'ouverture que garde chaque rideau, retenu sur le côté)
const CANVAS_TOP = 0.93; // (la toile s'arrête sous le nœud des perches)
const line = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Niche en tissu : quatre perches, la toile derrière et sur les côtés, deux rideaux ouverts devant. */
function tent({ wood, cloth }, size, color) {
  const [hw, hd] = [size.w / 2 + 0.075, size.d / 2 + 0.075];
  const tip = [0, Math.min(APEX.max, APEX.low + APEX.grow * size.w), -hd * 0.12];
  const feet = { bl: [-hw, 0, -hd], br: [hw, 0, -hd], fl: [-hw, 0, hd], fr: [hw, 0, hd] };
  const sag = 0.035 * size.w;
  // (une toile entre deux perches, un peu creuse au milieu)
  const wall = (a, b, inward) => sheet((u, v) => {
    const t = v * CANVAS_TOP;
    const p = line(line(a, tip, t), line(b, tip, t), u);
    const hollow = Math.sin(u * Math.PI) * Math.sin(Math.min(1, v * 1.1) * Math.PI) * sag;
    return [p[0] + inward[0] * hollow, p[1] + 0.012, p[2] + inward[1] * hollow];
  }, 8, 8);
  cloth.add(wall(feet.bl, feet.br, [0, 1]), color);
  cloth.add(wall(feet.fl, feet.bl, [1, 0]), tint(color, 0.96));
  cloth.add(wall(feet.br, feet.fr, [-1, 0]), tint(color, 0.96));
  for (const [foot, s] of [[feet.fl, 1], [feet.fr, -1]]) cloth.add(curtain(foot, tip, { side: s, hw }), tint(color, 1.07));
  tentPoles({ wood, cloth }, size, { feet: Object.values(feet), tip });
  pompoms(cloth, size, { hw, hd, tip });
  const top = 0.05 + 0.035 * heightScale(size);
  cloth.add(padShape({ w: hw * 2 - 0.07, d: hd * 2 - 0.07 }, 0.006, top, 5), LINEN);
  return top;
}

/** Un rideau de l'entrée : retenu sur le côté en bas, les deux se rejoignent en haut. */
const curtain = (foot, tip, { side, hw }) => sheet((u, v) => {
  const t = v * CANVAS_TOP;
  const p = line(foot, tip, t);
  const share = FLAP + (0.5 - FLAP) * THREE.MathUtils.smoothstep(v, 0.4, 0.82);
  const open = Math.max(0.02, hw * 2 * (1 - t)) * share;
  return [p[0] + side * u * open, p[1] + 0.012, p[2] + 0.012 + Math.sin(u * 9) * 0.012 * (1 - v)];
}, 8, 10);

/** Les quatre perches, liées en haut par une corde. */
function tentPoles({ wood, cloth }, size, { feet, tip }) {
  const pole = 0.008 + 0.008 * size.w;
  const up = new THREE.Vector3(0, 1, 0);
  for (const foot of feet) {
    const end = line(foot, tip, 1.13);
    const dir = new THREE.Vector3(...end).sub(new THREE.Vector3(...foot));
    const len = dir.length();
    const rot = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
    wood.add(new THREE.CylinderGeometry(pole, pole, len, 8), WOODS[1], line(foot, end, 0.5), [rot.x, rot.y, rot.z]);
  }
  cloth.add(new THREE.TorusGeometry(pole * 3.2, pole * 0.8, 6, 14), LINEN, [tip[0], tip[1] - 0.01, tip[2]], [Math.PI / 2, 0, 0]);
}

/** La guirlande de pompons, en travers de l'ouverture. */
function pompoms(cloth, size, { hw, hd, tip }) {
  const t = 0.6;
  const half = hw * (1 - t);
  const z = hd + (tip[2] - hd) * t + 0.02;
  const r = 0.012 + 0.012 * size.w;
  for (let i = 0; i < 7; i++) {
    const u = (i / 6) * 2 - 1;
    cloth.add(new THREE.SphereGeometry(r, 8, 6), i % 2 ? 0xe3b04b : LINEN, [u * half, tip[1] * t - (1 - u * u) * 0.09 * size.w, z]);
  }
}

/** Petit canapé : dossier et accoudoirs rembourrés, assise moelleuse, pieds de bois. */
function sofa({ cloth, wood }, size, color) {
  const k = heightScale(size);
  const round = (w, h, d, r) => clothUv(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2.05, w / 2.05, d / 2.05)));
  const foot = 0.035 * k + 0.01;
  const base = 0.06 * k;
  const [w, d] = [size.w + 0.19, size.d + 0.17];
  cloth.add(round(w, base, d, 0.02), tint(color, 0.86), [0, foot + base / 2, 0]);
  const seat = foot + base;
  const soft = 0.055 * k + 0.012;
  cloth.add(padShape({ w: size.w + 0.01, d: size.d + 0.06 }, seat - 0.01, seat + soft, 6), tint(color, 1.08), [0, 0, 0.03]);
  const backH = 0.27 * k + 0.05;
  const thick = 0.1;
  cloth.add(round(w, backH, thick, 0.045), color, [0, seat + backH / 2 - 0.03, -d / 2 + thick / 2 - 0.005], [-0.09, 0, 0]);
  for (const s of [-1, 1]) {
    const armH = 0.15 * k + 0.03;
    cloth.add(round(thick, armH, d - 0.02, 0.04), color, [s * (w / 2 - thick / 2 + 0.006), seat + armH / 2 - 0.02, 0.01]);
    cloth.add(clothUv(new THREE.CapsuleGeometry(thick * 0.52, d - thick * 1.1, 5, 12)), tint(color, 1.04), [s * (w / 2 - thick / 2 + 0.006), seat + armH - 0.03, 0.01], [Math.PI / 2, 0, 0]);
    for (const z of [-1, 1]) wood.add(new THREE.CylinderGeometry(0.02 * k + 0.004, 0.012 * k + 0.003, foot + 0.01, 10), 0x8a5c38, [s * (w / 2 - 0.06), foot / 2, z * (d / 2 - 0.06)]);
  }
  const buttons = 3;
  for (let i = 0; i < buttons; i++) {
    cloth.add(new THREE.SphereGeometry(0.011 * k + 0.003, 8, 6), tint(color, 0.7), [((i + 0.5) / buttons - 0.5) * size.w, seat + backH * 0.6, -d / 2 + thick - 0.004], [0, 0, 0], [1, 1, 0.5]);
  }
  return seat + soft;
}

const MAKE = { wicker, donut, cushion, crate, tent, sofa };

/**
 * Des paniers garnis. list : [{ model, color, w, d, at: [x, y, z], turn }] (color : clé de BED_COLORS). Renvoie
 * { group, tops } : la hauteur où l'on dort, dans le même ordre.
 */
export function buildPetBeds(list) {
  const parts = new BedParts();
  const tops = list.map(({ model, color, w, d, at = [0, 0, 0], turn = 0 }) => {
    parts.begin();
    const top = MAKE[model](parts.sets, { w, d }, BED_COLORS[color]);
    parts.end(at, turn);
    return top;
  });
  return { group: parts.build(), tops };
}

/** Rend la mémoire (les images, partagées, restent). */
export function disposePetBeds(group) {
  group.removeFromParent();
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    o.material.dispose();
  });
}
