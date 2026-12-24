// 🤰 Le ventre rond d'une femelle qui attend des petits, pour toutes les espèces : un champ lisse ajouté au programme de
// sommets du pelage, dans la pose de repos (avant le squelette : il suit la maman debout, couchée, qui marche). Il
// arrondit les flancs et fait descendre le ventre, en arrière des côtes, sans toucher au dos, aux pattes ni aux mamelles.
// Les mèches et les couches de poil reprennent ce programme : elles suivent. La forme est mesurée sur chaque modèle
// (hanches, épaules, ventre, dos) : un teckel et un dogue ont chacun le leur. À zéro, rien n'est calculé.

import * as THREE from 'three';

import { skinCount } from './furLocks.js';

/** Où : le centre (part de hanches → épaules ; du ventre → dos) et les rayons (mêmes unités ; en demi-largeurs). */
const FIELD = { at: 0.42, up: 0.14, long: 0.6, tall: 0.88, wide: 3.2 };
/** De combien, à la fin de l'attente : les flancs (part de leur largeur), le ventre qui descend (part du tronc). */
const GROWTH = {
  dog: { side: 0.7, drop: 0.42 },
  cat: { side: 0.8, drop: 0.42 },
  rabbit: { side: 0.62, drop: 0.3 },
  horse: { side: 0.55, drop: 0.3 },
  cow: { side: 0.48, drop: 0.22 },
  sheep: { side: 0.42, drop: 0.2 },
  goat: { side: 0.7, drop: 0.32 },
};
/** Le ventre ne descend pas plus bas que cette part de sa hauteur au-dessus du sol (teckel, lapin). */
const CLEAR = 0.5;
/** Couchée, le ventre s'étale au lieu de descendre. */
const LYING = { side: 1.12, drop: 0.3 };
const TRUNK = /^(root|pelvis|spine\d?|chest|breathe|ribs)$/i;
const HIP = /^(femur|HL2|HR2)/;
const SHOULDER = /^(humerus|FL2|FR2)/;
/** La tranche du tronc où l'on mesure le ventre et le dos (entre les pattes). */
const SLICE = [0.3, 0.62];

/** Les réglages d'un ventre : centre et flancs (x, y, z, part), inverses des rayons et descente (1/x, 1/y, 1/z, m). */
export const bellyUniforms = () => ({
  rbAt: { value: new THREE.Vector4(0, 0, 0, 0) },
  rbR: { value: new THREE.Vector4(1, 1, 1, 0) },
});

const PARS = /* glsl */ `
uniform vec4 rbAt;
uniform vec4 rbR;`;

// La normale suit la bosse (sans quoi le ventre gonflé gardait les ombres d'un ventre plat).
const NORMAL_V = /* glsl */ `
if (rbAt.w > 0.0) {
  vec3 rbE = position - rbAt.xyz;
  vec3 rbQ = rbE * rbR.xyz;
  float rbS = max(0.0, 1.0 - dot(rbQ, rbQ));
  vec3 rbN = objectNormal;
  vec3 rbG = -4.0 * rbS * rbQ * rbR.xyz * (rbAt.w * rbE.x * rbN.x - rbR.w * rbN.y);
  objectNormal = normalize(rbN - vec3(rbAt.w * rbS * rbS * rbN.x, 0.0, 0.0) - rbG);
}`;

const SHIFT_V = /* glsl */ `
if (rbAt.w > 0.0) {
  vec3 rbP = (position - rbAt.xyz) * rbR.xyz;
  float rbW = max(0.0, 1.0 - dot(rbP, rbP));
  transformed += rbW * rbW * vec3(rbAt.w * position.x, -rbR.w, 0.0);
}`;

