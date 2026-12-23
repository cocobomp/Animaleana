// La salle de soins de la clinique : paillasse avec évier, armoire à pharmacie, scialytique au-dessus de la table,
// négatoscope et sa radio, balance au sol, perfusion, tabouret, affiches. Tout en trois ou quatre appels de dessin.

import * as THREE from 'three';

import { POSTERS, posterTexture } from './insideFabrics.js';
import { glowTexture } from './insideTextures.js';
import { PaintedSet } from './paintedSet.js';

const WHITE = 0xeef1ee;
const STEEL = 0xb9c0c4;
const DARK = 0x2e3338;
const BOTTLES = [0x8a5a34, 0xe9e6dc, 0x4f86a0, 0x6f9a6a, 0xc7a04c, 0xe9e6dc, 0xa85a4a];

/** Paillasse le long du mur du fond, de x0 à x1 : portes blanches, plateau d'inox, évier, robinet, flacons. */
function counterTop(set, { x0, x1, z, y }) {
  const w = x1 - x0;
  const mid = (x0 + x1) / 2;
  set.box([w, 0.1, 0.46], DARK, [mid, y + 0.05, z - 0.02]);
  set.box([w, 0.74, 0.52], WHITE, [mid, y + 0.47, z]);
  set.box([w + 0.04, 0.045, 0.6], STEEL, [mid, y + 0.865, z + 0.02]);
  const n = Math.round(w / 0.5);
  for (let k = 0; k < n; k++) {
    const x = x0 + ((k + 0.5) * w) / n;
    set.box([w / n - 0.03, 0.66, 0.02], 0xdfe7e4, [x, y + 0.47, z + 0.27]);
    set.box([0.14, 0.018, 0.025], 0x8d979c, [x, y + 0.74, z + 0.29]);
  }
  const sink = x0 + w * 0.26;
  set.box([0.56, 0.012, 0.4], 0x7c868b, [sink, y + 0.891, z + 0.03]);
  set.box([0.48, 0.012, 0.32], 0x596267, [sink, y + 0.896, z + 0.03]);
  set.tube(0.016, 0.3, 0xd5dadd, [sink, y + 1.03, z - 0.2]);
  set.add(new THREE.TorusGeometry(0.075, 0.015, 8, 14, Math.PI), 0xd5dadd, [sink, y + 1.18, z - 0.125], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) set.box([0.07, 0.015, 0.02], 0xd5dadd, [sink + s * 0.09, y + 0.92, z - 0.2]);
  // Savon, boîte de gants, bocaux de coton, plateau d'instruments.
  set.tube(0.035, 0.15, 0x7fb3a4, [sink + 0.4, y + 0.965, z - 0.12]);
  set.box([0.26, 0.09, 0.13], 0x6fa0bd, [x0 + w * 0.5, y + 0.935, z - 0.12]);
  for (const k of [0, 1, 2]) {
    set.tube(0.05, 0.15 + k * 0.02, 0xf4f4ef, [x0 + w * 0.66 + k * 0.13, y + 0.965, z - 0.14], [0, 0, 0], 14);
    set.tube(0.052, 0.02, 0x8f989c, [x0 + w * 0.66 + k * 0.13, y + 1.05 + k * 0.02, z - 0.14], [0, 0, 0], 14);
  }
  set.box([0.42, 0.02, 0.26], 0xd3d8da, [x0 + w * 0.84, y + 0.9, z + 0.06]);
  for (let k = 0; k < 4; k++) set.box([0.012, 0.012, 0.19], 0x868f94, [x0 + w * 0.84 - 0.12 + k * 0.08, y + 0.917, z + 0.06], [0, 0.1 * (k - 1), 0]);
}

