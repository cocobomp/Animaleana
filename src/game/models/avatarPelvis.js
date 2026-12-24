// Le bassin d'un personnage, à part du buste : il bascule, tourne et passe d'une jambe sur l'autre pendant que les
// épaules font l'inverse (hanche sortie à l'arrêt, hanches et épaules opposées en marchant). Avant, un seul bloc allait
// des cuisses au cou : il marchait et attendait comme un mannequin.
// a.hips : la pose du bassin à cette image (repère du personnage, 0 au repos). moveHips la porte sur les hanches et le
// pied du buste, turnPelvis sur les os du bassin et de la taille, plantFeet remet les pieds là où ils sont posés.
import * as THREE from 'three';

import { LEG } from './avatarMotion.js';
import { footTo, legReach } from './avatarRig.js';

const HIP_X = 0.095;
const HIP_Y = 0.82;
/** Part du penché du buste que prend le bassin, et part du bassin que garde la taille : la colonne plie en trois. */
const LEAN_SHARE = 0.45;
const WAIST_SHARE = 0.5;
/** Le genou regarde vers la pointe du pied, à moitié, et un peu vers l'extérieur. */
const KNEE_FOLLOW = 0.55;
const KNEE_OUT = 0.05;
/**
 * Jambe presque tendue : elle s'allonge de moins en moins au lieu de se bloquer d'un coup (le genou ne claque pas) ;
 * soft et short (m), debout, puis en marchant. Debout, la jambe qui porte est presque droite.
 */
const SOFT = { still: 0.004, moving: 0.022 };
const SHORT = { still: 0.0008, moving: 0.004 };
const LONG = LEG.thigh + LEG.shin;

const REST = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 };
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _pole = new THREE.Vector3();

/** Le bassin et la taille : deux groupes au pied du buste (sans réglage, ils le suivent comme avant). */
export function addPelvis(a) {
  a.pelvis = new THREE.Group();
  a.waist = new THREE.Group();
  a.torso.add(a.pelvis, a.waist);
}

/** Pose du bassin à cette image, remise à zéro (la marche et l'attente y ajoutent la leur). */
export function clearHips(a) {
  a.hips = Object.assign(a.hips ?? {}, REST);
  return a.hips;
}

const hipsTurn = (h, lean) => _q.setFromEuler(_e.set(h.pitch + lean * LEAN_SHARE, h.yaw, h.roll));

/** Place les hanches et le pied du buste d'après a.hips. */
export function moveHips(a) {
  const h = a.hips ?? clearHips(a);
  a.torso.position.set(h.x, HIP_Y + h.y, h.z);
  hipsTurn(h, 0);
  a.legs.forEach((leg, i) => {
    leg.position.set(i === 0 ? HIP_X : -HIP_X, 0, 0).applyQuaternion(_q).add(a.torso.position);
  });
}

/** Tourne les os du bassin et de la taille (enfants du buste : on retire ce que le buste leur donne). */
export function turnPelvis(a) {
  if (!a.pelvis || !a.hips) return;
  hipsTurn(a.hips, a.torso.rotation.x);
  _qi.copy(a.torso.quaternion).invert();
  a.pelvis.quaternion.multiplyQuaternions(_qi, _q);
  a.waist.quaternion.identity().slerp(a.pelvis.quaternion, WAIST_SHARE);
}

/** Bassin et hanches au repos (à cheval, avant de mesurer un corps…). */
export function restHips(a) {
  clearHips(a);
  moveHips(a);
  a.pelvis?.quaternion.identity();
  a.waist?.quaternion.identity();
}

/** Distance hanche → cheville adoucie près de la jambe tendue ; go : 0 debout, 1 en marchant. */
function softReach(d, go) {
  const soft = SOFT.still + (SOFT.moving - SOFT.still) * go;
  const reach = LONG - SHORT.still - (SHORT.moving - SHORT.still) * go;
  const from = reach - soft;
  return d <= from ? d : reach - soft * Math.exp((from - d) / soft);
}

/** Jambe i : cheville au-dessus du sol en (x, y, z), pied tourné de yaw et déroulé de roll. */
export function placeLeg(a, i, foot) {
  _p.set(foot.lx, foot.ly - a.root.position.y / a.root.scale.y, foot.lz);
  const hip = a.legs[i].position;
  const d = _p.distanceTo(hip);
  if (d > 1e-4) _p.sub(hip).multiplyScalar(softReach(d, Math.min(1, (a.gait?.v ?? 0) * 0.7) ** 2) / d).add(hip);
  const knee = foot.lyaw * KNEE_FOLLOW + (i === 0 ? KNEE_OUT : -KNEE_OUT);
  legReach(a, i, _p, _pole.set(Math.sin(knee), 0, Math.cos(knee)));
  footTo(a, i, _q.setFromEuler(_e.set(foot.roll, foot.lyaw, 0)));
}

/** Les deux pieds, là où la marche ou l'arrêt les a posés (à refaire dès que le bassin a bougé). */
export function plantFeet(a) {
  a.gait?.feet.forEach((foot, i) => placeLeg(a, i, foot));
}
