// Petites pièces des sangles de la tête (filet, licol en cuir) : boucle en métal et passant en cuir posés à plat sur
// une sangle, là où un vrai montant se règle. Une géométrie partagée par pièce, posée par une matrice.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Boucle : cadre (largeur, hauteur le long de la sangle, fil), ardillon ; passant : longueur, épaisseur en plus. */
export const BUCKLE = { w: 0.03, h: 0.022, wire: 0.0026, keeper: 0.012, keeperOut: 0.0018 };

let buckleGeo = null;
let keeperGeo = null;

/** Cadre rectangulaire de la boucle et son ardillon (repère : x en travers, y le long de la sangle, z vers dehors). */
export function buckleGeometry() {
  if (buckleGeo) return buckleGeo;
  const { w, h, wire } = BUCKLE;
  const bar = (sx, sy, x, y) => new THREE.BoxGeometry(sx, sy, wire).translate(x, y, 0);
  const parts = [
    bar(w, wire, 0, h / 2), bar(w, wire, 0, -h / 2),
    bar(wire, h, w / 2, 0), bar(wire, h, -w / 2, 0),
    // (ardillon : du milieu du haut vers le bas, couché sur la sangle)
    bar(wire * 0.7, h * 0.9, 0, 0).translate(0, 0, wire * 0.4),
  ];
  buckleGeo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  buckleGeo.userData.shared = true;
  return buckleGeo;
}

/** Passant : bande de cuir un peu plus large que la sangle, qui l'entoure (boîte arrondie aplatie). */
export function keeperGeometry(halfW, th) {
  keeperGeo ??= new Map();
  const key = `${halfW.toFixed(4)}:${th.toFixed(4)}`;
  if (!keeperGeo.has(key)) {
    const g = new THREE.BoxGeometry(halfW * 2 + BUCKLE.keeperOut * 2, BUCKLE.keeper, th * 2 + BUCKLE.keeperOut * 2, 1, 1, 1);
    g.userData.shared = true;
    keeperGeo.set(key, g);
  }
  return keeperGeo.get(key);
}

const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();

/**
 * Où poser une pièce sur une sangle : au point at (part de la longueur de la ligne pts, 0 à 1), à plat, le long de
 * la sangle, décalée de lift vers l'extérieur. out(p) : direction de l'extérieur en p (la peau est dessous).
 * Renvoie { pos, quat }.
 */
export function strapFrame(pts, at, out, lift = 0) {
  const i = Math.max(1, Math.min(pts.length - 2, Math.round(at * (pts.length - 1))));
  const p = pts[i];
  _y.subVectors(pts[i + 1], pts[i - 1]).normalize();
  _z.copy(out(p));
  _z.addScaledVector(_y, -_z.dot(_y)).normalize();
  _x.crossVectors(_y, _z).normalize();
  _m.makeBasis(_x, _y, _z);
  const quat = new THREE.Quaternion().setFromRotationMatrix(_m);
  return { pos: p.clone().addScaledVector(_z, lift), quat };
}
