// Touffes d'herbe en vrais brins (pas de carte transparente : rien à trier ni à découper, rapide sur téléphone) :
// chaque touffe est un éventail de brins effilés et courbés, sombres au pied et clairs au bout, qui ondulent au vent
// et rapetissent au loin jusqu'à disparaître. Le pré est découpé en carrés (une InstancedMesh chacun, mêmes géométrie
// et matière) : ceux hors de l'écran ne sont pas dessinés. Sous la neige (gfx.snow), les brins se tassent et blanchissent.

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { mulberry32 } from '../../sim/rng.js';
import { addWind, snowOnGrass, tintHSL } from './nature.js';

// Brins par touffe et distances (m) où l'herbe s'efface, selon la qualité.
// (téléphone : moins de brins, un peu plus larges ; les courts n'ont qu'un triangle)
const BLADES = { high: 16, low: 12 };
const BLADE_WIDTH = { high: 1.05, low: 1.3 };
const PLAIN_UNDER = { high: 0, low: 0.24 };
const FADE = { high: [34, 62], low: [24, 44] };
// Côté (m) des carrés du pré.
const CELL = 16;
// Ombre au pied des brins (0 : noir, 1 : rien) : l'herbe se fond dans le sol.
const ROOT_SHADE = 0.5;
// Clarté d'une touffe posée sur le pré : ses pieds sont à l'ombre, ses pointes au soleil ; en moyenne, celle du sol.
const TUFT_LIGHT = 1.28;
// Couleur de la paille (brins et touffes sèches, sRGB) : la part de touffes sèches vient de la saison (opts.dry).
const STRAW = 0x9c9258;

/**
 * Une touffe : brins fins de 3 triangles (pied, milieu courbé, pointe) ou d'un seul (plus courts que plain m), normales
 * vers le ciel. Des brins de toutes tailles, d'autant plus penchés qu'ils sont hauts : un bouquet, pas une étoile à plat.
 */
function tuftGeometry(count, { seed, wide, plain }) {
  const rng = mulberry32(seed);
  const pos = [];
  const col = [];
  const idx = [];
  for (let b = 0; b < count; b++) {
    const a = (b / count) * Math.PI * 2 + rng() * 1.4;
    const tall = rng();
    const h = 0.12 + tall * tall * 0.3;
    const w = (0.005 + rng() * 0.005) * wide;
    const lean = h * (0.2 + rng() * 0.45) + (rng() < 0.15 ? 0.09 : 0);
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    // (le brin est tourné de côté par rapport à sa direction de penchant)
    const sx = -dz * w;
    const sz = dx * w;
    const spread = 0.02 + rng() * 0.07;
    const ox = Math.cos(a * 1.7 + b) * spread;
    const oz = Math.sin(a * 1.7 + b) * spread;
    const base = pos.length / 3;
    const mid = [ox + dx * lean * 0.3, h * 0.6, oz + dz * lean * 0.3];
    const tip = [ox + dx * lean, h * (1 - lean * 0.6), oz + dz * lean];
    pos.push(ox - sx, 0, oz - sz, ox + sx, 0, oz + sz);
    col.push(ROOT_SHADE, ROOT_SHADE, ROOT_SHADE, ROOT_SHADE, ROOT_SHADE, ROOT_SHADE);
    // (quelques brins plus pâles, et les pointes qui sèchent : plus jaunes)
    const dry = rng() < 0.2 ? 0.86 : 1;
    if (h < plain) {
      pos.push(...tip);
      col.push(1.1 * dry, 1.08 * dry, 0.84 * dry);
      idx.push(base, base + 1, base + 2);
      continue;
    }
    pos.push(mid[0] - sx * 0.7, mid[1], mid[2] - sz * 0.7, mid[0] + sx * 0.7, mid[1], mid[2] + sz * 0.7);
    pos.push(...tip);
    col.push(0.8 * dry, 0.82 * dry, 0.74 * dry, 0.8 * dry, 0.82 * dry, 0.74 * dry);
    col.push(1.2 * dry, 1.16 * dry, 0.86 * dry);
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
 * plus jaune ou plus verte. opts.dry (0 à 1) : part des touffes sèches, couleur paille (l'hiver, l'automne) ;
 * opts.colorAt(x, z, c) : écrit dans c la couleur du pré à cette place, au lieu de color.
 */
export function grassField(spots, color, { dry: dryShare = 0.15, colorAt = null } = {}) {
  const g = new THREE.Group();
  if (!spots.length) return g;
  const q = gfx.quality === 'high' ? 'high' : 'low';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  addWind(mat, 0.05, 0.4, 'blades', true, { fade: FADE[q] });
  snowOnGrass(mat); // ❄️ (tassée et blanchie sous la neige qui tombe : gfx.snow)
  const geo = tuftGeometry(BLADES[q], { seed: 17, wide: BLADE_WIDTH[q], plain: PLAIN_UNDER[q] });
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
  const straw = new THREE.Color(STRAW);
  for (const list of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => {
      rot.setFromAxisAngle(up, p.r * 6);
      m4.compose(at.set(p.x, p.y - 0.02, p.z), rot, size.set(p.s, p.s * (0.7 + (p.r % 0.6)), p.s));
      im.setMatrixAt(i, m4);
      const dryness = (p.r * 100) % 1;
      if (colorAt) colorAt(p.x, p.z, c).multiplyScalar(TUFT_LIGHT);
      else c.setHex(color);
      tintHSL(c, ((p.r * 5) % 0.04) - 0.02, ((p.r * 3) % 0.1) - 0.04, ((p.r * 11) % 0.1) - 0.04);
      // (touffe sèche : paille plus ou moins mêlée de vert ; toute jaune, elle se découpait sur le pré)
      if (dryness < dryShare) c.lerp(straw, 0.3 + 0.5 * ((p.r * 37) % 1));
      im.setColorAt(i, c);
    });
    im.computeBoundingSphere();
    im.receiveShadow = true;
    g.add(im);
  }
  return g;
}
