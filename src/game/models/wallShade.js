// L'ombre douce des bâtiments, cuite une fois dans leurs sommets : sous les avant-toits et les auvents, autour des
// fenêtres, dans leur embrasure, sous les appuis et au pied des murs. Avec elle, les endroits où l'eau coule (sous les
// appuis, sous la gouttière). Attribut wallShade lu par facadeShader.js : x, la part de ciel cachée ; y, les coulures ;
// z, 1 pour une planche dressée (le fil du bois). Tout se calcule sur le plan du bâtiment : aucun rayon, quelques
// millisecondes au chargement.
//
// Repère du bâtiment : murs centrés, largeur w (x), profondeur d (z), hauteur h, faîte le long de x à h + roofH.

import * as THREE from 'three';

import { cutFaces } from './wallCuts.js';

const HALF_WALL = 0.1; // (m) : la moitié de l'épaisseur des murs
// Ce qui éclaire un mur à l'ombre : le ciel, caché par ce qui dépasse, et la cour, toujours vue.
const YARD_LIGHT = 0.26;
const FOOT = { dark: 0.34, reach: 0.16 }; // (m) : la terre au pied ne renvoie presque rien
const RECESS = { deep: 0.34, edge: 0.84, reach: 0.2 }; // l'embrasure d'une fenêtre, en haut et en bas
const SOFFIT = 0.5; // le dessous d'un avant-toit
// Où couper : à ces distances (m) d'un bord, là où l'ombre change vite.
const NEAR = [0.05, 0.2];
const UNDER_EAVE = [0.06, 0.2, 0.45, 0.95];
const UNDER_CANOPY = [0.12, 0.45, 1.1];
const FOOT_LINES = [0.1, 0.28, 0.6];
const GABLE_STEPS = 6;
const MIN_GAP = 0.045; // (m) : deux lignes plus proches n'en font qu'une
const NO_LINES = { u: [], y: [] };
// Coulures : partout un peu, sous la gouttière, et surtout sous le bout des appuis.
const RUN = { long: 0.95, wide: 0.13, eave: 0.55, base: 0.2, middle: 0.55 };

/** La part de ciel qui reste sous un bord qui avance de out, à down (m) dessous. */
const skyUnder = (down, out) => (down <= 0 ? 0 : down / Math.hypot(down, out));

const isSide = (o, face) => o.axis === face.axis && o.sign === face.sign;
const halfOf = (plan, axis) => (axis === 2 ? plan.d : plan.w) / 2;

/** Hauteur du dessous du toit au ras de ce mur. */
function eaveOver(plan, face, u) {
  const slope = plan.roofH / (plan.d / 2);
  if (face.axis === 2) return plan.h - slope * plan.overhang;
  return plan.h + plan.roofH - Math.abs(u) * slope;
}

/** Contre un encadrement ou des volets (rien à l'intérieur), et sous l'appui, qui avance bien plus. */
function besides(o, u, y) {
  const side = Math.hypot(Math.max(o.u0 - u, u - o.u1, 0), Math.max(y - o.y1, 0));
  let open = 1 - 0.42 * (1 - skyUnder(side + 0.004, o.out));
  if (y >= o.y0) return open;
  const down = o.y0 - y;
  const beyond = Math.max(o.sill.u0 - u, u - o.sill.u1, 0);
  open = 1 - 0.75 * (1 - skyUnder(down, o.sill.out)) * Math.exp(-((beyond / (0.12 + down * 0.5)) ** 2));
  return open;
}

/** Sous l'auvent d'une porte. */
function underCanopy(c, u, y) {
  if (y > c.y) return 1;
  const beyond = Math.max(Math.abs(u - c.u) - c.w / 2, 0);
  return 1 - (1 - YARD_LIGHT) * (1 - skyUnder(c.y - y, c.out)) * Math.exp(-((beyond / 0.4) ** 2));
}

