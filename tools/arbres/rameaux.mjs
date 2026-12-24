// Les bouts de branche feuillus de l'atlas, vus du dehors de la couronne : des pousses et leurs feuilles en volume,
// éclairées d'en haut à travers leur propre feuillage, puis dessinées à plat. La lumière (dessus clair, creux sombres,
// ciel entre les pousses) est donc cuite dans l'image : le jeu n'a plus qu'à éclairer la couronne entière.
import * as THREE from 'three';

import { mulberry32 } from './toile.mjs';

const UP = new THREE.Vector3(0, 1, 0);
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GOLDEN = 2.39996;
// Grille de densité du feuillage (cellules par côté), et part de lumière arrêtée par une épaisseur de feuilles.
const GRID = 40;
const STOP = 0.62;
// D'où vient la lumière : surtout du ciel au-dessus, un peu de face (direction, poids).
const SKY = [[0, 1, 0, 0.3], [0.55, 0.83, 0, 0.13], [-0.55, 0.83, 0, 0.13], [0, 0.8, 0.6, 0.18], [0.45, 0.55, 0.7, 0.07], [-0.45, 0.55, 0.7, 0.07], [0, 0.12, 0.99, 0.12]];
// Tronçons d'une branche courbe.
const BENDS = 6;
// Demi-largeur de la plus large des feuilles (part de sa longueur).
const WIDEST = 0.42;
// Points de dessin par point de la toile, dans chaque sens.
const FINE = 2;

const ball = (rng) => {
  const y = rng() * 2 - 1;
  const a = rng() * Math.PI * 2;
  const r = Math.sqrt(1 - y * y);
  return v3(Math.cos(a) * r, y, Math.sin(a) * r);
};

/** Le contour d'un rameau : son rayon (m) dans la direction a, jamais rond. */
function outline(rng, { wide, high }) {
  const waves = [2, 3, 5, 8].map((k) => [k, rng() * 6.28, (0.12 + rng() * 0.16) / Math.sqrt(k)]);
  return (a) => {
    const bump = waves.reduce((sum, [k, turn, size]) => sum + size * Math.sin(k * a + turn), 1);
    return bump * 0.5 / Math.hypot(Math.cos(a) / wide, Math.sin(a) / high);
  };
}

/** Les touffes du rameau : { at, r }, réparties dans son contour, la plus proche du bord la plus petite. */
function tuftsOf(rng, o) {
  const edge = outline(rng, o);
  return Array.from({ length: o.tufts }, (_, i) => {
    const a = i * GOLDEN + rng() * 0.8;
    const far = Math.sqrt((i + 0.4) / o.tufts);
    const r = o.tuft * (1.15 - 0.45 * far) * (0.8 + rng() * 0.4);
    const reach = Math.max(0, edge(a) - r * 0.8) * far;
    return { at: v3(Math.cos(a) * reach, Math.sin(a) * reach, (0.5 - far * 0.55 + (rng() - 0.5) * 0.5) * o.deep), r };
  });
}

/** Les feuilles d'une pousse, du milieu au bout : { at, dir, side, face, long }. */
function leavesOf(rng, foot, tip, o) {
  const along = tip.clone().sub(foot);
  const dir = along.clone().normalize();
  const side = v3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? v3(1, 0, 0) : UP).normalize();
  const other = v3().crossVectors(dir, side);
  return Array.from({ length: o.leaves }, (_, k) => {
    const t = 0.25 + 0.75 * Math.sqrt((k + rng()) / o.leaves);
    const a = k * GOLDEN + rng();
    const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
    const d = dir.clone().multiplyScalar(0.35 + 0.5 * t).add(out).addScaledVector(UP, -o.droop * (0.5 + rng())).normalize();
    const face = UP.clone().addScaledVector(ball(rng), o.ruffle).addScaledVector(v3(0, 0, 1), 0.3);
    face.addScaledVector(d, -face.dot(d)).normalize();
    return { at: foot.clone().addScaledVector(along, t), dir: d, face, side: v3().crossVectors(d, face), long: o.leaf * (0.7 + rng() * 0.55), tone: rng(), fold: 0.25 + rng() * 0.3 };
  });
}

