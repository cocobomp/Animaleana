// 🚗 La vitre baissée : retire un morceau de vitre d'un flanc de la voiture (entre deux montants), pour que le chien
// passe la tête. Les triangles qui dépassent sont coupés au ras du montant.

import * as THREE from 'three';

const SIDE_X = 0.6; // (m) : au-delà, c'est un flanc
const NAMES = ['position', 'normal', 'uv', 'color'];

/** Un polygone (liste de sommets, z en premier composant de position) coupé au plan z = at, du côté sign. */
function clip(poly, at, sign) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const da = (a.position[2] - at) * sign;
    const db = (b.position[2] - at) * sign;
    if (da >= 0) out.push(a);
    if (da * db < 0) out.push(mix(a, b, da / (da - db)));
  });
  return out;
}

function mix(a, b, k) {
  const v = {};
  for (const n of Object.keys(a)) v[n] = a[n].map((x, i) => x + (b[n][i] - x) * k);
  return v;
}

/** La même vitre, ouverte sur le flanc side (1 : x positif) entre z0 et z1. */
export function cutWindow(geometry, { side, z0, z1 }) {
  const src = geometry.index ? geometry.toNonIndexed() : geometry;
  const names = NAMES.filter((n) => src.attributes[n]);
  const vertex = (i) => Object.fromEntries(names.map((n) => {
    const a = src.attributes[n];
    return [n, Array.from({ length: a.itemSize }, (_, k) => a.array[i * a.itemSize + k])];
  }));
  const out = Object.fromEntries(names.map((n) => [n, []]));
  const push = (poly) => {
    for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) for (const n of names) out[n].push(...v[n]);
  };
  for (let i = 0; i < src.attributes.position.count; i += 3) {
    const tri = [vertex(i), vertex(i + 1), vertex(i + 2)];
    if (tri.some((v) => v.position[0] * side < SIDE_X)) push(tri);
    else {
      push(clip(tri, z0, -1));
      push(clip(tri, z1, 1));
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const n of names) geo.setAttribute(n, new THREE.Float32BufferAttribute(out[n], src.attributes[n].itemSize));
  return geo;
}
