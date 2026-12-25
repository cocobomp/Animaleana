// Les volumes d'un animal ou d'un personnage, pour son ombre au sol (castBlobs.js) : des capsules tendues entre ses os
// (tronc, encolure, tête, jambes, queue), là où ils sont à cet instant. L'ombre marche, broute et se couche avec lui.

import * as THREE from 'three';

/** Nombres par capsule : départ (x, y, z), arrivée (x, y, z), rayons des deux bouts. */
export const PART_SIZE = 8;
/** Capsules d'un corps, au plus. */
export const MAX_PARTS = 9;

// Points qui ne sont pas des os : la tête du modèle et sa bouche (model.head, model.mouth).
const HEAD = '@head';
const MOUTH = '@mouth';

// Une jambe : du coude ou du genou jusqu'au sol, foot (m) sous le dernier os.
const leg = (from, to, r, foot) => ({ from, to, r, foot });
const legs = (names, r, foot) => names.map(([from, to]) => leg(from, to, r, foot));
const PAWS = { front: [['humerusL', 'toesL'], ['humerusR', 'toesR']], hind: [['femurL', 'htoesL'], ['femurR', 'htoesR']] };

// Par espèce : span, les deux os du tronc, et size, leur écart (m) pour les mesures données ici ; le reste suit.
// drop : l'axe du corps passe sous l'échine, d'autant (m) à chaque bout.
const SKELETONS = {
  horse: {
    span: ['Spine', 'Neck'], size: 1,
    parts: [
      { from: 'Spine', to: 'Neck', r: [0.26, 0.27], drop: [0.22, 0.14] },
      { from: 'Neck', to: HEAD, r: [0.18, 0.1] },
      { from: HEAD, to: MOUTH, r: [0.11, 0.07] },
      ...legs([['FL2', 'FL4'], ['FR2', 'FR4']], [0.075, 0.045], 0.15),
      ...legs([['HL2', 'HL4'], ['HR2', 'HR4']], [0.1, 0.045], 0.15),
      { from: 'Tail2', down: 0.75, r: [0.07, 0.05] },
    ],
  },
  cow: {
    span: ['pelvis', 'neck1'], size: 1.26,
    parts: [
      { from: 'pelvis', to: 'neck1', r: [0.32, 0.33], drop: [0.18, 0.22] },
      { from: 'neck1', to: HEAD, r: [0.2, 0.14] },
      { from: HEAD, to: MOUTH, r: [0.13, 0.09] },
      ...legs(PAWS.front, [0.1, 0.06], 0.14),
      ...legs([['tibiaL', 'htoesL'], ['tibiaR', 'htoesR']], [0.12, 0.06], 0.15),
      { from: 'tail2', to: 'tail6', r: [0.03, 0.03] },
    ],
  },
  goat: {
    span: ['pelvis', 'neck1'], size: 0.66,
    parts: [
      { from: 'pelvis', to: 'neck1', r: [0.15, 0.16], drop: [0.03, 0] },
      { from: 'neck1', to: HEAD, r: [0.09, 0.06] },
      { from: HEAD, to: MOUTH, r: [0.06, 0.04] },
      ...legs(PAWS.front, [0.045, 0.025], 0.2),
      ...legs(PAWS.hind, [0.06, 0.025], 0.2),
    ],
  },
  sheep: {
    span: ['pelvis', 'neck1'], size: 0.51,
    parts: [
      { from: 'pelvis', to: 'neck1', r: [0.21, 0.21], drop: [0.12, -0.02] },
      { from: 'neck1', to: HEAD, r: [0.13, 0.09] },
      { from: HEAD, to: MOUTH, r: [0.08, 0.05] },
      ...legs(PAWS.front, [0.05, 0.028], 0.13),
      ...legs([['tibiaL', 'htoesL'], ['tibiaR', 'htoesR']], [0.06, 0.028], 0.18),
    ],
  },
  dog: {
    span: ['pelvis', 'neck1'], size: 0.29,
    parts: [
      { from: 'pelvis', to: 'neck1', r: [0.08, 0.095], drop: [0.05, 0.08] },
      { from: 'neck1', to: HEAD, r: [0.075, 0.07] },
      { from: HEAD, to: MOUTH, r: [0.075, 0.035] },
      ...legs(PAWS.front, [0.035, 0.022], 0.03),
      ...legs(PAWS.hind, [0.05, 0.022], 0.03),
      { from: 'tail1', to: 'tail7', r: [0.03, 0.03] },
    ],
  },
  cat: {
    span: ['pelvis', 'neck1'], size: 0.155,
    parts: [
      { from: 'pelvis', to: 'neck1', r: [0.052, 0.055], drop: [0.03, 0.04] },
      { from: 'neck1', to: HEAD, r: [0.045, 0.05] },
      { from: HEAD, to: MOUTH, r: [0.05, 0.03] },
      ...legs(PAWS.front, [0.022, 0.014], 0.01),
      ...legs(PAWS.hind, [0.032, 0.014], 0.01),
      { from: 'tail1', to: 'tail8', r: [0.016, 0.014] },
    ],
  },
  rabbit: {
    span: ['spine2', 'neck1'], size: 0.13,
    parts: [
      { from: 'spine2', to: 'neck1', r: [0.075, 0.06], drop: [0.07, 0.01] },
      { from: HEAD, to: MOUTH, r: [0.045, 0.03] },
      { from: 'ear1L', up: 0.05, r: [0.012, 0.012] },
      { from: 'ear1R', up: 0.05, r: [0.012, 0.012] },
    ],
  },
  person: {
    span: ['pelvis', 'neck_01'], size: 0.55,
    parts: [
      { from: 'pelvis', to: 'neck_01', r: [0.13, 0.12] },
      { from: 'Head', up: 0.12, r: [0.09, 0.105] },
      ...legs([['upperarm_l', 'hand_l'], ['upperarm_r', 'hand_r']], [0.05, 0.035], 0),
      ...legs([['thigh_l', 'foot_l'], ['thigh_r', 'foot_r']], [0.08, 0.05], 0.06),
      // (les chaussures)
      { from: 'foot_l', to: 'ball_l', r: [0.045, 0.035], drop: [0.04, 0] },
      { from: 'foot_r', to: 'ball_r', r: [0.045, 0.035], drop: [0.04, 0] },
    ],
  },
};