/** Densité du feuillage en chaque point, et la lumière qui en reste dans une direction. */
function shadeGrid(leaves, o) {
  const cells = new Float32Array(GRID ** 3);
  const size = Math.max(o.wide, o.high) * 1.15;
  const at = (v) => Math.floor((v / size + 0.5) * GRID);
  const index = (p) => {
    const [x, y, z] = [at(p.x), at(p.y), at(p.z)];
    return Math.min(x, y, z) < 0 || Math.max(x, y, z) >= GRID ? -1 : (z * GRID + y) * GRID + x;
  };
  const cell = size / GRID;
  for (const l of leaves) {
    const i = index(l.at.clone().addScaledVector(l.dir, l.long * 0.5));
    if (i >= 0) cells[i] += (l.long * l.long * o.slim * 0.7) / cell ** 2;
  }
  return (from, [x, y, z]) => {
    const p = from.clone();
    const step = v3(x, y, z).normalize().multiplyScalar(cell);
    p.addScaledVector(step, 1.2);
    let thick = 0;
    for (let i = index(p); i >= 0; i = index(p.add(step))) thick += cells[i];
    return Math.exp(-STOP * thick);
  };
}

/** Une feuille en points d'écran : { x, y, z } par (t, u), ou null si elle est vue par la tranche. */
function projected(l, px, [cx, cy]) {
  const [ax, ay] = [l.dir.x * l.long * px, -l.dir.y * l.long * px];
  const [bx, by] = [l.side.x * l.long * px, -l.side.y * l.long * px];
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 0.12 * (l.long * px) ** 2) return null;
  return { x: cx + l.at.x * px, y: cy - l.at.y * px, ax, ay, bx, by, det, z: l.at.z, zt: l.dir.z * l.long, zu: l.side.z * l.long };
}

/** L'image fine d'une case de w × h points, large de o.span m. */
function canvas(T, [w, h], o) {
  const k = FINE * T.scale;
  return { w: w * k, h: h * k, depth: new Float32Array(w * h * k * k).fill(-Infinity), px: new Float32Array(w * h * k * k * 4), scale: (w * k) / o.span, middle: [(w * k) / 2, (h * k) / 2] };
}

/** Écrit un point (couleur c) s'il passe devant. */
function put(out, i, z, c) {
  if (z <= out.depth[i]) return;
  out.depth[i] = z;
  out.px.set([c[0], c[1], c[2], 1], i * 4);
}

/** Dessine une feuille : contour shape(t), deux moitiés pliées sur la nervure, éclairée par light. */
function drawLeaf(out, l, { shape, light, tones }) {
  const q = projected(l, out.scale, out.middle);
  if (!q) return;
  const [w, h] = [Math.abs(q.bx) * WIDEST, Math.abs(q.by) * WIDEST];
  const [x0, x1] = [Math.min(q.x, q.x + q.ax) - w, Math.max(q.x, q.x + q.ax) + w];
  const [y0, y1] = [Math.min(q.y, q.y + q.ay) - h, Math.max(q.y, q.y + q.ay) + h];
  const seesTop = l.face.z > 0 ? 1 : 0;
  const halves = [-1, 1].map((s) => {
    const n = l.face.clone().addScaledVector(l.side, s * l.fold).normalize();
    return tones(l, { light, up: Math.abs(n.y), gloss: Math.max(0, n.clone().multiplyScalar(seesTop ? 1 : -1).dot(v3(0, 0.75, 0.66))), seesTop });
  });
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(out.h - 1, y1); y++) {
    for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(out.w - 1, x1); x++) {
      const [dx, dy] = [x + 0.5 - q.x, y + 0.5 - q.y];
      const t = (dx * q.by - dy * q.bx) / q.det;
      const u = (dy * q.ax - dx * q.ay) / q.det;
      if (t < 0 || t > 1 || Math.abs(u) > shape(t)) continue;
      const rib = Math.abs(u) < 0.022 ? 1.22 : 1 - 0.1 * Math.abs(Math.sin((t * 9 + Math.abs(u) * 6) * Math.PI)) ** 6;
      put(out, y * out.w + x, q.z + t * q.zt + u * q.zu, halves[u < 0 ? 0 : 1].map((v) => v * rib));
    }
  }
}

