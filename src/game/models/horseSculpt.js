// Tête du cheval réaliste affinée : le modèle d'origine (un cheval de trait) a la tête large d'un bout à l'autre, des
// ganaches de 32 cm pour une tête de 60 cm et des oreilles longues d'un tiers de la tête. Sculptée dans le repère de la
// tête (x en travers, y vers le front, z de la nuque au bout du nez, en longueurs de tête), avant le profil de la race
// (horseReal.js : headProfile) ; les yeux, le naseau, les cils et le harnais suivent, posés sur le résultat.

import * as THREE from 'three';

/** Taille des oreilles (× celle du modèle). */
export const EAR_SIZE = 0.82;
/**
 * Largeur de la tête le long du chanfrein : [z, en haut (front, chanfrein), en bas (ganaches, menton)], × celle du
 * modèle. Fine entre les yeux et les naseaux, plus large aux naseaux ; presque inchangée autour des yeux (z = 0,22).
 */
export const HEAD_WIDTH = [
  [-0.1, 1, 1], [0.1, 0.97, 0.88], [0.22, 0.95, 0.82], [0.36, 0.89, 0.84], [0.5, 0.81, 0.84], [0.66, 0.77, 0.81], [0.78, 0.8, 0.79], [0.88, 0.86, 0.78], [1, 0.86, 0.8],
];
/** Reliefs : [z, y, demi-longueur, demi-hauteur, saillie vers l'extérieur] : arcade, salière, creux sous la crête faciale comblé. */
const RELIEF = [[0.17, 0.15, 0.07, 0.035, 0.009], [0.07, 0.12, 0.05, 0.035, -0.008], [0.42, -0.03, 0.15, 0.05, 0.007]];
/** Dessous de la tête remonté entre les ganaches et le menton (auge, barbe) : de z0 à z1, part de la hauteur. */
const JAW_LIFT = { z0: 0.5, z1: 0.84, amount: 0.1 };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Largeurs [haut, bas] à la place z, raccordées en douceur d'un repère à l'autre. */
function widthAt(z) {
  const T = HEAD_WIDTH;
  if (z <= T[0][0]) return [T[0][1], T[0][2]];
  for (let i = 1; i < T.length; i++) {
    if (z > T[i][0]) continue;
    const t = smooth(T[i - 1][0], T[i][0], z);
    return [T[i - 1][1] + (T[i][1] - T[i - 1][1]) * t, T[i - 1][2] + (T[i][2] - T[i - 1][2]) * t];
  }
  const last = T[T.length - 1];
  return [last[1], last[2]];
}

/** Sculpte h (repère de la tête, en longueurs de tête), sur place. */
export function sculptHeadPoint(h) {
  const { x, y, z } = h;
  const [top, low] = widthAt(z);
  h.x = x * (low + (top - low) * smooth(-0.1, 0.1, y));
  const outside = smooth(0.06, 0.12, Math.abs(x)) * Math.sign(x);
  for (const [cz, cy, lz, ly, out] of RELIEF) h.x += outside * out * Math.exp(-(((z - cz) / lz) ** 2) - ((y - cy) / ly) ** 2);
  const mid = Math.sin(Math.PI * Math.min(1, Math.max(0, (z - JAW_LIFT.z0) / (JAW_LIFT.z1 - JAW_LIFT.z0)))) ** 2;
  h.y = y * (1 - JAW_LIFT.amount * mid * smooth(-0.07, -0.16, y));
  return h;
}

/** (p, o) → o : point du cheval au repos, tête affinée. poll : nuque ; length : longueur de la tête ; tilt : son inclinaison. */
export function headSculpt({ poll, length, tilt }) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
  const qi = q.clone().invert();
  return (p, o) => {
    o.copy(p).sub(poll).applyQuaternion(qi).multiplyScalar(1 / length);
    return sculptHeadPoint(o).multiplyScalar(length).applyQuaternion(q).add(poll);
  };
}
