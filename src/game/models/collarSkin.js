// 🐕 Le collier du chien suit la peau de son cou. Porté par l'os du cou, l'anneau restait droit quand le chien se couche,
// dort ou s'assoit : la peau, partagée entre plusieurs os, se plie plus bas que lui, et le collier flottait au-dessus de
// la nuque. Ici chaque morceau de la bande prend les os de la peau juste sous lui ; boucle, médaille et anneau de laisse,
// ceux de la bande à leur place.

import * as THREE from 'three';

import { BIGGER } from './nameMedal.js';

const TURNS = 24; // (places mesurées autour du cou)
const NEAREST = 6; // (points de peau regardés à chaque place)
const SOFT = [[0, 0.4], [1, 0.2], [2, 0.1]]; // (une place compte aussi ses voisines : la bande ne fait pas de coude)
const BONES = 4; // (os par point)
const CLOSE = 0.004; // (m : un point tout contre la bande ne prend pas tout)

const _p = new THREE.Vector3();

const addTo = (sum, bone, w) => sum.set(bone, (sum.get(bone) ?? 0) + w);

/** Les quatre os qui comptent le plus, leurs parts ramenées à un. */
function strongest(sum) {
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, BONES);
  const all = top.reduce((s, [, w]) => s + w, 0) || 1;
  return top.map(([bone, w]) => [bone, w / all]);
}

/** Les os de la peau au repos autour du point q. */
function skinBones({ position, skinIndex, skinWeight }, q) {
  const near = [];
  for (let i = 0; i < position.count; i++) {
    const d = _p.fromBufferAttribute(position, i).distanceToSquared(q);
    if (near.length === NEAREST && d >= near[NEAREST - 1][0]) continue;
    near.push([d, i]);
    near.sort((a, b) => a[0] - b[0]);
    if (near.length > NEAREST) near.pop();
  }
  const sum = new Map();
  for (const [d, i] of near) {
    const pull = 1 / (Math.sqrt(d) + CLOSE);
    for (let k = 0; k < BONES; k++) addTo(sum, skinIndex.getComponent(i, k), skinWeight.getComponent(i, k) * pull);
  }
  return new Map(strongest(sum));
}

/** Les os de la bande tout autour du cou, adoucis : (angle) => [[os, part]…] ; 0 : la nuque, π : la gorge. */
function bandBones(skin, atRest, { rx, ry }) {
  const raw = Array.from({ length: TURNS }, (_, k) => {
    const a = (k / TURNS) * Math.PI * 2;
    return skinBones(skin, new THREE.Vector3(Math.sin(a) * rx, Math.cos(a) * ry, 0).applyMatrix4(atRest));
  });
  const soft = raw.map((_, k) => {
    const sum = new Map();
    for (const [step, part] of SOFT) {
      for (const j of [k - step, k + step]) for (const [bone, w] of raw[(j + TURNS) % TURNS]) addTo(sum, bone, w * part);
    }
    return sum;
  });
  return (angle) => {
    const f = ((angle / (Math.PI * 2)) * TURNS + TURNS) % TURNS;
    const k = Math.floor(f) % TURNS;
    const sum = new Map();
    for (const [bone, w] of soft[k]) addTo(sum, bone, w * (1 - (f % 1)));
    for (const [bone, w] of soft[(k + 1) % TURNS]) addTo(sum, bone, w * (f % 1));
    return strongest(sum);
  };
}

/** La pièce, mise dans le repère de l'anneau (rel), liée au squelette. bonesOf(point) : ses os. */
function tie(model, mesh, { rel, atRest, bonesOf }) {
  const { geometry, userData } = mesh;
  geometry.applyMatrix4(rel);
  const place = geometry.attributes.position.clone();
  geometry.applyMatrix4(atRest);
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.scale.setScalar(1);
  const tied = model.skinGear(mesh);
  tied.userData = { ...userData };
  const { skinIndex, skinWeight } = tied.geometry.attributes;
  for (let i = 0; i < place.count; i++) {
    const bones = bonesOf(_p.fromBufferAttribute(place, i));
    for (let k = 0; k < BONES; k++) {
      skinIndex.setComponent(i, k, bones[k]?.[0] ?? 0);
      skinWeight.setComponent(i, k, bones[k]?.[1] ?? 0);
    }
  }
  return tied;
}

/** Le repère de l'anneau sur le chien au repos : z le long du cou, y vers la nuque. */
export function ringAtRest({ rest: { center, axis } }) {
  const x = new THREE.Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
  return new THREE.Matrix4().makeBasis(x, axis.clone().cross(x), axis).setPosition(center);
}

function tieDogCollar(model, ring, { collar, rx, ry }) {
  const atRest = ringAtRest(collar);
  const around = bandBones(model.coatMesh.geometry.attributes, atRest, { rx, ry });
  const angleOf = (p) => Math.atan2(p.x / rx, p.y / ry);
  return [...ring.children].map((mesh) => {
    if (mesh.userData.collarMedal) mesh.scale.setScalar(BIGGER);
    mesh.updateMatrix();
    const whole = mesh.userData.collarBand ? null : around(angleOf(mesh.position));
    return tie(model, mesh, { rel: mesh.matrix.clone(), atRest, bonesOf: (p) => whole ?? around(angleOf(p)) });
  });
}

/**
 * Lie à la peau du cou l'anneau tout fait d'un collier ou d'un accessoire du salon. ring : ses pièces (bande, boucle,
 * médaille, grelot…) ; collar : la mesure du cou (dogFit.collar) ; rx, ry : les demi-largeurs de la bande. Renvoie les
 * pièces liées ; l'anneau reste, vide. (Le chat a sa façon : catReal.js. Les autres gardent l'anneau sur l'os.)
 */
export function tieCollar(model, ring, { collar, rx, ry }) {
  if (model.skinCollar) return model.skinCollar(ring, rx, ry);
  return model.realDog ? tieDogCollar(model, ring, { collar, rx, ry }) : [];
}