/** Armoire à pharmacie au mur : trois rayons de flacons et de boîtes. */
function pharmacy(set, u, y) {
  const [w, h, d] = [1.5, 0.86, 0.24];
  set.box([w, h, 0.02], 0xd5dedb, [u, y, 0.05]);
  for (const s of [-1, 0, 1]) set.box([0.03, h, d], WHITE, [u + (s * w) / 2, y, d / 2 + 0.03]);
  for (let k = 0; k <= 3; k++) {
    const sy = y - h / 2 + (k * h) / 3;
    set.box([w + 0.03, 0.025, d], WHITE, [u, sy, d / 2 + 0.03]);
    if (k === 3) break;
    for (let i = 0; i < 13; i++) {
      const x = u - w / 2 + 0.09 + i * 0.11;
      if (Math.abs(x - u) < 0.03) continue;
      const c = BOTTLES[(i * 3 + k * 2) % BOTTLES.length];
      const tall = 0.11 + ((i * 7 + k * 5) % 4) * 0.025;
      if ((i + k) % 3 === 0) set.box([0.085, tall, 0.08], c, [x, sy + 0.013 + tall / 2, 0.15]);
      else {
        set.tube(0.032, tall, c, [x, sy + 0.013 + tall / 2, 0.15], [0, 0, 0], 10);
        set.tube(0.018, 0.03, 0xf4f4ef, [x, sy + tall + 0.025, 0.15], [0, 0, 0], 8);
      }
    }
  }
}

/** Bras du scialytique, du mur jusqu'à la lampe (repère du mur) ; reach : la distance de la table au mur. */
function lampArm(set, u, reach) {
  const y = 2.42;
  set.box([0.2, 0.3, 0.08], WHITE, [u + 0.55, y, 0.06]);
  const elbow = [u + 0.42, reach * 0.55];
  const arm = (x0, z0, x1, z1, h) => set.tube(0.035, Math.hypot(x1 - x0, z1 - z0), WHITE, [(x0 + x1) / 2, h, (z0 + z1) / 2], [Math.PI / 2, 0, -Math.atan2(x1 - x0, z1 - z0)]);
  arm(u + 0.55, 0.08, ...elbow, y);
  arm(...elbow, u, reach, y - 0.07);
  set.tube(0.05, 0.16, STEEL, [elbow[0], y - 0.03, elbow[1]]);
  set.tube(0.03, 0.3, WHITE, [u, y - 0.2, reach]);
  set.add(new THREE.CylinderGeometry(0.2, 0.36, 0.11, 28), WHITE, [u, y - 0.38, reach]);
  set.add(new THREE.TorusGeometry(0.36, 0.022, 8, 32), 0x6fa0a8, [u, y - 0.43, reach], [Math.PI / 2, 0, 0]);
  return y - 0.44;
}

/** Affiche ou radio (kind : POSTERS) contre un mur. */
function sheet(kind, [w, h], material) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (POSTERS[kind] + uv.getX(i)) / 4);
  return new THREE.Mesh(geo, material);
}

