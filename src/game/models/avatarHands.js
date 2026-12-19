// Mains détendues des personnages réalistes : les doigts du GLB sont tendus ; au repos, chaque phalange se plie un peu
// vers la paume, le petit doigt plus que l'index.
import * as THREE from 'three';

/** Flexion (rad) des trois phalanges, pour l'index ; les suivants se plient un peu plus. */
const CURL = [0.22, 0.42, 0.28];
const FINGERS = { index: 0.8, middle: 1, ring: 1.2, pinky: 1.35 };

const at = (m) => new THREE.Vector3().setFromMatrixPosition(m);

/** Plie les doigts de skeleton ; boneRest : matrice de repos de chaque os (avant d'être accroché au jeu). */
export function curlFingers(skeleton, boneRest) {
  for (const s of ['l', 'r']) {
    const rest = (n) => boneRest.get(skeleton.getBoneByName(`${n}_${s}`));
    const [hand, index, pinky, middle, thumb] = ['hand', 'index_01', 'pinky_01', 'middle_01', 'thumb_03'].map(rest);
    if (!hand || !index || !pinky || !middle || !thumb) continue;
    const along = at(middle).sub(at(hand)).normalize();
    const axis = at(index).sub(at(pinky)).normalize();
    // Le pouce est du côté de la paume : il donne le sens de la flexion.
    const palm = new THREE.Vector3().crossVectors(axis, along);
    const turn = palm.dot(at(thumb).sub(at(middle))) > 0 ? 1 : -1;
    for (const [finger, share] of Object.entries(FINGERS)) {
      CURL.forEach((angle, k) => {
        const bone = skeleton.getBoneByName(`${finger}_0${k + 1}_${s}`);
        const parent = boneRest.get(bone?.parent);
        if (!parent) return;
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(parent));
        const local = axis.clone().applyQuaternion(q.invert());
        bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local, turn * angle * share));
      });
    }
  }
}
