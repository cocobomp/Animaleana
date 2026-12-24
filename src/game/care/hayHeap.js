// Le foin en masse (râtelier, auge) : l'image posée à plat sur chaque face, sans l'étirer, et des brins qui dépassent.

import * as THREE from 'three';

import { mergeSimple } from './props.js';
import { rng } from './textures.js';

/** Un côté de l'image du foin (m). */
const TILE = 0.62;
const TUFT = { count: 54, width: 0.1, height: 0.085, spread: 0.92 };

/** Pose l'image selon la direction que regarde chaque point : d'en haut, de côté ou de face. rise : l'échelle de y. */
export function flatUv(geo, rise = 1) {
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i) * rise, p.getZ(i)];
    const [a, b, c] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const [u, v] = b >= Math.max(a, c) ? [x, z] : [a >= c ? z : x, y];
    uv.setXY(i, u / TILE, v / TILE);
  }
  return geo;
}

/** Des brins couchés en tous sens sur le tas (demi-axes w et d, hauteur h ramenée à 1). */
function tufts({ w, d, h, seed }) {
  const r = rng(seed * 13 + 5);
  const [turn, squash] = [new THREE.Matrix4(), new THREE.Matrix4().makeScale(1, 1 / h, 1)];
  return mergeSimple(Array.from({ length: TUFT.count }, () => {
    const [a, k] = [r() * Math.PI * 2, Math.sqrt(r()) * TUFT.spread];
    const size = 0.7 + r() * 0.6;
    const card = new THREE.PlaneGeometry(TUFT.width * size, TUFT.height * size).translate(0, TUFT.height * size * 0.35, 0);
    turn.makeRotationFromEuler(new THREE.Euler((r() - 0.5) * 2.2, r() * Math.PI * 2, (r() - 0.5) * 1.4));
    turn.setPosition(Math.cos(a) * k * w, Math.sqrt(1 - k * k) * h * 0.86, Math.sin(a) * k * d);
    return card.applyMatrix4(turn).applyMatrix4(squash);
  }));
}

/** Un tas de demi-axes w (en x) et d (en z), haut de h quand son échelle y vaut h ; hay, strands : ses deux matières. */
export function hayHeap(keep, { w, d, h, hay, strands, seed = 4 }) {
  const mass = new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = mass.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const lump = 1 + 0.13 * (Math.sin(x * 7 + seed) * Math.cos(z * 6 - seed) + 0.5 * Math.sin(x * 13 - z * 11));
    p.setXYZ(i, x * w, y * lump, z * d);
  }
  mass.computeVertexNormals();
  const g = new THREE.Group();
  for (const [geo, material] of [[flatUv(mass, h), hay], [tufts({ w, d, h, seed }), strands]]) {
    const mesh = new THREE.Mesh(keep(geo), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}