/** Ce qui est posé au sol de la salle : paillasse, balance, perfusion, tabouret, poubelle. y : le sol. */
export function examFloor({ counter, scale, drip, stool, bin, y }) {
  const set = new PaintedSet();
  counterTop(set, { ...counter, y });
  const [sx, sz] = scale;
  set.box([0.98, 0.06, 0.62], STEEL, [sx, y + 0.04, sz]);
  set.box([0.92, 0.02, 0.56], 0x3b4247, [sx, y + 0.078, sz]);
  for (let k = -3; k <= 3; k++) set.box([0.84, 0.006, 0.014], 0x565f65, [sx, y + 0.091, sz + k * 0.075]);
  set.tube(0.02, 0.95, STEEL, [sx - 0.42, y + 0.5, sz - 0.27]);
  set.box([0.26, 0.17, 0.05], WHITE, [sx - 0.42, y + 1.0, sz - 0.27], [-0.35, 0, 0]);
  set.box([0.19, 0.08, 0.01], 0x9fd6a4, [sx - 0.42, y + 1.015, sz - 0.243], [-0.35, 0, 0]);
  const [dx, dz] = drip;
  set.tube(0.013, 1.7, STEEL, [dx, y + 0.88, dz]);
  for (let k = 0; k < 5; k++) set.box([0.27, 0.025, 0.03], DARK, [dx + Math.cos(k * 1.257) * 0.13, y + 0.04, dz + Math.sin(k * 1.257) * 0.13], [0, -k * 1.257, 0]);
  set.box([0.24, 0.015, 0.015], STEEL, [dx, y + 1.72, dz]);
  set.box([0.11, 0.19, 0.035], 0xd7e9ee, [dx + 0.1, y + 1.58, dz]);
  set.box([0.08, 0.06, 0.038], 0x7fb0c4, [dx + 0.1, y + 1.55, dz]);
  const [tx, tz] = stool;
  set.add(new THREE.CylinderGeometry(0.19, 0.18, 0.08, 22), 0x3f6f78, [tx, y + 0.52, tz]);
  set.tube(0.025, 0.4, STEEL, [tx, y + 0.3, tz]);
  for (let k = 0; k < 5; k++) set.box([0.24, 0.025, 0.035], STEEL, [tx + Math.cos(k * 1.257) * 0.12, y + 0.07, tz + Math.sin(k * 1.257) * 0.12], [0, -k * 1.257, 0]);
  const [bx, bz] = bin;
  set.add(new THREE.CylinderGeometry(0.16, 0.14, 0.42, 18), 0xd9dcda, [bx, y + 0.22, bz]);
  set.add(new THREE.CylinderGeometry(0.165, 0.165, 0.03, 18), 0xb5533f, [bx, y + 0.445, bz]);
  return set.build({ roughness: 0.45, metalness: 0.08 });
}

/** Au mur du fond : la pharmacie, le scialytique allumé (sa tache de lumière sur la table), la radio éclairée. */
function theatre(g, set, { cabinet, lamp, reach, xray, tableY }) {
  pharmacy(set, cabinet, 1.72);
  const face = lampArm(set, lamp, reach);
  set.box([0.66, 0.92, 0.07], WHITE, [xray, 1.75, 0.06]);
  const beam = new PaintedSet();
  const lit = new THREE.MeshBasicMaterial({ color: 0xfff6e0, fog: false });
  for (const [dx, dz] of [[0, 0], [0.17, 0], [-0.17, 0], [0, 0.17], [0, -0.17]]) beam.add(new THREE.CircleGeometry(0.07, 14), 0xffffff, [lamp + dx, face, reach + dz], [Math.PI / 2, 0, 0]);
  const lenses = beam.build();
  lenses.material = lit;
  g.add(lenses);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffe9c4, transparent: true, opacity: 0.5, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  pool.position.set(lamp, tableY, reach);
  pool.rotation.x = -Math.PI / 2;
  g.add(pool);
  const film = sheet('xray', [0.58, 0.84], new THREE.MeshBasicMaterial({ map: posterTexture(), fog: false }));
  film.position.set(xray, 1.75, 0.1);
  g.add(film);
}

/**
 * Ce qui tient à un mur (repère du mur : u le long, y, la pièce vers +z) : pharmacie, scialytique, négatoscope,
 * affiches. cabinet, lamp, xray : leur place le long du mur ; reach : de la table au mur ; posters : [[kind, u, y]].
 */
export function examWall({ cabinet, lamp, reach, xray, posters, tableY }) {
  const g = new THREE.Group();
  const set = new PaintedSet();
  if (lamp !== undefined) theatre(g, set, { cabinet, lamp, reach, xray, tableY });
  for (const [, u, y] of posters) set.box([0.52, 0.77, 0.012], 0x8b6a48, [u, y, 0.045]);
  g.add(set.build({ roughness: 0.5 }));
  const paper = new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.8 });
  for (const [kind, u, y] of posters) {
    const p = sheet(kind, [0.48, 0.72], paper);
    p.position.set(u, y, 0.055);
    g.add(p);
  }
  return g;
}
