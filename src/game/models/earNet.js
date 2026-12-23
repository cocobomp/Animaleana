// Le bonnet au crochet : il couvre les oreilles, la nuque et le front jusqu'à une pointe entre les yeux. Il est taillé
// dans la peau elle-même : les mêmes triangles, un peu au-dessus, avec les mêmes os. Il suit donc chaque oreille qui
// bouge. Ses bords sont nets (transparence calculée sur chaque sommet, coupée à la moitié), et bordés d'un galon.

import * as THREE from 'three';

import { COLORS } from '../../sim/gear.js';
import { cachedMat, canvasTex } from './tackModels.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Écart à la peau (m) : le tricot, puis le galon par-dessus. */
const OUT = { knit: 0.0038, trim: 0.0056 };
/** Largeur du galon (m), et pente de la coupe (transparence par mètre) : le bord tombe juste entre deux sommets. */
const TRIM = 0.0085;
const CUT = 22;
/** Mailles : une tous les 11 mm. */
const STITCH = 0.044;
/** Le galon : blanc cassé, ou doré sur les bonnets clairs. */
const trimOf = (color) => (color === 'white' || color === 'cream' ? 0xb58b3a : 0xf3ead8);

/** Position au repos d'un os (repère de la robe). */
function restOf(skeleton, name) {
  const i = skeleton.bones.findIndex((b) => b.name === name);
  return i < 0 ? null : V(0, 0, 0).setFromMatrixPosition(skeleton.boneInverses[i].clone().invert());
}

/** Os d'un sommet : [celui qui le porte le plus, part portée par les oreilles]. */
function boneOf(geo, i, ears) {
  const { skinIndex, skinWeight } = geo.attributes;
  let [best, w, ear] = [0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const [b, s] = [skinIndex.getComponent(i, k), skinWeight.getComponent(i, k)];
    if (ears.has(b)) ear += s;
    if (s > w) [best, w] = [b, s];
  }
  return [best, ear];
}

/** Le repère de la tête au repos : la nuque, l'axe vers le nez et le dessus du chanfrein. */
function headFrame(model) {
  const { skeleton, coatMesh } = model;
  const poll = restOf(skeleton, 'Head');
  const iHead = skeleton.bones.findIndex((b) => b.name === 'Head');
  const { position } = coatMesh.geometry.attributes;
  let far = 0;
  const tip = V(0, 0, 1);
  const p = V(0, 0, 0);
  for (let i = 0; i < position.count; i++) {
    if (boneOf(coatMesh.geometry, i, new Set())[0] !== iHead) continue;
    const d = p.fromBufferAttribute(position, i).distanceTo(poll);
    if (d > far) {
      far = d;
      tip.copy(p);
    }
  }
  const z = tip.sub(poll).setX(0).normalize();
  return { poll, z, y: V(0, z.z, -z.y) };
}

/** À quelle distance du bord (m, > 0 dedans) est un point (repère de la tête) : la nuque, les tempes, la pointe. */
function insideAt({ x, y, z }, { hr, earZ }) {
  const f = (z - earZ) / (hr * 2.15); // (0 à la hauteur des oreilles, 1 à la pointe)
  const half = hr * (f < 0 ? 0.95 : 0.95 * (1 - f) ** 0.85 + 0.02);
  return Math.min(f > 1 ? -0.02 : half - Math.abs(x), z - (earZ - hr * 0.42), y + hr * 0.12);
}

