// Sommeil des chiens : en rond, couché sur le flanc — dos courbé, pattes repliées contre le ventre, queue ramenée autour,
// tête posée devant. (Le clip couché des petits chiens les aplatissait comme une peau ; le basset y flottait.)
// La pose se calcule une fois par forme de race, sur le squelette au repos, puis se fond par-dessus les clips.
import * as THREE from 'three';

import { skinCount } from './furLocks.js';

const DEG = Math.PI / 180;
/** Inclinaison de chaque os du tronc dans le plan du chien (degrés, positif : vers le ventre), par modèle. */
const BEND = {
  shiba: { pelvis: -48, spine1: -8, spine2: 26, chest: 52 },
  jack: { pelvis: -62, spine1: -6, spine2: 38, chest: 72 },
};
/** Dos long (teckel, corgi, basset) : courbé davantage, en degrés par longueur de dos au-delà de 1. */
const LONG_BEND = { pelvis: -55, spine1: -8, spine2: 30, chest: 55 };
/** Le chien bascule sur le flanc. */
const ROLL = 68;
/** Tête à plat, menton au sol : le museau revient vers les pattes (degrés depuis l'avant), un peu baissé. */
const HEAD = { turn: 130, dip: 12 };
/** Part du chemin, du poitrail à la tête, faite par chaque os de l'encolure. */
const NECK = {
  shiba: { neck1: 0.15, neck2: 0.62, head: 1 },
  jack: { neck1: 0.42, neck2: 0.92, head: 1 },
};
/** Membres repliés : direction de chaque segment dans le plan du chien (degrés, 0 : vers l'avant, 90 : ventre, 180 : arrière). */
const HIND = { pivot: 36, knee: 162, fetlock: 28, paw: 20 };
const FORE = { pivot: 156, knee: 34, fetlock: 120, paw: 110 };
/** Hauteur des pattes au-dessus du sol (m, membre d'épaisseur 1) : celles du flanc au sol, les autres posées dessus ; pente la plus forte. */
const PAW_UP = { shiba: { under: 0.052, over: 0.085 }, jack: { under: 0.032, over: 0.07 } };
const MAX_FALL = 0.6;
/** Queue, de la base à la pointe : elle suit la croupe puis revient devant les pattes. */
const TAIL = [95, -15];
/** Hauteur où elle se pose (m) : sa pointe pend encore chez le petit modèle ; un panache est épais. */
const TAIL_UP = { shiba: 0.035, jack: 0.11, plume: 0.13 };
const KEPT_TAILS = new Set(['stub', 'screw']);
const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);

const nod = (deg) => new THREE.Quaternion().setFromAxisAngle(AX, deg * DEG);
const swing = (deg) => new THREE.Quaternion().setFromAxisAngle(AY, deg * DEG);
const lean = (deg) => new THREE.Quaternion().setFromAxisAngle(AZ, deg * DEG);
/** Direction au ras du sol pour un chien couché sur le flanc side (degrés, 0 : devant lui, 90 : son ventre, 180 : derrière), et sa chute. */
const way = (side, deg, fall) => new THREE.Vector3(-side * Math.sin(deg * DEG) * Math.cos(fall * DEG), -Math.sin(fall * DEG), Math.cos(deg * DEG) * Math.cos(fall * DEG));
const steepest = (drop) => Math.max(-MAX_FALL, Math.min(MAX_FALL, drop));
/** Place d'un os dans le repère du modèle. */
const placeOf = (model, b) => model.root.worldToLocal(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));

/** Pose un squelette dans le repère du modèle : orientation de chaque os par rapport à celle du repos. */
class Poser {
  constructor(model, side) {
    this.model = model;
    this.side = side;
    this.roll = lean(-side * ROLL);
    model.root.updateMatrixWorld(true);
    const upright = model.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.rest = new Map(model.bones.map((b) => [b, b.getWorldQuaternion(new THREE.Quaternion()).premultiply(upright)]));
  }

