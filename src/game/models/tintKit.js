// Les objets d'un intérieur (la maison, le refuge, la clinique), peints pièce par pièce : une matière par toucher (mat,
// brillant, métal, tissu), et chaque pièce sa couleur. Tous ceux d'une pièce se dessinent ainsi en quatre appels.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { painted } from './insideTextures.js';
import { MeshBatch } from './shapes.js';

/** Le fil croisé d'un tissu (gris clair : la couleur vient de la pièce). */
const weave = () => painted('tissu-maison', 64, 64, (c, w, h, r) => {
  c.fillStyle = '#d8d8d8';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) {
      const isWarp = (x + y) % 8 === 0;
      c.fillStyle = isWarp ? `rgba(255,255,255,${0.35 + r() * 0.4})` : `rgba(90,90,90,${0.15 + r() * 0.25})`;
      c.fillRect(x, y, isWarp ? 3 : 4, isWarp ? 4 : 3);
    }
  }
}, { repeat: true });

const TOUCHES = {
  matte: () => ({ roughness: 0.86 }),
  glossy: () => ({ roughness: 0.26 }),
  metal: () => ({ roughness: 0.36, metalness: 0.72 }),
  cloth: () => ({ roughness: 0.97, map: weave() }),
};
const materials = new Map();

/** La matière d'un toucher, la même partout. */
function touchMaterial(touch) {
  if (!materials.has(touch)) materials.set(touch, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...TOUCHES[touch]() }));
  return materials.get(touch);
}

/** Donne une couleur à toute la pièce ; shade(p, c, n) : retouche la couleur c au point p (sa normale : n). */
function tinted(geo, color, shade) {
  const { position, normal } = geo.attributes;
  const colors = new Float32Array(position.count * 3);
  const [base, c, p, n] = [new THREE.Color(color), new THREE.Color(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i++) {
    c.copy(base);
    shade?.(p.fromBufferAttribute(position, i), c, n.fromBufferAttribute(normal, i));
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

const WEAVE_SIZE = 0.09; // (m) : ce que couvre l'image du tissu

/** Pose le tissu à sa vraie échelle, selon la face la plus proche. */
function weaveUv(geo) {
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (y >= x && y >= z) uv.setXY(i, p.getX(i) / WEAVE_SIZE, p.getZ(i) / WEAVE_SIZE);
    else uv.setXY(i, (x > z ? p.getZ(i) : p.getX(i)) / WEAVE_SIZE, p.getY(i) / WEAVE_SIZE);
  }
  return geo;
}

/** Un lot de pièces peintes : tint('glossy', 0xffffff, geo, { at, rot, scale, shade }). */
export class TintBatch extends MeshBatch {
  tint(touch, color, geo, { at = [0, 0, 0], rot = null, scale = null, shade = null } = {}) {
    const piece = touch === 'cloth' ? weaveUv(geo) : geo;
    this.add(tinted(piece, color, shade), touchMaterial(touch), at, rot, scale);
    return this;
  }
}

// ---------------------------------------------------------------- formes

export const roundBox = (w, h, d, r = 0.012, steps = 2) => new RoundedBoxGeometry(w, h, d, steps, Math.min(r, w * 0.45, h * 0.45, d * 0.45));

/** Un objet tourné : profil [[rayon, hauteur], …] de bas en haut. */
export const turned = (profile, sides = 20) => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), sides);

/** Les mêmes faces, chacune plate : pour une forme tournée à quatre côtés. */
export function faceted(geo) {
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** Un coussin w × h, épais de t au milieu, aux coins un peu pointus ; couché à plat. */
export function pillow(w, h, t) {
  const geo = new THREE.SphereGeometry(1, 20, 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const flat = Math.hypot(x, z) || 1;
    const square = 1 / Math.max(Math.abs(x) / flat, Math.abs(z) / flat, Math.SQRT1_2) ** 0.78;
    const plump = Math.sign(y) * Math.abs(y) ** 0.75;
    p.setXYZ(i, x * square * w * 0.5, plump * t * 0.5 * (1 + 0.05 * Math.sin(x * 9 + z * 7)), z * square * h * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}
