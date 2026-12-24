// Où est vraiment l'œil d'un animal, de notre côté, d'après son modèle (l'examen du vétérinaire y pointe sa lampe).

import * as THREE from 'three';

const EYE_BONE = /^eye[LR]$/;

function shapePoints(mesh) {
  const { count } = mesh.geometry.attributes.position;
  return Array.from({ length: count }, (_, i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
}

/** (certains chiens ont les yeux dans le maillage de leur robe : leurs os les disent) */
function bonePoints(root) {
  const points = [];
  root.traverse((o) => {
    if (o.isBone && EYE_BONE.test(o.name)) points.push(o.getWorldPosition(new THREE.Vector3()));
  });
  return points;
}

/** Le milieu de l'œil le plus proche de nous (monde, vue depuis +z), ou null si le modèle ne le dit pas. */
export function nearEye(model) {
  const mesh = model.eyeMesh ?? model.eyes;
  model.root.updateWorldMatrix(true, true);
  const points = mesh?.isMesh ? shapePoints(mesh) : bonePoints(model.root);
  if (!points.length) return null;
  const depths = points.map((p) => p.z);
  const middle = (Math.min(...depths) + Math.max(...depths)) / 2;
  const near = points.filter((p) => p.z >= middle);
  return near.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(near.length);
}
