// Bombe et sangles posées sur un personnage réaliste : à la place mesurée sur son crâne (avatarOutfit.fitHelmet), dans
// le repère de la tête du jeu. Les personnages dessinés gardent avatarHair.helmetFit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { nylonMat, steelMat } from './tackModels.js';

let buckle = null;
function buckleShape() {
  if (!buckle) {
    buckle = new THREE.TorusGeometry(0.0062, 0.0016, 4, 10).rotateY(Math.PI / 2);
    buckle.userData.shared = true;
  }
  return buckle;
}

const merged = new WeakMap(); // sangles mesurées → les deux formes fondues

/** Sangles d'un personnage en deux formes (nylon, métal) : deux appels de dessin au lieu de sept. */
function strapShapes(measured) {
  if (!merged.has(measured)) {
    const place = new THREE.Matrix4();
    const strapGeo = mergeGeometries(measured.geometries);
    const buckleGeo = mergeGeometries(measured.buckles.map((p) => buckleShape().clone().applyMatrix4(place.makeTranslation(p.x, p.y, p.z))));
    for (const g of [strapGeo, buckleGeo]) g.userData = { shared: true };
    merged.set(measured, { strapGeo, buckleGeo });
  }
  return merged.get(measured);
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
  if (head.straps && !helmet.userData.noStraps) {
    const { strapGeo, buckleGeo } = strapShapes(head.straps);
    const strap = new THREE.Mesh(strapGeo, nylonMat(0x1a1a1a));
    strap.receiveShadow = true;
    straps.add(strap, new THREE.Mesh(buckleGeo, steelMat()));
    straps.applyMatrix4(toHead);
  }
  a.head.add(straps);
  return straps;
}