/** Un bout de bois de a à b (rayons ra, rb), arrondi par son ombre. */
function drawTwig(out, a, b, { ra, rb, wood }) {
  const [px, [cx, cy]] = [out.scale, out.middle];
  const [ax, ay, bx, by] = [cx + a.x * px, cy - a.y * px, cx + b.x * px, cy - b.y * px];
  const pad = Math.max(ra, rb) * px + 1;
  const L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
  for (let y = Math.max(0, Math.floor(Math.min(ay, by) - pad)); y <= Math.min(out.h - 1, Math.max(ay, by) + pad); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - pad)); x <= Math.min(out.w - 1, Math.max(ax, bx) + pad); x++) {
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2));
      const side = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) / ((ra + (rb - ra) * t) * px);
      if (side > 1) continue;
      const v = (1 - 0.55 * side) * (0.8 + 0.4 * Math.sin(x * 0.9 + y * 0.37) ** 2);
      put(out, y * out.w + x, a.z + (b.z - a.z) * t, wood.map((c) => c * v));
    }
  }
}

/** Une branche courbe du pied root au point at : elle monte, puis s'ouvre ; rend ses points. */
function curve(root, at, o) {
  const bend = root.clone().lerp(at, 0.5).add(v3(-at.x * 0.28, 0.1 * o.high, -0.15 * o.deep));
  return Array.from({ length: BENDS + 1 }, (_, i) => {
    const t = i / BENDS;
    return root.clone().multiplyScalar((1 - t) ** 2).addScaledVector(bend, 2 * t * (1 - t)).addScaledVector(at, t * t);
  });
}

/** Le bois du rameau : quelques branches maîtresses depuis le pied, d'où partent celles des autres touffes. */
function drawWood(out, tufts, o) {
  const root = v3(0, -o.high * 0.42, -o.deep * 0.6);
  const mains = tufts.slice(-o.mains).map(({ at }) => curve(root, at, o));
  for (const way of mains) way.slice(1).forEach((p, i) => drawTwig(out, way[i], p, { ra: o.stem * (1 - 0.7 * (i / BENDS)), rb: o.stem * (1 - 0.7 * ((i + 1) / BENDS)), wood: o.wood }));
  for (const { at, tips } of tufts) {
    const from = mains.flat().filter((p) => p.y < at.y + 0.05).sort((p, q) => p.distanceToSquared(at) - q.distanceToSquared(at))[0] ?? root;
    drawTwig(out, from, at, { ra: o.stem * 0.4, rb: o.stem * 0.28, wood: o.wood });
    for (const tip of tips) drawTwig(out, at, tip, { ra: o.stem * 0.25, rb: o.stem * 0.12, wood: o.wood });
  }
}

/** Couleur (relative, linéaire) d'une moitié de feuille : sombre et bleutée dans l'ombre, pâle et luisante au soleil. */
const TONES = (l, { light, up, gloss, seesTop }) => {
  const lit = light * (0.45 + 0.55 * up);
  const own = 0.8 + 0.4 * l.tone;
  const through = seesTop ? 0 : lit * 0.55;
  const shine = 0.34 * gloss ** 14 * light;
  const v = (0.1 + 1.25 * lit * (seesTop ? 1 : 0.62)) * own;
  return [v * (0.84 + 0.2 * lit + 0.12 * (l.tone - 0.5)) + through * 0.75 + shine, v + through + shine, v * (0.94 - 0.2 * lit) + through * 0.12 + shine];
};

/** Un rameau feuillu dans la case [x, y, w, h] de la toile ; o : ses mesures (m), voir RAMEAUX (atlas.mjs). */
export function bough(T, [x, y, w, h], seed, o) {
  const rng = mulberry32(seed);
  const tufts = tuftsOf(rng, o).map((tuft) => {
    const tips = Array.from({ length: o.shoots }, () => {
      const dir = ball(rng).add(tuft.at.clone().setLength(0.5)).add(v3(0, o.rise, 0.25)).normalize();
      return tuft.at.clone().addScaledVector(dir, tuft.r * (0.65 + rng() * 0.5));
    });
    return { ...tuft, tips };
  });
  const leaves = tufts.flatMap(({ at, tips }) => tips.flatMap((tip) => leavesOf(rng, at, tip, o)));
  const through = shadeGrid(leaves, o);
  const out = canvas(T, [w, h], o);
  drawWood(out, tufts, o);
  for (const l of leaves) {
    const from = l.at.clone().addScaledVector(l.dir, l.long * 0.5);
    drawLeaf(out, l, { shape: o.shape, tones: TONES, light: SKY.reduce((sum, [a, b, c, part]) => sum + part * through(from, [a, b, c]), 0) });
  }
  T.cell(x, y, w, h);
  lay(T, [x, y], out);
}

