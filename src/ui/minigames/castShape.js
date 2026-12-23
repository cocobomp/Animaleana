// 📐 Les mesures d'un animal d'une scène (la rencontre, la naissance), pour le placer et le cadrer : du milieu du corps au
// nez et à la queue, sa hauteur, sa demi-largeur. Prises au repos, le nez vers +x (stage.js measure, duo.js).

import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const STRIDE = 5;

/** Sa boîte, prise sur ses sommets (celle du cheval, tirée de sphères, est bien trop large). */
export function trueBox(unit) {
  const box = new THREE.Box3();
  const v = V(0, 0, 0);
  unit.holder.updateMatrixWorld(true);
  unit.holder.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible || o.userData.shells) return;
    for (let i = 0; i < o.geometry.attributes.position.count; i += STRIDE) box.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld));
  });
  return box.isEmpty() ? unit.box : box;
}

export function shapeOf(unit, box = unit.box) {
  const { min, max } = box;
  const { x, z } = unit.holder.position;
  return {
    nose: unit.marks.muzzle.x - x,
    noseY: unit.marks.muzzle.y,
    front: max.x - x,
    tail: x - min.x,
    h: max.y,
    w: Math.max(max.z - z, z - min.z),
    len: max.x - min.x,
  };
}

/** Les points à garder dans l'image quand il est en (x, z), tourné vers heading. */
export function pointsAt(shape, x, z, heading, { head = 0.12 } = {}) {
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  const at = (ahead, y, side = 0) => V(x + fx * ahead + fz * side, y, z + fz * ahead - fx * side);
  const top = shape.h * (1 + head);
  return [
    at(shape.front, top), at(shape.front, 0), at(-shape.tail, shape.h * 0.8), at(-shape.tail, 0),
    at(0, 0, shape.w), at(0, 0, -shape.w), at(0, top, shape.w), at(0, top, -shape.w),
  ];
}

/** Un rond au sol de rayon r (ils y courent), jusqu'à la hauteur h. */
export function ringPoints(x, z, r, h) {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    out.push(V(x + Math.cos(a) * r, 0, z + Math.sin(a) * r), V(x + Math.cos(a) * r, h, z + Math.sin(a) * r));
  }
  return out;
}
