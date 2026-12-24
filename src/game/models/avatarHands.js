// Mains des personnages réalistes : les doigts du GLB sont tendus ; au repos, chaque phalange se plie un peu vers la
// paume, le petit doigt plus que l'index ; en courant, aux rênes ou sur un outil, la main se ferme (gripFingers).
import * as THREE from 'three';

/** Flexion (rad) des trois phalanges, pour l'index ; les suivants se plient un peu plus. */
const CURL = [0.22, 0.42, 0.28];
const FINGERS = { index: 0.8, middle: 1, ring: 1.2, pinky: 1.35 };
/** Main fermée sans serrer : ce qui s'ajoute à la flexion (rad) ; le pouce passe devant. */
const GRIP = [0.85, 1, 0.6];
const THUMB_GRIP = [0.1, 0.35, 0.5];

const at = (m) => new THREE.Vector3().setFromMatrixPosition(m);

/**
 * Plie les doigts de skeleton ; boneRest : matrice de repos de chaque os (avant d'être accroché au jeu). Renvoie les
 * articulations de chaque main [gauche, droite], pour la refermer.
 */
export function curlFingers(skeleton, boneRest) {
  return ['l', 'r'].map((s) => {
    const joints = [];
    const rest = (n) => boneRest.get(skeleton.getBoneByName(`${n}_${s}`));
    const [hand, index, pinky, middle, thumb] = ['hand', 'index_01', 'pinky_01', 'middle_01', 'thumb_03'].map(rest);
    if (!hand || !index || !pinky || !middle || !thumb) return joints;
    const along = at(middle).sub(at(hand)).normalize();
    const axis = at(index).sub(at(pinky)).normalize();
    // Le pouce est du côté de la paume : il donne le sens de la flexion.
    const palm = new THREE.Vector3().crossVectors(axis, along);
    const turn = palm.dot(at(thumb).sub(at(middle))) > 0 ? 1 : -1;
    const bend = (finger, share, curl, grip) => curl.forEach((angle, k) => {
      const bone = skeleton.getBoneByName(`${finger}_0${k + 1}_${s}`);
      const parent = boneRest.get(bone?.parent);
      if (!parent) return;
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(parent));
      const local = axis.clone().applyQuaternion(q.invert());
      bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local, turn * angle * share));
      joints.push({ bone, rest: bone.quaternion.clone(), axis: local, angle: turn * grip[k] });
    });
    for (const [finger, share] of Object.entries(FINGERS)) bend(finger, share, CURL, GRIP);
    bend('thumb', 1, [0, 0, 0], THUMB_GRIP);
    return joints;
  });
}

const _turn = new THREE.Quaternion();
/** Referme une main (k : 0 détendue, 1 fermée). */
export function gripFingers(joints, k) {
  for (const j of joints) j.bone.quaternion.copy(j.rest).premultiply(_turn.setFromAxisAngle(j.axis, j.angle * k));
}

/** La main ne se referme que si cela se voit (part de la fermeture). */
const GRIP_STEP = 0.03;

/** Les mains se ferment et se rouvrent (a.life.grip : avatarRig.js). */
export function closeHands(a) {
  const { hands, grip } = a.body;
  const want = a.life?.grip;
  if (!hands || !want) return;
  for (let i = 0; i < 2; i++) {
    if (Math.abs(want[i] - grip[i]) < GRIP_STEP) continue;
    grip[i] = want[i];
    gripFingers(hands[i], grip[i]);
  }
}
