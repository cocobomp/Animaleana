// Les os d'un oiseau tournés par le code (smallBirdReal.js) : chaque geste est une rotation autour d'un axe du corps
// de l'oiseau (dans son repère de repos : avant +z, haut +y, gauche +x, comme le GLB), quelle que soit l'orientation
// propre de l'os dans le fichier. On garde la rotation de repos de chaque os ; à chaque image, on repart d'elle.

import * as THREE from 'three';

/** Axes du corps (repère du GLB). */
export const AXIS = { pitch: new THREE.Vector3(1, 0, 0), yaw: new THREE.Vector3(0, 1, 0), roll: new THREE.Vector3(0, 0, 1) };

const _q = new THREE.Quaternion();

/**
 * Le gréement d'une copie du GLB : rig.reset() remet les os au repos, rig.turn(nom, axe, angle) tourne un os autour
 * d'un axe du corps (AXIS ou un vecteur), après les rotations déjà données à cette image.
 */
export function makeBirdRig(scene) {
  scene.updateMatrixWorld(true);
  const inv = new THREE.Quaternion();
  scene.getWorldQuaternion(inv).invert();
  const bones = new Map();
  scene.traverse((o) => {
    if (!o.isBone) return;
    // (la rotation de l'os dans le repère du corps, au repos : pour y ramener les axes du corps)
    const w = o.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
    bones.set(o.name, { bone: o, rest: o.quaternion.clone(), restPos: o.position.clone(), toLocal: w.invert() });
  });
  const axes = new Map();
  /** L'axe du corps exprimé dans le repère de l'os (mis en cache). */
  function localAxis(b, axis) {
    let m = axes.get(b);
    if (!m) axes.set(b, (m = new Map()));
    let a = m.get(axis);
    if (!a) m.set(axis, (a = axis.clone().applyQuaternion(b.toLocal).normalize()));
    return a;
  }
  return {
    has: (name) => bones.has(name),
    bone: (name) => bones.get(name)?.bone ?? null,
    reset() {
      for (const b of bones.values()) {
        b.bone.quaternion.copy(b.rest);
        b.bone.position.copy(b.restPos);
      }
    },
    turn(name, axis, angle) {
      const b = bones.get(name);
      if (!b || !angle) return;
      b.bone.quaternion.multiply(_q.setFromAxisAngle(localAxis(b, axis), angle));
    },
  };
}
