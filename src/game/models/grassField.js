// Touffes d'herbe en vrais brins (pas de carte transparente : rien à trier ni à découper, rapide sur téléphone) :
// chaque touffe est un éventail de brins effilés et courbés, sombres au pied et clairs au bout, qui ondulent au vent
// et rapetissent au loin jusqu'à disparaître. Le pré est découpé en carrés (une InstancedMesh chacun, mêmes géométrie
// et matière) : ceux hors de l'écran ne sont pas dessinés. Sous la neige (gfx.snow), les brins se tassent et blanchissent.

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { mulberry32 } from '../../sim/rng.js';
import { addWind, snowOnGrass, tintHSL } from './nature.js';

// Brins par touffe et distances (m) où l'herbe s'efface, selon la qualité.
const BLADES = { high: 9, low: 6 };
const FADE = { high: [34, 62], low: [24, 44] };
// Côté (m) des carrés du pré.
const CELL = 16;
// Ombre au pied des brins (0 : noir, 1 : rien) : l'herbe se fond dans le sol.
const ROOT_SHADE = 0.42;

/** Une touffe : brins de 3 triangles (pied large, milieu courbé, pointe), normales vers le ciel. */
function tuftGeometry(count, seed) {
  const rng = mulberry32(seed);
  const pos = [];
  const col = [];
  const idx = [];
  for (let b = 0; b < count; b++) {
    const a = (b / count) * Math.PI * 2 + rng() * 0.8;
    const h = 0.26 + rng() * 0.3;
    const w = 0.022 + rng() * 0.014;
    const lean = 0.06 + rng() * 0.12;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    // (le brin est tourné de côté par rapport à sa direction de penchant)
    const sx = -dz * w;
    const sz = dx * w;
    const ox = dx * 0.03 * rng();
    const oz = dz * 0.03 * rng();
    const base = pos.length / 3;
    const mid = [ox + dx * lean * 0.35, h * 0.55, oz + dz * lean * 0.35];
    const tip = [ox + dx * lean, h, oz + dz * lean];
    pos.push(ox - sx, 0, oz - sz, ox + sx, 0, oz + sz);
    pos.push(mid[0] - sx * 0.65, mid[1], mid[2] - sz * 0.65, mid[0] + sx * 0.65, mid[1], mid[2] + sz * 0.65);
    pos.push(...tip);
    const dry = rng() < 0.12 ? 0.82 : 1; // (quelques brins plus pâles)
    col.push(ROOT_SHADE, ROOT_SHADE, ROOT_SHADE, ROOT_SHADE, ROOT_SHADE, ROOT_SHADE);
    col.push(0.78 * dry, 0.8 * dry, 0.74 * dry, 0.78 * dry, 0.8 * dry, 0.74 * dry);
    col.push(1.18 * dry, 1.16 * dry, 0.9 * dry);
    idx.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const n = new Float32Array(pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1; // (normales vers le ciel : éclairée comme le sol, sans face noire)
  geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  geo.setIndex(idx);
  return geo;
}

/**
 * Le pré : une touffe par spot ({ x, y, z, s, r }), de la couleur color (herbe du lieu et de la saison), chacune un peu
 * plus jaune ou plus verte.
 */
export function grassField(spots, color) {
  const g = new THREE.Group();
  if (!spots.length) return g;
  const q = gfx.quality === 'high' ? 'high' : 'low';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  addWind(mat, 0.05, 0.4, 'blades', true, { fade: FADE[q] });
  snowOnGrass(mat); // ❄️ (tassée et blanchie sous la neige qui tombe : gfx.snow)
  const geo = tuftGeometry(BLADES[q], 17);
  const cells = new Map();
  for (const p of spots) {
    const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(p);
  }
  const m4 = new THREE.Matrix4();
  const rot = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const c = new THREE.Color();
  for (const list of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => {
      rot.setFromAxisAngle(up, p.r * 6);
      m4.compose(at.set(p.x, p.y - 0.02, p.z), rot, size.set(p.s, p.s * (0.7 + (p.r % 0.6)), p.s));
      im.setMatrixAt(i, m4);
      const dry = (p.r * 100) % 1 < 0.15;
      tintHSL(c.setHex(color), (((p.r * 5) % 0.04) - 0.02) + (dry ? -0.035 : 0), dry ? -0.12 : (((p.r * 3) % 0.1) - 0.02), ((p.r * 11) % 0.1) - 0.03 + (dry ? 0.06 : 0));
      im.setColorAt(i, c);
    });
    im.computeBoundingSphere();
    im.receiveShadow = true;
    g.add(im);
  }
  return g;
}
