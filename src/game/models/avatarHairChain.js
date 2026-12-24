// Queues de cheval, tresses et cheveux longs des personnages réalistes : dans le GLB, ils sont soudés à la tête (un bloc
// qui tournait avec elle). Trois os de plus, sous l'os de la tête, les portent ; chacun est un ressort amorti dans le
// monde : les cheveux restent en arrière quand on part, continuent quand on s'arrête, rebondissent aux pas, volent un peu
// en courant et ne rentrent pas dans le dos.
import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { running } from '../../sim/humanGait.js';

/**
 * Par personnage : articulations au repos (m, repère du personnage, de l'attache à la pointe). tail : une queue, dans un
 * rayon autour d'elles ; sinon un rideau de cheveux, dans le dos et sur les côtés du cou.
 */
const CHAINS = {
  ado_fille1: { tail: 0.062, joints: [[0, 1.487, -0.168], [0, 1.4, -0.205], [0.004, 1.3, -0.202], [0.008, 1.2, -0.184]] },
  ado_fille2: { joints: [[0, 1.435, -0.13], [0, 1.35, -0.145], [0, 1.27, -0.157], [0, 1.165, -0.165]] },
  fille1: { tail: 0.06, joints: [[0, 1.485, -0.165], [0, 1.42, -0.2], [0, 1.36, -0.2], [0, 1.275, -0.185]] },
  fille2: { joints: [[0, 1.41, -0.11], [0, 1.33, -0.13], [0, 1.25, -0.15], [0, 1.155, -0.155]] },
  femme1: { tail: 0.07, joints: [[0, 1.5, -0.17], [0, 1.43, -0.2], [0, 1.36, -0.2], [0, 1.28, -0.195]] },
  femme2: { tail: 0.07, joints: [[0, 1.42, -0.15], [0, 1.37, -0.17], [0, 1.32, -0.175], [0, 1.25, -0.17]] },
};

/** Ressort de chaque articulation, de l'attache à la pointe (rad/s), et amortissement (1 : sans balancement). */
const STIFF = [12.5, 9.5, 7.6];
const DAMP = [0.42, 0.32, 0.27];
/** Part de la vitesse du corps que l'air ne retient pas : le reste tire les cheveux en arrière en courant. */
const SLIP = 0.8;
/** Les cheveux pendent : ils ne prennent que cette part du penché de la tête. */
const TILT_SHARE = 0.4;
/** Balancement de côté à chaque foulée (m, à la pointe) : la queue de cheval danse d'une épaule à l'autre. */
const SWAY = { walk: 0.022, run: 0.065 };
/** Ils peuvent s'appuyer de ça dans l'épaisseur du dos (m) ; au-delà de ce saut (m), on vient d'être déplacé. */
const BACK_SLACK = 0.008;
const JUMP = 0.6;
const STEP_MAX = 1 / 50; // (s : pas du ressort)

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const hairChainOf = (id) => CHAINS[id] ?? null;

// ------------------------------------------------------------------ os et poids

/** Les os des cheveux, sous l'os de la tête ; rest : matrice de repos de la tête, inverse : son inverse de liaison. */
export function hairBones(def, head, rest, inverse) {
  const same = rest.clone().multiply(inverse); // (au repos, ils déforment les cheveux comme le faisait la tête)
  const bones = [];
  const inverses = [];
  for (let k = 0; k < def.joints.length - 1; k++) {
    const bone = new THREE.Bone();
    bone.name = `hair_0${k + 1}`;
    const at = new THREE.Matrix4().makeTranslation(...def.joints[k]);
    inverses.push(at.clone().invert().multiply(same));
    const parent = k === 0 ? rest : new THREE.Matrix4().makeTranslation(...def.joints[k - 1]);
    parent.clone().invert().multiply(at).decompose(bone.position, bone.quaternion, bone.scale);
    (k === 0 ? head : bones[k - 1]).add(bone);
    bones.push(bone);
  }
  return { bones, inverses };
}

const _c = { along: 0, share: 0 };

/** Une queue : part du sommet portée par la chaîne, et où le long d'elle. */
function onTail(def, x, y, z) {
  let best = Infinity;
  const { joints } = def;
  for (let k = 0; k < joints.length - 1; k++) {
    const [ax, ay, az] = joints[k];
    const dx = joints[k + 1][0] - ax;
    const dy = joints[k + 1][1] - ay;
    const dz = joints[k + 1][2] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    const d = Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t);
    if (d >= best) continue;
    best = d;
    _c.along = k + t;
  }
  _c.share = (1 - smooth(def.tail * 0.72, def.tail, best)) * smooth(0.05, 0.5, _c.along);
  return _c;
}

