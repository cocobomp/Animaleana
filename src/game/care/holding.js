// Notre main sur ce qu'elle tient : la paume contre une surface (holdHand), ou le poing fermé sur un manche (holdBar). Le
// poignet se plie pour que le bras vienne de notre épaule (petHand.js shoulderFor).

import * as THREE from 'three';

import { HELD } from './realHand.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PALM = 0.012; // (m : la paume posée sur la surface, pas dedans)
const WRIST = 1.1; // (rad : un poignet ne se plie pas plus)
const BACK = v3(-1, 0, 0);
const FROM_BELOW = v3(-0.55, -0.6, -0.55); // (sans épaule connue)

const reach = (at, shoulder) => (shoulder ? at.clone().sub(shoulder) : FROM_BELOW.clone()).normalize();

/** Pose la main : son origine en `at` (repère monde), ses axes x (les doigts), y (la paume) et z (le pouce). */
function place(hand, at, [x, y, z]) {
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const { parent } = hand;
  if (parent) {
    parent.updateWorldMatrix(true, false);
    parent.worldToLocal(at);
    turn.premultiply(parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  }
  hand.position.copy(at);
  hand.quaternion.copy(turn);
}

/**
 * Le sens du bras, de la main vers l'épaule (repère monde, normé) : vers nous et vers la droite de l'image, un peu
 * vers le bas. Il ne dépend que de la caméra (pas d'une épaule fixe) : quand la main va jusqu'à sa bouche, le bras
 * suit sans s'allonger en travers de l'image ; il entre dans l'image par le bas à droite, presque à plat (la paume
 * reste à plat), et la manche, longue, sort toujours du cadre.
 */
export function armDir(sc) {
  const c = sc.camera;
  const right = v3(1, 0, 0).applyQuaternion(c.quaternion).setY(0).normalize();
  const toCam = v3(0, 0, 1).applyQuaternion(c.quaternion).setY(0).normalize();
  return right.multiplyScalar(0.62).addScaledVector(toCam, 0.72).add(v3(0, -0.3, 0)).normalize();
}

/** Plie le poignet : l'avant-bras part vers `shoulder` (repère monde), sans dépasser limit (rad). */
export function aimForearm(hand, shoulder, limit = WRIST) {
  const { forearm } = hand.userData;
  if (!forearm || !shoulder) return;
  forearm.parent.updateWorldMatrix(true, false);
  const to = forearm.parent.worldToLocal(shoulder.clone()).sub(forearm.position).normalize();
  const bend = new THREE.Quaternion().setFromUnitVectors(BACK, to);
  forearm.quaternion.identity().slerp(bend, Math.min(1, limit / Math.max(1e-6, BACK.angleTo(to))));
}

/** La paume contre une surface : posée en `grip`, tournée vers `toward` (direction monde), les doigts loin de l'épaule. */
export function holdHand(hand, grip, toward, shoulder = null) {
  const y = toward.clone().normalize();
  const fingers = reach(grip, shoulder);
  const x = fingers.addScaledVector(y, -fingers.dot(y)).normalize();
  place(hand, grip.clone().addScaledVector(y, -PALM), [x, y, v3().crossVectors(x, y)]);
  aimForearm(hand, shoulder);
}

/** Le poing fermé sur un manche qui passe en `at` ; axis (direction monde) : vers où pointe le côté du pouce. */
export function holdBar(hand, at, axis, shoulder = null) {
  const z = axis.clone().normalize();
  const fingers = reach(at, shoulder);
  const x = fingers.addScaledVector(z, -fingers.dot(z)).normalize();
  const y = v3().crossVectors(z, x);
  const size = hand.userData.size ?? 1;
  place(hand, at.clone().addScaledVector(x, -HELD.x * size).addScaledVector(y, -HELD.y * size), [x, y, z]);
  aimForearm(hand, shoulder);
}