  /** Orientation courante de l'os dans le repère du modèle. */
  now(b) {
    return this.rest.has(b) ? this.now(b.parent).multiply(b.quaternion) : new THREE.Quaternion();
  }

  /** L'os prend l'orientation du repos tournée de by. */
  set(b, by) {
    b.quaternion.copy(this.now(b.parent).invert().multiply(by.clone().multiply(this.rest.get(b))));
  }

  /** L'os part dans la direction dir (repère du modèle), child étant l'os suivant. */
  aim(b, child, dir) {
    const from = child.position.clone().applyQuaternion(this.now(b)).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(from, dir.clone().normalize());
    b.quaternion.copy(this.now(b.parent).invert().multiply(turn.multiply(this.now(b))));
  }

  /** Incliné de deg dans le plan du chien, une fois couché sur le flanc. */
  lying(deg) {
    return this.roll.clone().multiply(nod(deg));
  }
}

/** Le chien couché sur le flanc : l'arc du dos, puis l'encolure qui ramène la tête à plat. */
function bendSpine(poser) {
  const { model, side } = poser;
  const long = Math.max(0, model.build.back - 1);
  const bend = Object.entries(BEND[model.kind]).map(([name, deg]) => [name, deg + long * LONG_BEND[name]]);
  poser.set(model.body, poser.roll);
  for (const [name, deg] of bend) poser.set(model.bone(name), poser.lying(deg));
  const chest = poser.lying(Object.fromEntries(bend).chest);
  const head = swing(-side * HEAD.turn).multiply(nod(HEAD.dip));
  for (const [name, part] of Object.entries(NECK[model.kind])) poser.set(model.bone(name), chest.clone().slerp(head, part));
  model.root.updateMatrixWorld(true);
}

/** Membres repliés contre le ventre, chaque patte posée à la hauteur du sol (floor). */
function foldLegs(poser, floor) {
  const { model, side } = poser;
  for (const [l, leg] of model.legs.entries()) {
    const plan = l < 2 ? FORE : HIND;
    const joints = [leg.pivot, leg.knee, leg.fetlock, leg.paw];
    const places = joints.map((b) => placeOf(model, b));
    const reach = places[0].distanceTo(places[1]) + places[1].distanceTo(places[2]) + places[2].distanceTo(places[3]);
    const up = PAW_UP[model.kind][leg.side === side ? 'under' : 'over'] * Math.max(1, model.build.legW);
    const drop = (places[0].y - floor - up) / reach;
    const fall = Math.asin(steepest(drop)) / DEG;
    [plan.pivot, plan.knee, plan.fetlock].forEach((deg, i) => poser.aim(joints[i], joints[i + 1], way(side, deg, fall)));
    poser.set(leg.paw, poser.lying(plan.paw));
  }
  model.root.updateMatrixWorld(true);
}

/**
 * Queue ramenée devant les pattes, posée au sol (floor) dès qu'elle l'atteint ; écourtée ou en tire-bouchon, elle garde
 * son port (carried).
 */
function wrapTail(poser, floor, carried) {
  const { model, side } = poser;
  const { tailBones, build } = model;
  if (KEPT_TAILS.has(build.tail)) {
    tailBones.forEach((b, i) => b.quaternion.copy(carried[i]));
    return;
  }
  const places = tailBones.map((b) => placeOf(model, b));
  let height = places[0].y - floor - (build.tail === 'flat' ? TAIL_UP.plume : TAIL_UP[model.kind]);
  for (let i = 0; i < tailBones.length - 1; i++) {
    const long = places[i].distanceTo(places[i + 1]);
    const drop = steepest(height / long);
    height -= drop * long;
    const f = i / Math.max(1, tailBones.length - 2);
    poser.aim(tailBones[i], tailBones[i + 1], way(side, TAIL[0] + (TAIL[1] - TAIL[0]) * f, Math.asin(drop) / DEG));
  }
}

