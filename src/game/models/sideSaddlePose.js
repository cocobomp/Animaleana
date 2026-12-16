// Pose du cavalier en amazone (src/sim/sideSaddle.js), après animateAvatarRide et l'ajustement au cheval réaliste
// (riderFit.js) : la jambe droite passe par-dessus le pommeau, genou plié devant, le pied contre l'épaule gauche.
// La gauche reste dans l'unique étrier (placée par riderFit) ; sans ajustement (cheval simple), elle descend le long
// du flanc gauche.
import * as THREE from 'three';

import { sideSaddleFeet } from '../../sim/sideSaddle.js';
import { legReach, footTo } from './avatarRig.js';

const RIGHT = 1;
const LEFT = 0;
// Pied droit : pointe vers l'avant et un peu vers la gauche, talon bas.
const RIGHT_FOOT = new THREE.Euler(-0.35, 0.45, 0);
const LEFT_FOOT = new THREE.Euler(-0.22, 0.28, 0);
// Buste : un rien tourné vers la droite (les épaules restent face à la route, les hanches vers la gauche).
const TORSO_TWIST = -0.08;

const _t = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();

function place(a, i, f, euler) {
  legReach(a, i, _t.set(f.x, f.y, f.z), _p.set(f.pole.x, f.pole.y, f.pole.z));
  footTo(a, i, _q.setFromEuler(euler));
}

/** R : demi-largeur du cheval (m, échelle comprise) ; fitted : la jambe gauche est déjà dans l'étrier (riderFit). */
export function sideSaddlePose(a, R, fitted) {
  const f = sideSaddleFeet(R);
  place(a, RIGHT, f.right, RIGHT_FOOT);
  if (!fitted) place(a, LEFT, f.left, LEFT_FOOT);
  a.torso.rotation.y = TORSO_TWIST;
}
