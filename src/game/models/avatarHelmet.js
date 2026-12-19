// Bombe et sangles posées sur un personnage réaliste : à la place mesurée sur son crâne (avatarOutfit.fitHelmet), dans
// le repère de la tête du jeu. Les personnages dessinés gardent avatarHair.helmetFit.
import * as THREE from 'three';

import { nylonMat, steelMat } from './tackModels.js';

let buckle = null;
function buckleShape() {
  if (!buckle) {
    buckle = new THREE.TorusGeometry(0.0062, 0.0016, 4, 10).rotateY(Math.PI / 2);
    buckle.userData.shared = true;
  }
  return buckle;
}

/** Pose la bombe (tackModels.helmetModel) sur la tête de a ; renvoie ses sangles, ou null si a n'a pas de vrai crâne. */
export function wearRealHelmet(a, helmet) {
  const head = a.realHead;
  if (!head) return null;
  const { c, tilt, scale } = head.helmet;
  const toHead = head.rest.clone().invert();
  const unit = new THREE.Vector3().setFromMatrixScale(toHead).x;
  helmet.position.copy(c).applyMatrix4(toHead);
  helmet.rotation.x = tilt;
  helmet.scale.setScalar(scale * unit);
  a.head.add(helmet);
  for (const m of helmet.userData.harness ?? []) m.visible = false;
  const straps = new THREE.Group();
  straps.name = 'helmetStraps';
  if (head.straps) {
    for (const geo of head.straps.geometries) {
      const strap = new THREE.Mesh(geo, nylonMat(0x1a1a1a));
      strap.receiveShadow = true;
      straps.add(strap);
    }
    for (const p of head.straps.buckles) {
      const b = new THREE.Mesh(buckleShape(), steelMat());
      b.position.copy(p);
      straps.add(b);
    }
    straps.applyMatrix4(toHead);
  }
  a.head.add(straps);
  return straps;
}
