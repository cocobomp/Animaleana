// Cordelette portée par un cheval (src/sim/gear.js, neckRope) : une corde autour de la base de l'encolure, pour monter
// sans filet.
//
// La robe au repos est coupée par un plan en travers de l'encolure, juste devant le garrot ; la corde est posée autour
// de cette coupe (tendue : elle ne rentre pas dans les creux), un peu décollée sous l'encolure, là où elle pend. Chaque
// anneau de la corde prend les os de la peau qu'il longe : elle suit l'encolure qui se baisse et les épaules.
// En selle, le dessus de la boucle quitte l'encolure et passe par les deux mains (heldRope.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ropeKnot, ropeTube } from './rope.js';
import { rayHit } from './sdf.js';

/** Rayon de la corde (m), et son écart à la peau : le long de l'encolure, puis en plus sous elle, où elle pend. */
export const ROPE_R = 0.0098;
const GAP = 0.004;
const HANG = 0.026;
/** Où elle passe, du garrot (0) à la nuque (1). */
const PLACE = 0.235;
/** Anneaux de la boucle, et angle (au-dessus de l'horizontale) où les mains la soulèvent. */
const RINGS = 72;
const LIFT_FROM = (28 * Math.PI) / 180;
/** Côtés du tube. */
export const RADIAL = 8;
/** Bouts de corde sous le nœud (m). */
const TAIL = 0.085;
/** La peau plus loin que cela (m) du milieu de l'encolure n'est pas l'encolure. */
const REACH = 0.6;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Position d'un os au repos (repère de la robe). */
function restOf(skeleton, name) {
  const i = skeleton.bones.findIndex((b) => b.name === name);
  return i < 0 ? null : V().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert());
}

/** Os d'un sommet de la robe, ajoutés à into (os → poids). */
function addBones(geo, i, share, into) {
  const { skinIndex, skinWeight } = geo.attributes;
  for (let k = 0; k < 4; k++) {
    const w = skinWeight.getComponent(i, k) * share;
    if (w > 0) into.set(skinIndex.getComponent(i, k), (into.get(skinIndex.getComponent(i, k)) ?? 0) + w);
  }
}

/** Bord de la robe dans le plan (C ; x de côté, up vers la crinière) : [{ x, y, bones }]. */
export function cutCoat(geo, { C, up, axis }) {
  const pos = geo.attributes.position;
  const idx = geo.index.array;
  const end = geo.userData.locks?.from ?? idx.length; // (la peau seule, sans les mèches du contour)
  const side = new Float32Array(pos.count);
  const p = V();
  for (let i = 0; i < pos.count; i++) side[i] = p.fromBufferAttribute(pos, i).sub(C).dot(axis);
  const seen = new Set();
  const out = [];
  const q = V();
  for (let t = 0; t < end; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = Math.min(idx[t + e], idx[t + ((e + 1) % 3)]);
      const b = Math.max(idx[t + e], idx[t + ((e + 1) % 3)]);
      if (side[a] > 0 === side[b] > 0 || seen.has(a * pos.count + b)) continue;
      seen.add(a * pos.count + b);
      const f = side[a] / (side[a] - side[b]);
      p.fromBufferAttribute(pos, a).lerp(q.fromBufferAttribute(pos, b), f).sub(C);
      if (p.length() > REACH) continue;
      const bones = new Map();
      addBones(geo, a, 1 - f, bones);
      addBones(geo, b, f, bones);
      out.push({ x: p.x, y: p.dot(up), bones });
    }
  }
  return out;
}

/** Enveloppe convexe des points (dans le sens inverse des aiguilles d'une montre). */
export function hullOf(points) {
  const s = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const turn = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list) => {
    const h = [];
    for (const p of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(s), ...half(s.reverse())];
}

/** Distance du bord de l'enveloppe depuis (0, y0), dans la direction de l'angle a. */
export function hullRadius(hull, y0, a) {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let best = 0;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i];
    const q = hull[(i + 1) % hull.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const det = ex * dy - ey * dx;
    if (Math.abs(det) < 1e-12) continue;
    const s = (dx * (p.y - y0) - dy * p.x) / det;
    if (s < -1e-9 || s > 1 + 1e-9) continue;
    best = Math.max(best, (p.x + ex * s) * dx + (p.y + ey * s - y0) * dy);
  }
  return best;
}

