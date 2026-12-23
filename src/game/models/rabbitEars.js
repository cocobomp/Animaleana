// Oreilles tombantes du bélier : l'oreille dressée du lapin gris, pliée en arche à sa base puis pendante contre la joue.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Sens de l'oreille gauche (x vers l'extérieur) au sommet de l'arche puis pendante, et côté de sa conque : vers le bas
// dans l'arche, vers la joue ensuite.
const ARCH = { along: [0.86, -0.42, 0], open: [-0.4, -0.86, 0.25] };
const HANG = { along: [0.04, -0.97, 0.18], open: [-1, -0.18, 0.3] };
// Côté ouvert de l'oreille dressée du modèle.
const OPEN_UP = [0.4, 0, 1];
// Parts de la longueur où l'oreille atteint l'arche, puis pend.
const BEND = [0, 0.2, 0.46];
const STEPS = 48;

/** Direction de l'oreille pendante (side : 1 gauche, -1 droite), repère du lapin. */
export const earHangDir = (side) => V(HANG.along[0] * side, HANG.along[1], HANG.along[2]).normalize();

/** Côté de la face rose d'une oreille tombante (x vers l'extérieur) : tourné vers la joue. */
export const LOP_EAR_IN = HANG.open;
/** Lumière qui traverse l'oreille pendante : elle est couchée contre la joue, le contre-jour ne la rosit presque pas. */
export const LOP_EAR_GLOW = 0.1;

function frame(along, open) {
  const t = along.clone().normalize();
  const o = open.clone().addScaledVector(t, -open.dot(t)).normalize();
  return new THREE.Matrix4().makeBasis(t, o, t.clone().cross(o));
}

/**
 * Pli d'une oreille : base (articulation), axis (sens de l'oreille dressée), length (sa longueur), side (1 gauche,
 * -1 droite). Rend une fonction qui déplace un point de l'oreille (repère du lapin) là où il est, oreille tombante.
 */
export function earDrop({ base, axis, length, side }) {
  const mirrored = (a) => V(a[0] * side, a[1], a[2]);
  const back = frame(axis, mirrored(OPEN_UP)).transpose();
  const turnTo = (f) => new THREE.Quaternion().setFromRotationMatrix(frame(mirrored(f.along), mirrored(f.open)).multiply(back));
  const arch = turnTo(ARCH);
  const hang = turnTo(HANG);
  const turnAt = (t, q) => q.identity().slerp(arch, smooth(BEND[0], BEND[1], t)).slerp(hang, smooth(BEND[1] * 0.75, BEND[2], t));
  // Ligne médiane de l'oreille pliée, de la base au bout.
  const line = [base.clone()];
  const q = new THREE.Quaternion();
  const d = V();
  for (let i = 0; i < STEPS; i++) {
    turnAt((i + 0.5) / STEPS, q);
    line.push(line[i].clone().addScaledVector(d.copy(axis).applyQuaternion(q), length / STEPS));
  }
  return (p, weight) => {
    d.copy(p).sub(base);
    const t = d.dot(axis) / length;
    if (t <= 0) return;
    const k = Math.min(0.9999, t) * STEPS;
    const i = Math.floor(k);
    turnAt(Math.min(1, t), q);
    d.addScaledVector(axis, -Math.min(1, t) * length).applyQuaternion(q);
    d.add(line[i]).addScaledVector(line[i + 1], k - i).addScaledVector(line[i], i - k);
    p.lerp(d, weight);
  };
}