const at = (o, out) => out.setFromMatrixPosition(o.matrixWorld);
/** L'échelle d'un os dans le monde, à cet instant : un petit est mis à sa taille après la pose de ses os, puis il grandit. */
const sizeOf = ({ matrixWorld: { elements: e } }) => Math.hypot(e[0], e[1], e[2]);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _root = new THREE.Vector3();

// Un point du corps, dans le monde : un os, la tête ou la bouche du modèle. null : ce modèle ne l'a pas.
function pointOf(name, bones, model) {
  if (name === HEAD) return model?.head?.isObject3D ? (out) => at(model.head, out) : null;
  if (name === MOUTH) return model?.head?.isObject3D && model.mouth?.isVector3 ? (out) => out.copy(model.mouth).applyMatrix4(model.head.matrixWorld) : null;
  const bone = bones.get(name);
  return bone ? (out) => at(bone, out) : null;
}

/**
 * Le squelette d'ombre de root (kind : une espèce, ou 'person' ; model : le modèle de l'animal). null : pas d'os connus
 * (modèle de secours), à remplacer par plainParts.
 */
export function shadowSkeleton(kind, root, model = null) {
  const spec = SKELETONS[kind];
  if (!spec) return null;
  const bones = new Map();
  root.traverse((o) => { if (o.isBone && !bones.has(o.name)) bones.set(o.name, o); });
  const [from, to] = spec.span.map((name) => bones.get(name));
  if (!from || !to) return null;
  root.updateWorldMatrix(true, true); // (tout juste arrivé, jamais dessiné : ses os ont encore la place du modèle copié)
  const scale = at(from, _a).distanceTo(at(to, _b)) / spec.size / sizeOf(from);
  const parts = spec.parts
    .map((part) => ({ ...part, a: pointOf(part.from, bones, model), b: pointOf(part.to ?? part.from, bones, model) }))
    .filter((part) => part.a && part.b);
  return scale > 0.01 ? { scale, trunk: from, parts } : null;
}

/** Écrit dans out les capsules du squelette, par rapport à anchor (l'objet posé au sol sous le corps). Rend leur nombre. */
export function readParts({ scale, trunk, parts }, anchor, out) {
  const k = scale * sizeOf(trunk);
  at(anchor, _root);
  parts.forEach((part, i) => {
    part.a(_a).sub(_root);
    part.b(_b).sub(_root);
    _a.y -= (part.drop?.[0] ?? 0) * k;
    _b.y += ((part.up ?? 0) - (part.down ?? 0) - (part.foot ?? 0) - (part.drop?.[1] ?? 0)) * k;
    out.set([_a.x, Math.max(0, _a.y), _a.z, _b.x, Math.max(0, _b.y), _b.z, part.r[0] * k, part.r[1] * k], i * PART_SIZE);
  });
  return parts.length;
}

/** Sans os connus : un corps, une tête et quatre jambes, d'après sa longueur, sa hauteur et son épaisseur (m). */
export function plainParts({ heading, len, height, thick }, out) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const put = (i, [ax, ay, az], [bx, by, bz], ra, rb) => out.set(
    [ax * cos + az * sin, ay, az * cos - ax * sin, bx * cos + bz * sin, by, bz * cos - bx * sin, ra, rb], i * PART_SIZE);
  const half = thick / 2;
  const back = height - half;
  put(0, [0, back, -len * 0.32], [0, back, len * 0.2], half, half);
  put(1, [0, back, len * 0.22], [0, height, len * 0.42], half * 0.7, half * 0.5);
  [[-1, -0.3], [1, -0.3], [-1, 0.18], [1, 0.18]].forEach(([side, z], i) => {
    put(i + 2, [side * half * 0.5, back, z * len], [side * half * 0.5, 0, z * len], half * 0.35, half * 0.2);
  });
  return 6;
}
