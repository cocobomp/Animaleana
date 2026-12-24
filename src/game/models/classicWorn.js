// Les nouveautés classiques sur le cheval (src/sim/classicGear.js) : frontal en V et ses cristaux, licol doublé de mouton,
// sangle en mouton, étriers de couleur, galons du tapis. Les colliers : breastplates.js ; les bandes : legWear.js ; le
// bonnet : earNet.js.

import * as THREE from 'three';

import { padRim, pieceBatch, skinPoint, strap } from '../gearModels.js';
import { rayHit, sdfNormal } from './sdf.js';
import { TACK_PARTS as P, cachedMat } from './tackModels.js';

const deg = (d) => (d * Math.PI) / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Cristal taillé : six facettes en haut, une pointe dessous. */
export const gemGeometry = () => P.shared('cutGem', () => new THREE.CylinderGeometry(0.0034, 0.0062, 0.0042, 6).rotateX(Math.PI / 2));
export const gemMat = (tint = 0xffffff) => cachedMat(`cutGem:${tint}`, () => new THREE.MeshStandardMaterial({
  color: tint, roughness: 0.04, metalness: 0.35, emissive: tint, emissiveIntensity: 0.16, flatShading: true,
}));

/** Frontal en V : il plonge au milieu du front, une rangée de cristaux dessus, un gros au milieu. */
export function shineBrow(model, leather, add) {
  const { head } = model.sdf;
  const { hr, earZ } = model.dims;
  const line = Array.from({ length: 19 }, (_, i) => {
    const a = deg(20 + (140 * i) / 18);
    const dive = hr * 0.42 * (1 - Math.abs(Math.cos(a))) ** 1.4;
    return skinPoint(head, [0, hr * 0.15, earZ + hr * 0.3 + dive], [Math.cos(a), Math.sin(a), 0], 0.0065, 1.2);
  });
  add(model.head, strap(line, 0.0105, 0.0042), leather);
  const bits = pieceBatch(model.head, add);
  const out = (p) => V(p.x, p.y + hr * 0.2, 0).normalize();
  const z = V(0, 0, 1);
  for (let i = 1; i < 18; i++) {
    const big = i === 9;
    const geo = big ? gemGeometry().clone().scale(1.7, 1.7, 1.7) : gemGeometry();
    bits.put(geo, gemMat(big || i % 2 ? 0xffffff : 0xbfe3ff), { pos: line[i].clone().addScaledVector(out(line[i]), 0.0062), quat: new THREE.Quaternion().setFromUnitVectors(z, out(line[i])) });
  }
  for (const m of bits.flush()) m.userData.fitting = true;
}

/** Un tissu du catalogue vu des deux côtés (couverture, tapis : une nappe d'une seule épaisseur). */
const twoSided = (name, make) => (color) => cachedMat(`${name}DS:${color}`, () => {
  const m = make(color).clone();
  m.side = THREE.DoubleSide;
  return m;
});
export const fleeceCloth = twoSided('fleece', (c) => P.fleeceMat(c));
export const glitterCloth = twoSided('glitter', (c) => P.glitterMat(c));

/** Petits cristaux le long d'une sangle de la tête (licol à paillettes) : un tous les step points. */
export function gemLine(parent, pts, step, yc, add) {
  const bits = pieceBatch(parent, add);
  for (let i = 1; i < pts.length - 1; i += step) {
    const out = V(pts[i].x, pts[i].y - yc, 0).normalize();
    bits.put(gemGeometry(), gemMat(), { pos: pts[i].clone().addScaledVector(out, 0.0062), quat: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out) });
  }
  bits.flush();
}

/**
 * Ligne d'une sangle sous le ventre : elle part sous le quartier, au ras du poil, à l'angle from (degrés au-dessus de
 * l'horizontale) et à la profondeur zTop, puis descend en biais jusqu'à zLow, derrière les coudes.
 */
export function girthLine(model, { zTop, zLow, from }) {
  const { torso } = model.sdf;
  const yc = model.y0 - model.dims.R * 0.2;
  const n = 24;
  const ease = (t) => t * t * (3 - 2 * t);
  const line = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const a = deg(from) - deg(180 + 2 * from) * t;
    const f = Math.min(1, Math.max(0, (Math.sin(a) + 0.75) / (0.75 + Math.sin(deg(from))))); // (0 sous le ventre, 1 en haut)
    const p = rayHit(torso, [0, yc, zLow + (zTop - zLow) * ease(f)], [Math.cos(a), Math.sin(a), 0], 1.2);
    const free = ease(Math.min(1, Math.min(t, 1 - t) / 0.16)); // (les deux bouts restent cachés sous le quartier)
    return p.addScaledVector(sdfNormal(torso, p, 0.004), 0.001 + 0.013 * free);
  });
  // (lissée : la sangle est tendue, elle ne suit pas chaque creux des muscles)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n - 1; i++) line[i].multiplyScalar(0.5).addScaledVector(line[i - 1], 0.25).addScaledVector(line[i + 1], 0.25);
  }
  return line;
}

/** Doublure de mouton : un boudin doux sous une sangle du licol (pts : sa ligne ; from, to : la part couverte). */
export function softLining(parent, pts, width, add) {
  add(parent, strap(pts, width * 1.7, 0.0075), P.fleeceMat(0xf6f0e4));
}

/** Étrier anglais de couleur : alu peint, large plancher noir. k : sa taille (comme TACK_PARTS.stirrupIron). */
export function colorStirrup(k, color) {
  const g = P.stirrupIron(k);
  const steel = P.steelMat();
  for (const m of g.children) if (m.material === steel) m.material = paintedMetal(color);
  return g;
}

export const paintedMetal = (color) => cachedMat(`painted:${color}`, () => new THREE.MeshStandardMaterial({ color, metalness: 0.62, roughness: 0.3 }));

/** Le deuxième galon du tapis à galon : un trait fin, en retrait du bord. */
export function innerBraid(model, yc, [z0, z1], [a0, a1], out, k, add) {
  const inset = 0.028 * k;
  const da = inset / model.dims.R;
  const line = padRim(model.sdf.torso, yc, [z0 + inset, z1 - inset], [a0 - da, a1 + da], out).map((p) => p.toArray());
  add(model.body, P.tube(line, 0.0032, true, 5), P.clothMat(0xd9b25a));
}