/** Angle de l'anneau i : du côté droit, en descendant sous l'encolure, jusqu'au côté gauche, puis par-dessus. */
const angleOf = (i) => LIFT_FROM - (i / RINGS) * Math.PI * 2;
/** Anneau du côté gauche où finit la partie basse (celle qui reste sur l'encolure en selle). */
const LOW_RINGS = Math.round(((Math.PI + 2 * LIFT_FROM) / (Math.PI * 2)) * RINGS);
const BOTTOM = Math.round(((Math.PI / 2 + LIFT_FROM) / (Math.PI * 2)) * RINGS);

/** Écart de la corde à la peau : elle pend sous l'encolure. */
const outAt = (a) => ROPE_R + GAP + HANG * Math.max(0, -Math.sin(a)) ** 3;

/** Os de la peau près de (x, y) dans la coupe, puis adoucis le long de la boucle : 4 os par anneau, somme 1. */
function ringBones(cut, spots) {
  const raw = spots.map(({ x, y }) => {
    const near = cut.map((c) => ({ c, d: Math.hypot(c.x - x, c.y - y) })).sort((a, b) => a.d - b.d).slice(0, 4);
    const m = new Map();
    for (const { c, d } of near) for (const [b, w] of c.bones) m.set(b, (m.get(b) ?? 0) + w / (d + 0.004));
    const sum = [...m.values()].reduce((s, w) => s + w, 0) || 1;
    for (const [b, w] of m) m.set(b, w / sum);
    return m;
  });
  const n = raw.length;
  return raw.map((_, i) => {
    const m = new Map();
    for (let o = -3; o <= 3; o++) for (const [b, w] of raw[(i + o + n) % n]) m.set(b, (m.get(b) ?? 0) + w * (4 - Math.abs(o)));
    const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0);
    return top.map(([b, w]) => [b, w / sum]);
  });
}

/** La boucle sur un cheval réaliste : { points, normals, bones }, ou null (pas de squelette). */
function loopOnCoat(model) {
  const { skeleton, coatMesh } = model;
  const neck = skeleton && coatMesh && restOf(skeleton, 'Neck');
  const head = neck && restOf(skeleton, 'Head');
  if (!head) return null;
  const axis = V().subVectors(head, neck).setX(0).normalize();
  const up = V(0, axis.z, -axis.y);
  const C = neck.clone().addScaledVector(V().subVectors(head, neck), PLACE).setX(0);
  const cut = cutCoat(coatMesh.geometry, { C, up, axis });
  if (cut.length < 8) return null;
  const hull = hullOf(cut);
  const ys = hull.map((p) => p.y);
  const y0 = (Math.min(...ys) + Math.max(...ys)) / 2;
  const points = [];
  const normals = [];
  const spots = [];
  for (let i = 0; i < RINGS; i++) {
    const a = angleOf(i);
    const rad = hullRadius(hull, y0, a);
    spots.push({ x: rad * Math.cos(a), y: y0 + rad * Math.sin(a) });
    const out = rad + outAt(a);
    normals.push(V(Math.cos(a), 0, 0).addScaledVector(up, Math.sin(a)));
    points.push(C.clone().addScaledVector(up, y0).addScaledVector(normals[i], out));
  }
  return { points, normals, bones: ringBones(cut, spots) };
}

/** La boucle sur une forme approchée (cheval sculpté) : même plan, sans os. */
function loopOnShape(model) {
  const { L, R } = model.dims;
  const C = V(0, model.y0 + R * 0.35, L * 0.34);
  const up = V(0, Math.cos(0.45), -Math.sin(0.45));
  const points = [];
  const normals = [];
  for (let i = 0; i < RINGS; i++) {
    const a = angleOf(i);
    normals.push(V(Math.cos(a), 0, 0).addScaledVector(up, Math.sin(a)));
    points.push(rayHit(model.sdf.torso, C.toArray(), normals[i].toArray(), 1.2).addScaledVector(normals[i], outAt(a)));
  }
  return { points, normals, bones: null };
}