/** Une brindille nue et ses filles, une de chaque côté tour à tour, de plus en plus courtes vers le bout. */
function sprig(out, rng, at, o) {
  const { dir, long, thick, level } = o;
  const bends = o.nodes[level];
  const tone = (0.8 + 0.4 * rng()) * (0.85 + 0.2 * level);
  let from = at.clone();
  const d = dir.clone();
  for (let i = 0; i < bends; i++) {
    d.addScaledVector(ball(rng), 0.13).addScaledVector(UP, 0.05).normalize();
    const to = from.clone().addScaledVector(d, long / bends);
    const [ra, rb] = [i, i + 1].map((k) => Math.max(o.least, thick * (1 - 0.8 * (k / bends))));
    drawTwig(out, from, to, { ra, rb, wood: o.wood.map((c) => c * tone) });
    if (level + 1 < o.nodes.length && i < bends - 1 && (level || i)) {
      const side = v3(d.y, -d.x, 0).multiplyScalar(i % 2 ? 1 : -1).addScaledVector(ball(rng), 0.45);
      const left = 1 - i / bends;
      sprig(out, rng, to, { ...o, dir: d.clone().addScaledVector(side, 0.7 + rng() * 0.5).normalize(), long: long * (0.18 + 0.34 * left) * (0.75 + rng() * 0.5), thick: rb * 0.6, level: level + 1 });
    }
    from = to;
  }
}

/** Les rameaux nus de l'hiver : un éventail de brindilles fines depuis le bas de la case. */
export function brushwood(T, [x, y, w, h], seed, o) {
  const rng = mulberry32(seed);
  const out = canvas(T, [w, h], o);
  for (let i = 0; i < o.mains; i++) {
    const a = ((i + 0.5) / o.mains - 0.5) * o.open + (rng() - 0.5) * 0.25;
    sprig(out, rng, v3((rng() - 0.5) * 0.12, -o.high * 0.5, 0), { ...o, dir: v3(Math.sin(a), Math.cos(a), (rng() - 0.5) * 0.7).normalize(), long: o.long * (1 - 0.18 * Math.abs(a)) * (0.8 + rng() * 0.3), thick: o.stem, level: 0 });
  }
  T.cell(x, y, w, h);
  lay(T, [x, y], out);
}

/** Pose l'image fine sur la toile, réduite. */
function lay(T, [x, y], out) {
  const s = T.scale;
  for (let j = 0; j < out.h / FINE; j++) {
    for (let i = 0; i < out.w / FINE; i++) {
      const c = [0, 0, 0, 0];
      for (let b = 0; b < FINE; b++) for (let a = 0; a < FINE; a++) for (let n = 0; n < 4; n++) c[n] += out.px[((j * FINE + b) * out.w + i * FINE + a) * 4 + n] / FINE ** 2;
      const [X, Y] = [x * s + i, y * s + j];
      const e = T.edge(X, Y);
      T.px.set(c.map((v) => v * e), (Y * T.w + X) * 4);
    }
  }
}

/** Contours de feuille (demi-largeur, en part de la longueur, à t du pied à la pointe). */
export const LEAF = {
  // (chêne : large vers le bout, des lobes ronds, un pied étroit)
  oak: (t) => (t < 0.06 ? 0.02 : 0.31 * Math.sin(Math.min(1, (t - 0.04) / 0.96) ** 1.25 * Math.PI) ** 0.62 * (0.8 + 0.24 * Math.cos((t * 4.6 - 0.35) * 2 * Math.PI))),
  // (hêtre, tilleul, noisetier : ovale, à peine pointue)
  oval: (t) => (t < 0.08 ? 0.02 : 0.36 * Math.sin(((t - 0.06) / 0.94) ** 0.82 * Math.PI) ** 0.8),
  // (aubépine, ronce, bouleau : petite, dentée)
  small: (t) => (t < 0.12 ? 0.025 : 0.4 * Math.sin(((t - 0.1) / 0.9) ** 0.75 * Math.PI) ** 0.75 * (0.9 + 0.12 * Math.cos(t * 44))),
};
