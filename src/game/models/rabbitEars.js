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

const _arch = V();

/** Sens du poil d'une oreille tombante (t : 0 à la base, 1 au bout ; side : 1 gauche, -1 droite), écrit dans out. */
export function lopEarFlow(t, side, out) {
  _arch.set(ARCH.along[0] * side, ARCH.along[1], ARCH.along[2]);
  return out.set(HANG.along[0] * side, HANG.along[1], HANG.along[2]).lerp(_arch, 1 - smooth(BEND[1] * 0.75, BEND[2], t)).normalize();
}

/** Côté de la face rose d'une oreille tombante (x vers l'extérieur) : tourné vers la joue. */
export const LOP_EAR_IN = HANG.open;
/** Lumière qui traverse l'oreille pendante : elle est couchée contre la joue, le contre-jour ne la rosit presque pas. */
export const LOP_EAR_GLOW = 0.1;

// Crâne du bélier (unité : écart de la base des oreilles au milieu de la tête) : hauteur du sommet au-dessus de cette
// base, courbure vers les côtés (jusqu'à side), part gardée de ce qui en dépasse (raccord doux sur knee), et de l'avant à l'arrière où il s'applique.
const CROWN = { top: 0.3, curve: 0.18, side: 1.9, keep: 0.25, knee: 0.25, front: [1.1, 2.3], back: [1.2, 2.2] };

/**
 * Crâne rond entre des oreilles tombantes : leurs racines, dressées chez le lapin gris, faisaient deux pointes et un
 * creux. base : base de l'oreille gauche ; midX : milieu de la tête. Rend une fonction qui déplace p ; up : part vers le
 * haut de sa normale (seul le dessus du crâne remonte), weight : son poids (tête et oreilles).
 */
export function lopCrown({ base, midX }) {
  const unit = Math.abs(base.x - midX);
  return (p, up, weight) => {
    const x = (p.x - midX) / unit;
    const z = (p.z - base.z) / unit;
    const on = weight * (1 - smooth(CROWN.front[0], CROWN.front[1], z)) * (1 - smooth(CROWN.back[0], CROWN.back[1], -z));
    if (!(on > 0)) return;
    const dome = base.y + unit * (CROWN.top - CROWN.curve * Math.min(Math.abs(x), CROWN.side) ** 2);
    if (p.y > dome) {
      const over = p.y - dome;
      p.y -= over * (over / (over + CROWN.knee * unit)) * (1 - CROWN.keep) * on;
    } else if (Math.abs(x) < 1.2 && p.y > base.y - 0.4 * unit) p.y += (dome - p.y) * smooth(0.2, 0.7, up) * on;
  };
}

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
