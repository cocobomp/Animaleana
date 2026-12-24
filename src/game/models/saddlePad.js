// Le tapis porté sous la selle : un tissu d'un seul tenant posé sur le dos, qui descend de chaque côté derrière le
// quartier et en dépasse de quelques centimètres. Coins arrondis, matelassé dans le sens du cheval, bord gansé. Son contour
// vient de la selle (longueur du siège, avancée des quartiers) et de la taille du cheval : du poney au cheval de trait.

import * as THREE from 'three';

import { rayHit, sdfNormal } from './sdf.js';
import { flapOutline } from './tackModels.js';

/** Où commencent les quartiers, depuis l'échine (rad), et leur milieu devant le creux du siège (part de sa longueur). */
export const FLAP = { from: 0.5, ahead: 0.1 };
/** Ce qui dépasse, pour un cheval de 1,5 m de corps (m) ; slant : le bord arrière avance un peu vers le bas. */
const OVER = { back: 0.035, front: 0.04, flap: 0.045, below: 0.03, slant: 0.07 };
const CORNER = 0.09; // (m) : rayon des coins
/** Selle western : ses jupes n'ont pas le contour d'un quartier ([longueur, bord arrière, bord avant], voir SADDLE_STYLES). */
const SKIRT_FROM = 0.24;
/** Le bord avant, écarté d'autant en plus (m) : l'épaule qui avance passe dessous ; et l'ourlet, sur la robe. */
const SHOULDER_ROOM = 0.006;
const HEM = 0.002;
/** Un carreau du matelassé (m) : des losanges d'environ 6 cm. */
const TILE = 0.088;
/** Rangées de l'échine au début du coin, puis dans le coin ; points le long du cheval. */
export const PAD_GRID = { rows: 7, corner: 5, along: 11 };

const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/** Ce qu'il y a dessus, selon la selle (m) : jusqu'où descendent ses quartiers, et leurs bords arrière et avant. */
function above(st, { k, R }) {
  const [back, front] = [-st.len * 0.55 * k, st.len * 0.45 * k];
  if (st.western) {
    const [length, skirtBack, skirtFront] = st.western.skirt;
    return { depth: SKIRT_FROM * R + length * k, back: Math.min(back, skirtBack * k), front, low: skirtFront * k };
  }
  const widest = Math.max(...[0.6, 0.7, 0.8].map((v) => flapOutline(st, k)(v)[1]));
  return { depth: FLAP.from * R + st.flap[0] * k, back, front, low: st.len * FLAP.ahead * k + widest };
}

/**
 * Le contour d'un pan à plat : { depth, corner, sides(d) → [arrière, avant] }. d : mètres depuis l'échine, le long du
 * flanc ; les bords en mètres depuis le creux du siège. k : l'échelle de la selle ; R : le rayon du corps ; inset : en
 * retrait du bord (un deuxième galon).
 */
export function padOutline(st, { k, R, inset = 0 }) {
  const saddle = above(st, { k, R });
  const depth = saddle.depth + OVER.below * k - inset;
  const back = saddle.back - OVER.back * k + inset;
  const front = saddle.front + OVER.front * k - inset;
  const low = Math.max(front, saddle.low + OVER.flap * k - inset);
  const r = CORNER * k;
  return {
    depth,
    corner: r,
    sides: (d) => {
      const f = smooth(Math.min(1, d / depth));
      const near = Math.max(0, d - depth + r);
      const cut = r - Math.sqrt(Math.max(0, r * r - near * near));
      return [mix(back, back + OVER.slant * k, f) + cut, mix(front, low, f) - cut];
    },
  };
}

/** Distances à l'échine des rangées, d'un bord à l'autre du tapis (négatives à droite) : serrées dans les coins. */
function rowsOf({ depth, corner }) {
  const half = [];
  for (let i = 0; i < PAD_GRID.rows; i++) half.push(((depth - corner) * i) / PAD_GRID.rows);
  for (let i = 0; i <= PAD_GRID.corner; i++) half.push(depth - corner + corner * Math.sin((Math.PI / 2) * (i / PAD_GRID.corner)));
  return [...half.slice(1).reverse().map((d) => -d), ...half];
}

/** Les points du tapis posés sur ce cheval, rangée par rangée (repère de body) : { p, n } ; n : ce qui s'écarte de la robe. */
function pointsOn(model, outline) {
  const { torso } = model.sdf;
  const { L, R } = model.dims;
  const from = [0, model.y0 - R * 0.15, 0];
  return rowsOf(outline).map((d) => {
    const [z0, z1] = outline.sides(Math.abs(d));
    return Array.from({ length: PAD_GRID.along }, (_, i) => {
      from[2] = -L * 0.05 + mix(z0, z1, i / (PAD_GRID.along - 1));
      const p = rayHit(torso, from, [Math.sin(d / R), Math.cos(d / R), 0], 1.5);
      return { p, n: sdfNormal(torso, p, 0.004) };
    });
  });
}

/** Un point écarté de la robe ; le bord avant un peu plus. */
const lifted = ({ p, n }, i, out) => p.clone().addScaledVector(n, i === PAD_GRID.along - 1 ? out + SHOULDER_ROOM : out);

/** Le tour du tapis : les deux bords du cheval, et le bas de chaque pan. */
function edgeOf(rows, out) {
  const last = PAD_GRID.along - 1;
  const at = (j, i) => lifted(rows.at(j)[i], i, out);
  const inner = Array.from({ length: last - 1 }, (_, i) => i + 1);
  const back = rows.map((_, j) => at(j, 0));
  const front = rows.map((_, j) => at(j, last)).reverse();
  return [...back, ...inner.map((i) => at(-1, i)), ...front, ...inner.reverse().map((i) => at(0, i))];
}

/** Longueur (m) de chaque rangée depuis la première, au milieu du tapis : le matelassé ne s'étire pas sur le flanc. */
function lengths(rows) {
  const middle = Math.floor(PAD_GRID.along / 2);
  const sum = [0];
  for (let i = 1; i < rows.length; i++) sum.push(sum[i - 1] + rows[i][middle].p.distanceTo(rows[i - 1][middle].p));
  return sum;
}

/**
 * Le tissu : { geometry, edge } ; edge : les points de son bord, pour le passepoil. out : son épaisseur (m) ; un rang de
 * plus tout autour redescend sur la robe (l'ourlet : on ne voit pas dessous). repeat : la répétition de sa matière.
 */
export function padSheet(model, outline, { out, repeat }) {
  const rows = pointsOn(model, outline);
  const down = lengths(rows);
  const [pos, uv, idx] = [[], [], []];
  const wide = PAD_GRID.along + 2;
  const inside = (i, n) => Math.min(n - 1, Math.max(0, i - 1));
  for (let j = 0; j < rows.length + 2; j++) {
    for (let i = 0; i < wide; i++) {
      const [row, col] = [inside(j, rows.length), inside(i, PAD_GRID.along)];
      const isHem = row !== j - 1 || col !== i - 1;
      const p = lifted(rows[row][col], col, isHem ? HEM : out);
      pos.push(p.x, p.y, p.z);
      uv.push(p.z / TILE / repeat[0], (down[row] - down.at(-1) / 2) / TILE / repeat[1]);
      if (!j || !i) continue;
      const a = j * wide + i;
      const b = a - wide;
      idx.push(b - 1, b, a - 1, b, a, a - 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return { geometry, edge: edgeOf(rows, out) };
}

/** Le bord d'un contour (un galon en retrait), sans son tissu. */
export const padEdge = (model, outline, out) => edgeOf(pointsOn(model, outline), out);
