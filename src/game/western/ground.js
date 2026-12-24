// Ce qui se dessine sur le sable de l'arène western : la ligne à la chaux (irrégulière, en poudre) et la trace creusée
// par les passages précédents. Des bandes posées sur le sable, décalées en profondeur (jamais de clignotement).
import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

const LIFT = 0.012; // (m au-dessus du sol)
const TEX = 128;

/** Bande plate de largeur w le long de points [{ x, z }] ; v : mètres le long de la ligne. */
export function ribbon(points, w, closed = false) {
  const pos = [];
  const uv = [];
  const index = [];
  const n = points.length;
  const rows = closed ? n + 1 : n;
  let length = 0;
  for (let i = 0; i < rows; i++) {
    const p = points[i % n];
    const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    if (i) length += Math.hypot(p.x - points[(i - 1) % n].x, p.z - points[(i - 1) % n].z);
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [nx, nz] = [(-(b.z - a.z) / d) * (w / 2), ((b.x - a.x) / d) * (w / 2)];
    pos.push(p.x + nx, LIFT, p.z + nz, p.x - nx, LIFT, p.z - nz);
    uv.push(0, length, 1, length);
    if (i < rows - 1) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Transparence d'une bande : pick(u, v, bruit) → 0 à 1. */
function alphaMap(pick) {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(TEX, TEX);
  if (img?.data) {
    const rng = mulberry32(41);
    for (let i = 0; i < TEX * TEX; i++) {
      const v = Math.round(255 * Math.max(0, Math.min(1, pick((i % TEX) / TEX, Math.floor(i / TEX) / TEX, rng()))));
      img.data.set([v, v, v, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const edge = (u, soft) => Math.min(1, Math.min(u, 1 - u) / soft);

const onSand = (color, alpha, opacity, roughness = 1) => new THREE.MeshStandardMaterial({
  color, alphaMap: alpha, opacity, roughness, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
});

/** Une ligne à la chaux. */
export function chalkLine(points, { width = 0.16, closed = false, opacity = 0.92 } = {}) {
  const wave = (v) => 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 3 + 1.7 * Math.sin(v * Math.PI * 4));
  const mesh = new THREE.Mesh(ribbon(points, width, closed), onSand(0xf6f1e6, alphaMap((u, v, r) => edge(u, 0.22 + 0.16 * wave(v)) * (0.72 + 0.5 * r)), opacity));
  mesh.receiveShadow = true;
  return mesh;
}

/** La trace des passages : du sable retourné, plus sombre, sans bord net. */
export function trackGroove(points, { width = 1.1, opacity = 0.3 } = {}) {
  const mesh = new THREE.Mesh(ribbon(points, width), onSand(0x6f5535, alphaMap((u, v, r) => edge(u, 0.42) ** 1.5 * (0.5 + 0.7 * r)), opacity));
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  return mesh;
}