/** Tricot ajouré : des mailles rondes en quinconce, leur creux plus foncé. */
function knitTex() {
  return canvasTex('earKnit', 64, (ctx, n) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, n, n);
    const cell = n / 4;
    for (let j = 0; j < 4; j++) {
      for (let i = -1; i < 5; i++) {
        const [cx, cy] = [(i + 0.5 + (j % 2) / 2) * cell, (j + 0.5) * cell];
        ctx.fillStyle = '#c9c4bb';
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6d6962';
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.17, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

const knitMat = (color) => cachedMat(`earNet:${color}`, () => new THREE.MeshStandardMaterial({
  color, map: knitTex(), bumpMap: knitTex(), bumpScale: 1.2, roughness: 0.92, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide,
}));

/** Le galon : une bande de TRIM m le long du bord (l'image lit la distance au bord : 0,5 = le bord, ± BAND m). */
const BAND = 0.03;
const trimMat = (color) => cachedMat(`earTrim:${color}`, () => {
  const alphaMap = canvasTex('earTrimBand', 128, (ctx, n) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = '#ffffff';
    // (le haut de l'image est v = 1 : vers l'intérieur du bonnet)
    const y = (m) => n * (1 - (0.5 + m / (2 * BAND)));
    ctx.fillRect(0, y(TRIM), n, y(-0.001) - y(TRIM));
  });
  return new THREE.MeshStandardMaterial({ color, alphaMap, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide });
});

/** Les triangles de la peau dont un sommet au moins est gardé, écartés de out ; alphaOf(i) : 0 dehors, 1 dedans. */
function cutFrom(geo, keep, out, alphaOf, uvOf) {
  const idx = geo.index.array;
  const { position, normal, skinIndex, skinWeight } = geo.attributes;
  const at = new Map();
  const lots = { position: [], normal: [], uv: [], color: [], skinWeight: [] };
  const bones = [];
  const tris = [];
  const p = V(0, 0, 0);
  const n = V(0, 0, 0);
  const take = (i) => {
    if (at.has(i)) return at.get(i);
    n.fromBufferAttribute(normal, i);
    p.fromBufferAttribute(position, i).addScaledVector(n, out);
    lots.position.push(p.x, p.y, p.z);
    lots.normal.push(n.x, n.y, n.z);
    lots.uv.push(...uvOf(i));
    lots.color.push(1, 1, 1, alphaOf(i));
    for (let k = 0; k < 4; k++) {
      bones.push(skinIndex.getComponent(i, k));
      lots.skinWeight.push(skinWeight.getComponent(i, k));
    }
    at.set(i, at.size);
    return at.size - 1;
  };
  for (let t = 0; t < idx.length; t += 3) {
    if (keep(idx[t]) || keep(idx[t + 1]) || keep(idx[t + 2])) tris.push(take(idx[t]), take(idx[t + 1]), take(idx[t + 2]));
  }
  const g = new THREE.BufferGeometry();
  const size = { position: 3, normal: 3, uv: 2, color: 4, skinWeight: 4 };
  for (const [name, list] of Object.entries(lots)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size[name]));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
  g.setIndex(tris);
  return g;
}

/** Pose le bonnet de cette couleur (clé du catalogue) sur un cheval réaliste. */
export function earNet(model, color, add) {
  const geo = model.coatMesh?.geometry;
  if (!geo?.attributes.skinIndex || !model.skeleton) return;
  const { poll, y, z } = headFrame(model);
  const ears = new Set(['EarL', 'EarR'].map((n) => model.skeleton.bones.findIndex((b) => b.name === n)));
  const { position } = geo.attributes;
  const inside = new Float32Array(position.count);
  const local = [];
  const p = V(0, 0, 0);
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).sub(poll);
    const q = V(p.x, p.dot(y), p.dot(z));
    local.push(q);
    const near = p.length() < model.dims.hr * 4.5;
    const ear = near ? boneOf(geo, i, ears)[1] : 0;
    inside[i] = near ? Math.max(insideAt(q, model.dims), ear > 0.3 ? 0.05 : -1) : -1;
  }
  const uvOf = (i) => [(local[i].x + local[i].y * 0.6) / STITCH, (local[i].z + local[i].y * 0.35) / STITCH];
  const near = (i) => inside[i] > -0.02;
  const knit = cutFrom(geo, near, OUT.knit, (i) => 0.5 + inside[i] * CUT, uvOf);
  add.skin(add(model.body, knit, knitMat(COLORS[color] ?? 0x2f3e5c)));
  const band = (i) => [0.5, Math.min(0.98, Math.max(0.02, 0.5 + inside[i] / (2 * BAND)))];
  const edge = cutFrom(geo, (i) => near(i) && inside[i] < 0.045, OUT.trim, () => 1, band);
  add.skin(add(model.body, edge, trimMat(trimOf(color))));
}
