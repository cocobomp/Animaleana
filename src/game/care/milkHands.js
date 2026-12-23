// Nos deux mains à la traite : mains entières (petHand.js), poignet, avant-bras nu et manche retroussée, qui viennent
// de notre côté de l'image — la gauche par la gauche, la droite par la droite. Chaque poing serre le haut de son
// trayon, pouce en haut ; le bout reste libre, d'où sort le lait.

import * as THREE from 'three';

import { petHand } from './petHand.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
const FOREARM = 0.1; // avant-bras nu, du poignet à la manche (m, main de taille 1)
const HELD = v3(0.034, 0.022, 0); // creux du poing, dans le repère de la main
const HELD_RADIUS = 0.0135; // ce que ce creux entoure
const HOLD = 0.55; // doigts refermés sur le trayon
const SQUEEZE = 0.2; // en plus, quand on presse

/** D'où vient le bras, vu de l'écran : part de côté, part vers nous, part vers le bas. */
const ARM = { L: [0.8, 0.62, -0.25], R: [0.62, 0.78, -0.42] };

/** keep : ce qu'on crée, à libérer ; colors : peau et manche ; held : grosseur du trayon (rayon, m). */
export function milkHands(keep, { colors, held }) {
  const size = Math.max(0.9, Math.min(1.3, held / HELD_RADIUS));
  const hands = {};
  for (const side of ['L', 'R']) {
    const hand = petHand(keep, { ...colors, grip: HOLD, forearm: FOREARM });
    // (la main gauche est le miroir de la droite)
    hand.scale.set(size, side === 'L' ? -size : size, size);
    hands[side] = hand;
  }

  /** Pose une main : at, le point serré sur le trayon ; press : 0 (tient) → 1 (presse). */
  function place(side, at, { camera, press }) {
    const hand = hands[side];
    const [aside, near, down] = ARM[side];
    const right = v3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
    const toCam = v3().crossVectors(right, UP);
    const elbow = right.multiplyScalar(side === 'L' ? -aside : aside).addScaledVector(toCam, near).addScaledVector(UP, down);
    const x = elbow.normalize().negate();
    const z = UP.clone().addScaledVector(x, -x.y).normalize();
    const y = v3().crossVectors(z, x);
    hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    hand.userData.pose({ curl: HOLD + SQUEEZE * press, thumb: 0.9 });
    hand.position.copy(at).sub(HELD.clone().multiply(hand.scale).applyQuaternion(hand.quaternion));
  }
  return { hands, place };
}