/** Ajoute le ventre à un programme de pelage (onBeforeCompile) ; ses réglages sont dans les uniformes de l'espèce. */
export function addBelly(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${PARS}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${NORMAL_V}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SHIFT_V}`);
}

/** Le même déplacement, pour un sommet au repos (le doigt et la main touchent le ventre là où on le voit). */
export function bellyShift(u, v) {
  const c = u.rbAt.value;
  if (c.w <= 0) return v;
  const r = u.rbR.value;
  const s = Math.max(0, 1 - ((v.x - c.x) * r.x) ** 2 - ((v.y - c.y) * r.y) ** 2 - ((v.z - c.z) * r.z) ** 2);
  v.y -= s * s * r.w;
  v.x += s * s * c.w * v.x;
  return v;
}

/** La place d'un os au repos, dans le repère de la peau. */
function boneRest(mesh, name) {
  const i = mesh.skeleton.bones.findIndex((b) => name.test(b.name));
  if (i < 0) return null;
  const m = mesh.skeleton.boneInverses[i].clone().invert();
  return new THREE.Vector3().applyMatrix4(m).applyMatrix4(mesh.bindMatrix.clone().invert());
}

/** Le tronc de ce modèle, mesuré sur sa peau : { hip, shoulder, belly, back, half }, ou null. */
export function trunkOf(mesh) {
  const hip = boneRest(mesh, HIP);
  const shoulder = boneRest(mesh, SHOULDER);
  if (!hip || !shoulder) return null;
  const { position: p, skinIndex, skinWeight } = mesh.geometry.attributes;
  const isTrunk = mesh.skeleton.bones.map((b) => TRUNK.test(b.name));
  const [from, to] = SLICE.map((k) => hip.z + (shoulder.z - hip.z) * k);
  const out = { hip: hip.z, shoulder: shoulder.z, belly: Infinity, back: -Infinity, half: 0 };
  for (let i = 0, n = skinCount(mesh.geometry); i < n; i++) {
    const z = p.getZ(i);
    if (z < from || z > to) continue;
    let w = 0;
    for (let k = 0; k < 4; k++) if (isTrunk[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k);
    if (w < 0.6) continue;
    out.belly = Math.min(out.belly, p.getY(i));
    out.back = Math.max(out.back, p.getY(i));
    out.half = Math.max(out.half, Math.abs(p.getX(i)));
  }
  return out.half > 0 ? out : null;
}

/** Pose le champ sur ce tronc. Renvoie de combien le ventre descend à terme (m). */
function fit(u, T, { drop }) {
  const L = T.shoulder - T.hip;
  const H = T.back - T.belly;
  u.rbAt.value.set(0, T.belly + H * FIELD.up, T.hip + L * FIELD.at, 0);
  u.rbR.value.set(1 / (T.half * FIELD.wide), 1 / (H * FIELD.tall), 1 / (L * FIELD.long), 0);
  return Math.min(H * drop, Math.max(0, T.belly) * CLEAR);
}

/**
 * Donne un ventre à ce modèle : model.setBelly(k, lying) — k : la rondeur (0 : rien ; 1 : à terme) ; lying : couchée —
 * et model.spreadBelly(k) : le ventre posé au sol s'élargit, qu'elle attende un petit ou non (la vache couchée,
 * cowRest.js).
 * Mesuré seulement la première fois qu'il s'arrondit.
 */
export function giveBelly(model, uniforms, species) {
  const g = GROWTH[species];
  const now = { round: 0, lying: false, spread: 0 };
  let side = 0;
  let drop = null;
  const measure = () => {
    const mesh = model.coatMesh;
    const T = trunkOf(mesh);
    side = T ? g.side : 0;
    drop = T ? fit(uniforms, T, g) : 0;
    mesh.getVertexPosition = function getVertexPosition(i, v) {
      THREE.Mesh.prototype.getVertexPosition.call(this, i, v);
      return this.applyBoneTransform(i, bellyShift(uniforms, v));
    };
  };
  const shape = () => {
    if (drop === null && now.round <= 0 && now.spread <= 0) return;
    if (drop === null) measure();
    uniforms.rbAt.value.w = side * Math.max(0, now.round * (now.lying ? LYING.side : 1), now.spread * LYING.side);
    uniforms.rbR.value.w = drop * Math.max(0, now.round * (now.lying ? LYING.drop : 1));
  };
  model.setBelly = (k, lying = false) => {
    now.round = k;
    now.lying = lying;
    shape();
  };
  model.spreadBelly = (k) => {
    if (k === now.spread) return;
    now.spread = k;
    shape();
  };
}
