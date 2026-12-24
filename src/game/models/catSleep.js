// Le chat qui dort (catReal.js, par-dessus ses clips) : on doit reconnaître un chat, vu de dessus comme de côté.
// En miche (clip « lie », le ventre au sol) : le menton descend vers les pattes.
// Roulé en rond (clip « sleep », couché sur le flanc) : le clip enfouissait la tête dans le flanc, de loin une boule sans
// tête. Le cou la relève au-dessus des pattes et elle se redresse, le nez contre le flanc, les deux oreilles dehors.

import * as THREE from 'three';

/**
 * lift : ce que le cou la relève (rad, os par os ; part kitten chez le chaton, à grosse tête) ; upright : 0 couchée sur
 * la joue, 1 droite ; turn : tournée le long du flanc (rad) ; nod : le nez baissé (rad).
 */
export const CURL = { lift: [0.42, 0.42], kitten: 0.65, upright: 0.85, turn: -0.5, nod: 0.3 };
/** Part des sommes où il se roule en rond, plutôt qu'en miche. */
export const CURL_CHANCE = 0.25;
/** En miche : ce que le cou descend (rad, os par os) et ce que la tête se relève d'autant, le menton à plat. */
export const LOAF = { neck: [0.42, 0.42], head: -0.72 };
const NECK = ['neck1', 'neck2'];
// Les os autour du milieu de la boule.
const BALL = ['pelvis', 'neck1', 'toesL', 'toesR'];
const PITCH = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _left = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _seen = new THREE.Quaternion();
const _target = new THREE.Quaternion();
const _outside = new THREE.Quaternion(); // (du monde au repère du chat)

/** En miche : le menton descend vers les pattes. k : 0 éveillé → 1 endormi. */
export function lowerHead(anim, k) {
  NECK.forEach((name, i) => anim.turn(anim.model.bone(name), PITCH, k * LOAF.neck[i]));
  anim.turn(anim.model.head, PITCH, k * LOAF.head);
}

/** Orientation d'un os dans le repère du chat, écrite dans out. */
const inCat = (bone, out) => bone.getWorldQuaternion(out).premultiply(_outside);

/** Tourne un os autour d'un axe du chat tel qu'il est posé maintenant. */
function turnNow(bone, axis, angle) {
  axis.applyQuaternion(inCat(bone.parent, _seen).invert());
  bone.quaternion.premultiply(_seen.setFromAxisAngle(axis, angle));
  bone.updateMatrixWorld(true);
}

/** Relève la tête : chaque os du cou bascule vers le haut, dans le plan qui le relie à elle. */
function liftNeck(model, amount) {
  NECK.forEach((name, i) => {
    const bone = model.bone(name);
    _from.setFromMatrixPosition(bone.matrixWorld);
    _to.setFromMatrixPosition(model.head.matrixWorld).sub(_from).applyQuaternion(_outside);
    turnNow(bone, _axis.set(-_to.z, 0, _to.x).normalize(), amount * CURL.lift[i]);
  });
}

/** L'orientation d'une tête droite, tournée comme elle l'est (rest : son orientation au repos), écrite dans _target. */
function uprightHead(head, rest) {
  _ahead.set(0, 0, 1).applyQuaternion(inCat(head, _seen).multiply(_target.copy(rest).invert()));
  const heading = Math.atan2(_ahead.x, _ahead.z) + CURL.turn;
  const flat = Math.cos(CURL.nod);
  _ahead.set(Math.sin(heading) * flat, -Math.sin(CURL.nod), Math.cos(heading) * flat);
  _left.crossVectors(UP, _ahead).normalize();
  _basis.makeBasis(_left, _to.crossVectors(_ahead, _left), _ahead);
  return _target.setFromRotationMatrix(_basis).multiply(rest);
}

/** La tête sort du flanc. k : 0 pas encore roulé → 1 roulé en rond. Matrices du squelette à jour à l'entrée. */
export function raiseHead(anim, k) {
  const { model, base } = anim;
  const { head } = model;
  model.root.getWorldQuaternion(_outside).invert();
  liftNeck(model, k * (model.kitten ? CURL.kitten : 1));
  uprightHead(head, base.rotW[base.index.get('head')]);
  inCat(head, _seen).slerp(_target, k * CURL.upright);
  head.quaternion.copy(inCat(head.parent, _target).invert().multiply(_seen));
  head.updateMatrixWorld(true);
}

/** Roulé en rond, il n'est plus au-dessus du milieu du chat debout : la tache d'ombre suit son corps et s'arrondit. */
export function followContact({ model }, k) {
  const { contact, root } = model;
  const { standing } = contact.userData;
  const round = Math.sqrt(standing.x * standing.z);
  _from.set(0, 0, 0);
  for (const name of BALL) _from.add(_to.setFromMatrixPosition(model.bone(name).matrixWorld));
  root.worldToLocal(_from.divideScalar(BALL.length)).multiplyScalar(k);
  contact.position.set(_from.x, contact.position.y, _from.z);
  contact.scale.set(standing.x + (round - standing.x) * k, 1, standing.z + (round - standing.z) * k);
}