/** Points de la peau (repère du modèle, un sommet sur step) ; only : os dont la peau compte (tous sans). */
function skinPoints(model, step, only = null) {
  const mesh = model.coatMesh;
  const toModel = model.root.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const count = skinCount(mesh.geometry); // (sans les mèches du contour : elles s'écrasent sous lui)
  const isWanted = (i) => !only || [0, 1, 2, 3].some((k) => skinWeight.getComponent(i, k) > 0.6 && only.has(skinIndex.getComponent(i, k)));
  const points = [];
  for (let i = 0; i < count; i += step) if (isWanted(i)) points.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(toModel));
  return points;
}

const lowest = (points) => points.reduce((low, p) => Math.min(low, p.y), Infinity);

/** Hauteur du sol sous le chien : son flanc s'y écrase de FLESH. */
function floorUnder(model) {
  const flank = new Set(model.bones.map((b, i) => (/^(pelvis|spine|chest|scap|femur|humerus)/.test(b.name) ? i : -1)));
  return lowest(skinPoints(model, 3, flank)) + FLESH;
}

/** L'encolure s'abaisse jusqu'à poser le menton à la hauteur floor. */
function restChin(model, floor) {
  const [neck, nape, head] = ['neck1', 'neck2', 'head'].map(model.bone);
  const only = new Set([model.bones.indexOf(head), model.bones.indexOf(model.bone('jaw'))]);
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let pass = 0; pass < 3; pass++) {
    const gap = lowest(skinPoints(model, 2, only)) - floor;
    if (Math.abs(gap) < 0.004) return;
    const reach = b.setFromMatrixPosition(head.matrixWorld).sub(a.setFromMatrixPosition(neck.matrixWorld));
    const flat = Math.max(0.02, Math.hypot(reach.x, reach.z));
    const down = Math.max(-CHIN_TURN, Math.min(CHIN_TURN, Math.atan2(gap / model.root.scale.y, flat)));
    const hinge = new THREE.Vector3(reach.z, 0, -reach.x).normalize();
    for (const [bone, turn] of [[neck, down], [nape, -down]]) {
      const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      const by = new THREE.Quaternion().setFromAxisAngle(hinge.clone().applyQuaternion(parent.invert()), turn);
      bone.quaternion.premultiply(by);
      bone.updateMatrixWorld(true);
    }
  }
}

/** Le flanc s'écrase au sol (m, chien de taille 1). */
const FLESH = 0.012;
/** Encolure : au plus tant par passe pour poser le menton (rad). */
const CHIN_TURN = 0.6;

/**
 * Pose « en rond » de cette forme de chien : [nom de l'os, place, rotation] de chaque os. side : flanc posé au sol ;
 * carried : port de queue de la race. Le squelette du modèle est rendu tel qu'il était.
 */
export function curlPose(model, { side, carried }) {
  const kept = model.bones.map((b) => [b, b.position.clone(), b.quaternion.clone()]);
  for (const b of model.bones) {
    b.position.copy(b.userData.restP);
    b.quaternion.copy(b.userData.restQ);
  }
  const poser = new Poser(model, side);
  bendSpine(poser);
  // (les cuisses repliées changent le point le plus bas : deux passes)
  for (let pass = 0; pass < 2; pass++) foldLegs(poser, floorUnder(model));
  wrapTail(poser, floorUnder(model), carried);
  model.root.updateMatrixWorld(true);
  restChin(model, floorUnder(model));
  const points = skinPoints(model, 2);
  const middle = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
  model.body.position.sub(middle.setY(lowest(points) + FLESH));
  const posed = model.bones.filter((b) => !/^(eye|lid|jaw|tongue)/.test(b.name));
  const pose = posed.map((b) => [b.name, b.position.clone(), b.quaternion.clone()]);
  for (const [b, p, q] of kept) {
    b.position.copy(p);
    b.quaternion.copy(q);
  }
  model.root.updateMatrixWorld(true);
  return pose;
}

/** Fond la pose par-dessus celle de l'image, au poids k. */
export function layCurl(model, pose, k) {
  for (const [name, p, q] of pose) {
    const b = model.bone(name);
    b.position.lerp(p, k);
    b.quaternion.slerp(q, k);
  }
  model.root.updateMatrixWorld(true);
}
