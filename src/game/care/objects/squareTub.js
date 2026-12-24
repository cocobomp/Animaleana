// Une caisse de tôle ouverte et évasée (celle d'une brouette) : un fond, quatre parois, un bord roulé.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CORNER = 4; // (points par coin rond)
const ROUND = 0.07; // (rayon des coins, m)
const LIP = 0.011;

/** Le contour d'un rectangle w × d aux coins ronds, à la hauteur y. */
function outline([w, d], y) {
  const points = [];
  for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i <= CORNER; i++) {
      const a = ((from + i / CORNER) * Math.PI) / 2;
      points.push(new THREE.Vector3(sx * (w / 2 - ROUND) + Math.cos(a) * ROUND, y, sz * (d / 2 - ROUND) + Math.sin(a) * ROUND));
    }
  }
  return points;
}

/** top, bottom : [largeur, profondeur] en haut et au fond (m) ; h : la hauteur ; origine au milieu du fond, à mi-hauteur. */
export function squareTub({ top, bottom, h }) {
  const [low, high] = [outline(bottom, -h / 2), outline(top, h / 2)];
  const n = low.length;
  const pos = [];
  const uv = [];
  const index = [];
  for (let i = 0; i <= n; i++) {
    for (const [ring, v] of [[low, 0], [high, 1]]) {
      const p = ring[i % n];
      pos.push(p.x, p.y, p.z);
      uv.push((i / n) * 4, v * 0.5);
    }
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const floor = pos.length / 3;
  pos.push(0, -h / 2, 0);
  uv.push(0.5, 0.5);
  low.forEach((p) => {
    pos.push(p.x, p.y, p.z);
    uv.push(0.5 + p.x, 0.5 + p.z);
  });
  for (let i = 0; i < n; i++) index.push(floor, floor + 1 + ((i + 1) % n), floor + 1 + i);
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shell.setIndex(index);
  shell.computeVertexNormals();
  const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(high, true, 'catmullrom', 0.2), n * 2, LIP, 6, true);
  return mergeGeometries([shell, rim]);
}