/** Cheveux longs : tout ce qui descend sous la nuque, sauf la peau du cou et du décolleté (isHair : mèches seulement). */
function onCurtain(def, x, y, z, isHair) {
  const { joints } = def;
  const n = joints.length - 1;
  let k = 0;
  while (k < n - 1 && y < joints[k + 1][1]) k++;
  const t = (joints[k][1] - y) / (joints[k][1] - joints[k + 1][1]);
  _c.along = Math.max(0, Math.min(n, k + t));
  const isOut = isHair ? 1 : smooth(0.066, 0.08, Math.hypot(x, z + 0.05)) * Math.max(smooth(-0.05, -0.075, z), smooth(0.082, 0.092, Math.abs(x)));
  _c.share = isOut * smooth(0, 0.8, _c.along);
  return _c;
}

/** Géométrie des cheveux portés par la chaîne : mêmes sommets, autres poids. first : rang du premier os des cheveux. */
export function chainGeometry(geo, rest, def, { first, isHair }) {
  const known = geo.userData.chained;
  if (known) return known;
  const { skinIndex, skinWeight } = geo.attributes;
  const count = skinIndex.count;
  const index = new Uint16Array(count * 4);
  const weight = new Float32Array(count * 4);
  const last = def.joints.length - 2;
  for (let i = 0; i < count; i++) {
    const c = (def.tail ? onTail : onCurtain)(def, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2], isHair);
    const pairs = [];
    for (let k = 0; k < 4; k++) pairs.push([skinIndex.getComponent(i, k), skinWeight.getComponent(i, k) * (1 - c.share)]);
    // (chaque os tient surtout le milieu de son segment, et partage les articulations avec son voisin)
    const at = Math.max(0, Math.min(last, c.along - 0.5));
    const k0 = Math.floor(at);
    const mix = smooth(0.15, 0.85, at - k0);
    pairs.push([first + k0, c.share * (1 - mix)], [first + Math.min(last, k0 + 1), c.share * mix]);
    pairs.sort((p, q) => q[1] - p[1]);
    const total = pairs[0][1] + pairs[1][1] + pairs[2][1] + pairs[3][1] || 1;
    for (let k = 0; k < 4; k++) {
      index[i * 4 + k] = pairs[k][0];
      weight[i * 4 + k] = pairs[k][1] / total;
    }
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) out.setAttribute(name, attr);
  out.setIndex(geo.index);
  out.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  out.userData.shared = true;
  geo.userData.chained = out;
  return out;
}

// ------------------------------------------------------------------ mouvement

const _q = new THREE.Quaternion();
const _hang = new THREE.Quaternion();
const _inv = new THREE.Quaternion();
const _prev = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _root = new THREE.Vector3();
const _from = new THREE.Vector3();
const _v = new THREE.Vector3();
const _back = new THREE.Matrix4();

/** Un segment : direction et longueur au repos ; dans le monde, place voulue, écart à cette place et vitesses. */
const newLink = (from, to) => ({
  d: to.clone().sub(from), dir: to.clone().sub(from).normalize(), len: to.distanceTo(from), z: to.z,
  want: new THREE.Vector3(), was: new THREE.Vector3(), speed: new THREE.Vector3(), off: new THREE.Vector3(), v: new THREE.Vector3(), p: new THREE.Vector3(),
});

/**
 * État d'une chevelure. head : la tête au repos, { bone (matrice de son os), group (matrice du groupe du jeu) }, dans le
 * repère du personnage.
 */
export function newHairChain(def, bones, head) {
  const joints = def.joints.map((p) => new THREE.Vector3(...p));
  return {
    bones,
    root: joints[0].clone().applyMatrix4(head.group.clone().invert()),
    links: joints.slice(1).map((p, k) => newLink(joints[k], p)),
    unbind: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(head.bone)).invert(),
    isOn: false,
    isStill: false,
  };
}