/** L'ouverture dont l'embrasure contient ce point, s'il y en a une. */
const openingAround = (plan, [x, y, z]) => plan.openings.find((o) => {
  const [u, deep] = o.axis === 2 ? [x, z] : [z, x];
  const inWall = deep * o.sign - halfOf(plan, o.axis);
  return o.hole && inWall < HALF_WALL - 0.005 && inWall > -HALF_WALL && u > o.hole.u0 - 0.01 && u < o.hole.u1 + 0.01 && y > o.hole.y0 - 0.01 && y < o.hole.y1 + 0.01;
});

/** La part de lumière d'ambiance qui atteint le point p, sur une face dressée ou un rebord. */
function openness(plan, face, p) {
  const o = openingAround(plan, p);
  if (o) return RECESS.deep + (RECESS.edge - RECESS.deep) * skyUnder(o.hole.y1 - p[1], RECESS.reach);
  const u = p[face.axis === 0 ? 2 : 0];
  const y = p[1];
  const beyond = Math.max(0, face.at * face.sign - halfOf(plan, face.axis));
  const down = eaveOver(plan, face, u) - y;
  // (les rives, les gouttières et la cheminée voient le ciel)
  if (beyond > plan.overhang * 0.6 || down < -0.02) return 1;
  let open = YARD_LIGHT + (1 - YARD_LIGHT) * skyUnder(down, plan.overhang - beyond);
  open *= 1 - FOOT.dark * Math.exp(-Math.max(0, y) / FOOT.reach);
  // (l'encadrement et les volets eux-mêmes dépassent du mur : ils ne sont pas dans leur propre ombre)
  const isProud = (q) => beyond > HALF_WALL + 0.01 && u > q.u0 && u < q.u1 && y > q.y0 && y < q.y1;
  for (const q of plan.openings) if (isSide(q, face) && !isProud(q)) open *= besides(q, u, y);
  for (const c of plan.canopies) if (isSide(c, face)) open *= underCanopy(c, u, y);
  return open;
}

/** Où l'eau coule : sous la gouttière, et sous les appuis, surtout à leurs bouts. */
function runs(plan, face, u, y) {
  let run = RUN.base + RUN.eave * Math.exp(-Math.max(0, eaveOver(plan, face, u) - y) / 0.5);
  for (const o of plan.openings) {
    if (!isSide(o, face) || y > o.y0) continue;
    const { u0, u1 } = o.sill;
    const end = Math.min(Math.abs(u - u0), Math.abs(u - u1));
    const under = u > u0 && u < u1 ? RUN.middle : 0;
    run += Math.max(under, Math.exp(-((end / RUN.wide) ** 2))) * Math.exp(-(o.y0 - y) / RUN.long);
  }
  return Math.min(1, run);
}

/** Une ouverture posée sur le mur, sans embrasure (fenêtre d'écurie) : at, son milieu ; dir : le côté qu'elle regarde. */
export function flatOpening({ at, dir, alongX = true, w, h }) {
  const u = alongX ? at[0] : at[2];
  const [u0, u1] = [u - w / 2, u + w / 2];
  return { axis: alongX ? 2 : 0, sign: dir, out: 0.05, u0, u1, y0: at[1] - h / 2, y1: at[1] + h / 2, sill: { u0, u1, out: 0.05 } };
}