/** Le poitrail devant lequel pendent les bouts : z de la peau la plus en avant à la hauteur y, au milieu. */
export function chestAt(coat, y, zMax) {
  const pos = coat?.geometry.attributes.position;
  let z = -Infinity;
  for (let i = 0; i < (pos?.count ?? 0); i++) {
    if (Math.abs(pos.getX(i)) < 0.05 && Math.abs(pos.getY(i) - y) < 0.03 && pos.getZ(i) < zMax) z = Math.max(z, pos.getZ(i));
  }
  return z;
}

/** Le nœud sous l'encolure et ses deux bouts, posés devant le poitrail. */
function knotPieces(model, at) {
  const knot = ropeKnot(ROPE_R).translate(at.x, at.y - ROPE_R * 0.6, at.z + ROPE_R * 0.8);
  const tails = [1, -1].map((s) => {
    const pts = [];
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      const y = at.y - ROPE_R - TAIL * (s > 0 ? 1 : 0.8) * f;
      const chest = chestAt(model.coatMesh, y, at.z + 0.2) + ROPE_R + GAP;
      pts.push(V(at.x + s * (0.006 + 0.022 * f ** 1.4), y, Math.max(at.z + ROPE_R * 0.8, chest)));
    }
    return ropeTube(pts, { r: ROPE_R * 0.86, radial: 6 });
  });
  return [knot, ...tails];
}

/** Ajoute à geo les os de chaque sommet : bonesOf(i) → [[os, poids]…]. */
export function bindTo(geo, bonesOf) {
  const n = geo.attributes.position.count;
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    bonesOf(i).forEach(([b, w], k) => {
      si[i * 4 + k] = b;
      sw[i * 4 + k] = w;
    });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return geo;
}

/**
 * La cordelette de ce cheval : { geometry, low, ends, knot }. low : longueur de l'index de la partie basse (le reste, le
 * dessus de la boucle, est soulevé par les mains en selle) ; ends : les bouts de la partie basse [droite, gauche],
 * chacun { last, before } (son dernier anneau, et celui d'avant) ; knot : l'anneau du nœud. Un anneau : { vertex, point }
 * (un de ses sommets, pour ses os, et son milieu au repos), voir ropePoint.
 */
export function neckRopeGeometry(model) {
  const ring = loopOnCoat(model) ?? loopOnShape(model);
  const loop = ropeTube(ring.points, { r: ROPE_R, radial: RADIAL, closed: true, normals: ring.normals });
  const W = loop.userData.ring;
  const pieces = knotPieces(model, ring.points[BOTTOM]);
  if (ring.bones) {
    bindTo(loop, (i) => ring.bones[Math.floor(i / W) % RINGS]);
    for (const g of pieces) bindTo(g, () => ring.bones[BOTTOM]);
  }
  // (le dessus de la boucle à la fin de l'index : une longueur à dessiner suffit pour le cacher)
  const lowLoop = LOW_RINGS * RADIAL * 6;
  const geometry = mergeGeometries([loop, ...pieces]);
  const all = [...geometry.index.array];
  const top = all.splice(lowLoop, RINGS * RADIAL * 6 - lowLoop);
  geometry.setIndex([...all, ...top]);
  for (const g of [loop, ...pieces]) g.dispose();
  const at = (i) => ({ vertex: i * W, point: ring.points[i] });
  const ends = [{ last: at(0), before: at(1) }, { last: at(LOW_RINGS), before: at(LOW_RINGS - 1) }];
  return { geometry, low: all.length, ends, knot: at(BOTTOM) };
}

/** Milieu d'un anneau de la corde (ends, knot) dans le monde, dans la pose du moment. */
export function ropePoint(mesh, { vertex, point }, out) {
  out.copy(point);
  if (mesh.isSkinnedMesh) {
    // (updateWorldMatrix ne refait pas cette matrice : au trot, la longe traînait d'une image derrière le nœud)
    mesh.bindMatrixInverse.copy(mesh.matrixWorld).invert();
    mesh.applyBoneTransform(vertex, out);
  }
  return out.applyMatrix4(mesh.matrixWorld);
}