/** Où pend chaque articulation si rien ne bouge : sous l'attache, avec une partie du penché de la tête. */
function hang(a, C, scale) {
  a.head.updateWorldMatrix(true, false);
  _root.copy(C.root).applyMatrix4(a.head.matrixWorld);
  a.head.getWorldQuaternion(_q);
  _e.setFromQuaternion(_q);
  _hang.setFromEuler(_e.set(_e.x * TILT_SHARE, _e.y, _e.z * TILT_SHARE));
  _from.copy(_root);
  for (const l of C.links) _from.copy(l.want.copy(l.d).multiplyScalar(scale).applyQuaternion(_hang).add(_from));
  sway(a, C);
}

/** À chaque foulée, la pointe passe d'une épaule à l'autre. */
function sway(a, C) {
  const v = a.gait?.v ?? 0;
  if (gfx.calm || v < 0.2) return;
  const run = running(v);
  const amp = SWAY.walk * Math.min(1, v) * (1 - run) + SWAY.run * run;
  _v.set(Math.sin((a.gait.phase ?? 0) - 0.6), 0, 0).applyQuaternion(_hang);
  C.links.forEach((l, k) => l.want.addScaledVector(_v, (amp * (k + 1)) / C.links.length));
}

/** Remet les cheveux à leur place, sans vitesse (premier passage, personnage déplacé d'un coup). */
function settle(C) {
  for (const l of C.links) {
    l.was.copy(l.want);
    l.speed.set(0, 0, 0);
    l.off.set(0, 0, 0);
    l.v.set(0, 0, 0);
  }
  C.isOn = true;
}

/**
 * Un segment, une image : un ressort autour de sa place, qui bouge avec la tête. L'inertie le laisse en arrière quand
 * elle accélère ; l'air retient une part de sa vitesse.
 */
function spring(l, k, dt) {
  _v.subVectors(l.want, l.was).divideScalar(dt);
  l.v.add(l.speed).sub(_v);
  l.speed.copy(_v);
  l.was.copy(l.want);
  const w = STIFF[k];
  const c = 2 * DAMP[k] * w;
  const n = Math.max(1, Math.ceil(dt / STEP_MAX));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    l.v.multiplyScalar(1 - c * h).addScaledVector(l.off, -w * w * h).addScaledVector(l.speed, -c * (1 - SLIP) * h);
    l.off.addScaledVector(l.v, h);
  }
  l.p.copy(l.want).add(l.off);
}

/** Longueur gardée (depuis from), et jamais dans le dos (repère du buste : pas plus en avant qu'au repos). */
function hold(a, l, from, scale) {
  _v.subVectors(l.p, from);
  l.p.copy(from).addScaledVector(_v, (l.len * scale) / Math.max(1e-4, _v.length()));
  _v.copy(l.p).applyMatrix4(_back);
  const limit = l.z + BACK_SLACK;
  if (_v.z > limit) {
    _v.z = limit;
    l.p.copy(_v.applyMatrix4(a.torso.matrixWorld));
  }
  l.off.subVectors(l.p, l.want);
}

/** Tourne chaque os de sa direction de repos vers celle de son segment. */
function bend(C) {
  _inv.copy(_q).invert();
  _prev.identity();
  _from.copy(_root);
  C.bones.forEach((bone, k) => {
    const l = C.links[k];
    _v.subVectors(l.p, _from).normalize().applyQuaternion(_inv);
    _turn.setFromUnitVectors(l.dir, _v);
    bone.quaternion.multiplyQuaternions(k === 0 ? C.unbind : _prev.invert(), _turn);
    _prev.copy(_turn);
    _from.copy(l.p);
  });
}

/** Au loin (corps allégé), les cheveux restent au repos : rien à calculer. */
function rest(C) {
  if (C.isStill) return;
  C.bones.forEach((b, k) => (k === 0 ? b.quaternion.copy(C.unbind) : b.quaternion.identity()));
  C.isStill = true;
  C.isOn = false;
}

const isFar = (lod) => lod.levels.length > 1 && lod.getCurrentLevel() > 0;

/** Une image de cheveux, après la pose du corps. */
export function swingHair(a, dt) {
  const C = a.body?.hair;
  if (!C || dt <= 0) return;
  if (isFar(a.body.lod)) {
    rest(C);
    return;
  }
  C.isStill = false;
  const scale = a.root.scale.x;
  hang(a, C, scale);
  if (!C.isOn || C.links[0].want.distanceTo(C.links[0].was) > JUMP) settle(C);
  _back.copy(a.torso.matrixWorld).invert();
  _from.copy(_root);
  C.links.forEach((l, k) => {
    spring(l, k, dt);
    hold(a, l, _from, scale);
    _from.copy(l.p);
  });
  bend(C);
}