/** Les lignes où couper un côté : le tour des ouvertures, l'avant-toit, le pied du mur, l'auvent. */
function linesFor(plan, face) {
  const [u, y] = [new Set(), new Set(FOOT_LINES)];
  const eave = plan.h - (face.axis === 2 ? (plan.roofH / (plan.d / 2)) * plan.overhang : 0);
  for (const down of UNDER_EAVE) y.add(eave - down);
  for (const o of plan.openings.filter((q) => isSide(q, face))) {
    for (const k of [0, ...NEAR]) {
      for (const at of [o.u0 - k, o.u1 + k]) u.add(at);
      for (const at of [o.y1 + k, o.y0 - k]) y.add(at);
    }
    for (const k of [-RUN.wide, 0, RUN.wide]) for (const at of [o.sill.u0 + k, o.sill.u1 + k]) u.add(at);
    if (!o.hole) continue;
    for (const at of [o.hole.u0, o.hole.u1]) u.add(at);
    for (const at of [o.hole.y0, o.hole.y1]) y.add(at);
  }
  for (const c of plan.canopies.filter((q) => isSide(q, face))) {
    for (const s of [-1, 1]) for (const k of [0, 0.3]) u.add(c.u + s * (c.w / 2 + k));
    for (const k of UNDER_CANOPY) y.add(c.y - k);
  }
  // (le pignon suit la pente du toit)
  if (face.axis === 0) for (let i = 1; i < GABLE_STEPS; i++) u.add((i / GABLE_STEPS - 0.5) * plan.d);
  const isEdge = (v) => plan.openings.some(({ hole }) => hole && [hole.u0, hole.u1, hole.y0, hole.y1].includes(v));
  const sorted = (set) => [...set].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > MIN_GAP || isEdge(v));
  return { u: sorted(u), y: sorted(y) };
}

/** Peint l'ombre et les coulures d'une forme déjà coupée (grain : planches dressées). */
function paint({ geometry, grain }, plan) {
  const { position: p, normal: n } = geometry.attributes;
  const data = new Uint8Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)];
    const at = [p.getX(i), p.getY(i), p.getZ(i)];
    const axis = Math.abs(nx) > Math.abs(nz) ? 0 : 2;
    const face = { axis, sign: (axis === 0 ? nx : nz) < 0 ? -1 : 1, at: at[axis] };
    const open = ny < -0.5 ? SOFFIT : openness(plan, face, at);
    const run = Math.abs(ny) < 0.5 ? runs(plan, face, at[axis === 0 ? 2 : 0], at[1]) : 0;
    data.set([(1 - Math.min(1, open)) * 255, run * 255, grain[i] * 255, 255], i * 4);
  }
  geometry.setAttribute('wallShade', new THREE.BufferAttribute(data, 4, true));
}

/** Le plan complété, avec les lignes de chaque côté et les trous des fenêtres. */
function prepare(plan) {
  const whole = { openings: [], canopies: [], ...plan };
  const cache = new Map();
  const linesOf = (face) => {
    if (face.at * face.sign < halfOf(whole, face.axis) - 0.02) return NO_LINES; // (vers le dedans : personne ne la voit)
    const key = `${face.axis}${face.sign}`;
    if (!cache.has(key)) cache.set(key, linesFor(whole, face));
    return cache.get(key);
  };
  const isHole = (face, u, y) => face.at * face.sign > halfOf(whole, face.axis)
    && whole.openings.some(({ hole, ...o }) => hole && isSide(o, face) && u > hole.u0 && u < hole.u1 && y > hole.y0 && y < hole.y1);
  return { whole, linesOf, isHole };
}

/**
 * Cuit l'ombre de tous les maillages fusionnés de roots (groupes du repère du bâtiment, déplacés au plus) dont la matière
 * la lit (userData.isShaded). plan : { w, d, h, roofH, overhang, openings, canopies } ; walls : les matières de mur, à
 * percer là où il y a une fenêtre.
 */
export function shadeWalls(roots, plan, walls = []) {
  const { whole, linesOf, isHole } = prepare(plan);
  for (const root of roots) {
    const { x, y, z } = root.position;
    root.traverse((o) => {
      const isWall = walls.includes(o.material);
      if (!o.isMesh || o.isInstancedMesh || o.geometry.index || !(isWall || o.material.userData.isShaded)) return;
      const cut = cutFaces(o.geometry.translate(x, y, z), linesOf, isWall ? isHole : undefined);
      o.geometry.dispose();
      paint(cut, whole);
      o.geometry = cut.geometry.translate(-x, -y, -z);
    });
  }
}
