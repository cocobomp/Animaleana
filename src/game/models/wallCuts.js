// Découpe d'une forme déjà fusionnée (triangles à plat, sans index) le long de lignes horizontales et verticales : un mur
// de deux triangles y gagne les sommets où peindre ses ombres (wallShade.js) et ses trous de fenêtre.

import * as THREE from 'three';

const FACING = 0.9; // (une face tournée vers un axe)
const FLAT = 0.999; // (les trois normales d'un triangle plat)
const MIN_SPAN = 0.34; // (m) : une pièce plus petite garde ses deux triangles
const EPS = 1e-4;

/** L'axe que regarde une face : 0 x, 1 y, 2 z, -1 si elle est en pente. */
function facingAxis(n) {
  for (let a = 0; a < 3; a++) if (Math.abs(n.getComponent(a)) > FACING) return a;
  return -1;
}

/** Coupe le polygone (points [x, y, z]) par le plan axe = at : [ce qui est en dessous, ce qui est au-dessus]. */
function split(polygon, axis, at) {
  const [below, above] = [[], []];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const [dp, dq] = [p[axis] - at, q[axis] - at];
    if (dp <= EPS) below.push(p);
    if (dp >= -EPS) above.push(p);
    if ((dp < -EPS && dq > EPS) || (dp > EPS && dq < -EPS)) {
      const cut = p.map((v, k) => v + (q[k] - v) * (dp / (dp - dq)));
      cut[axis] = at;
      below.push(cut);
      above.push(cut);
    }
  }
  return [below, above];
}

const span = (polygon, axis) => {
  const values = polygon.map((p) => p[axis]);
  return [Math.min(...values), Math.max(...values)];
};

/** Coupe chaque polygone de list par toutes les lignes (croissantes) de cet axe qui le traversent. */
function slice(list, axis, lines) {
  const out = [];
  for (const polygon of list) {
    let rest = polygon;
    const [low, high] = span(polygon, axis);
    for (const at of high - low > MIN_SPAN ? lines : []) {
      if (at <= low + EPS || at >= high - EPS) continue;
      const [below, above] = split(rest, axis, at);
      if (below.length > 2) out.push(below);
      rest = above;
    }
    if (rest.length > 2) out.push(rest);
  }
  return out;
}

/** Lit un triangle : ses points, sa normale, et la face dressée (axis, sign, at) qu'il forme, ou null. */
function readTriangle({ position: p, normal: n }, i) {
  const points = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]);
  const normals = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(n, i + k));
  const isFlat = normals[0].dot(normals[1]) > FLAT && normals[0].dot(normals[2]) > FLAT;
  const axis = isFlat ? facingAxis(normals[0]) : -1;
  if (axis !== 0 && axis !== 2) return { points, normals, face: null };
  return { points, normals, face: { axis, sign: Math.sign(normals[0].getComponent(axis)), at: points[0][axis] } };
}

/**
 * geo coupée : linesOf(face) donne { u, y } (lignes verticales et horizontales de ce côté du bâtiment), face =
 * { axis, sign, at } ; isHole(face, u, y) : vrai pour ôter ce morceau. L'attribut grain vaut 1 pour une planche dressée.
 */
export function cutFaces(geo, linesOf, isHole = () => false) {
  const [pos, nor, grain] = [[], [], []];
  const push = (points, normals, isTall) => {
    for (let k = 1; k < points.length - 1; k++) {
      pos.push(...points[0], ...points[k], ...points[k + 1]);
      for (const j of [0, k, k + 1]) nor.push(...normals[j % normals.length].toArray());
      grain.push(isTall, isTall, isTall);
    }
  };
  for (let i = 0; i < geo.attributes.position.count; i += 3) {
    const { points, normals, face } = readTriangle(geo.attributes, i);
    if (!face) {
      push(points, normals, 0);
      continue;
    }
    const along = face.axis === 0 ? 2 : 0;
    const [[u0, u1], [y0, y1]] = [span(points, along), span(points, 1)];
    const lines = linesOf(face);
    for (const polygon of slice(slice([points], along, lines.u), 1, lines.y)) {
      const [u, y] = [along, 1].map((a) => polygon.reduce((s, q) => s + q[a], 0) / polygon.length);
      if (!isHole(face, u, y)) push(polygon, [normals[0]], y1 - y0 > u1 - u0 ? 1 : 0);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return { geometry: out, grain };
}
