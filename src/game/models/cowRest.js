// La vache couchée s'affaisse sur son ventre. Le clip « lie » la posait sur le seul poitrail, la croupe à hauteur du
// garrot et le ventre 15 cm en l'air derrière : elle avait l'air accroupie. Ici le tronc bascule autour du poitrail
// jusqu'à ce que le ventre touche ; les pieds repliés restent où le clip les pose (chaque membre se plie en deux os).

import * as THREE from 'three';

const X = new THREE.Vector3(1, 0, 0);
/** Bascule la plus forte (rad), et recul du poitrail à partir duquel un point du ventre compte (m). */
const MAX_PITCH = 0.13;
const BELLY_GAP = 0.25;
/** L'encolure garde sa ligne ; endormie, elle descend en plus de ce que le poitrail a monté. */
const NECK_KEEP = 1;
const NECK_SLEEP = 1.45;
/** Le toupillon reste un peu au-dessus de l'herbe (m) ; pli le plus fort d'un os de la queue, et pas de la recherche (rad). */
const TAIL_CLEAR = 0.025;
const MAX_CURL = 0.45;
const CURL_STEP = 0.01;

/** Le ventre posé au sol s'élargit (part de celui d'une vache à terme, roundBelly.js). */
export const BELLY_SPREAD = 0.6;

const place = (bone) => new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);

/** Points du tronc, bourses du taureau comprises, dans la pose du moment ([y, z] dans le repère de la bête). */
function trunkProfile(anim) {
  const { model, base, S } = anim;
  const P = base.prim;
  model.root.updateMatrixWorld(true);
  const toRoot = model.root.matrixWorld.clone().invert();
  const mats = model.bones.map((b, k) => new THREE.Matrix4().multiplyMatrices(toRoot, b.matrixWorld)
    .multiply(model.skeleton.boneInverses[k]).elements);
  const out = [];
  for (let i = 0; i < P.count; i++) {
    const isTrunk = P.part[i * 4 + 3] >= 0.6 && P.part[i * 4 + 1] <= 0.1;
    if (!isTrunk && base.names[P.domBone[i]] !== 'scrotum') continue;
    let y = 0;
    let z = 0;
    for (let c = 0; c < 4; c++) {
      const w = P.sw[i * 4 + c];
      if (!(w > 0)) continue;
      const e = mats[P.si[i * 4 + c]];
      const [px, py, pz] = [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]];
      y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]);
      z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
    }
    out.push([y, z]);
  }
  return out;
}

/** De combien le bout de la queue monte (m) quand chacun de ses os, à partir du deuxième, plie de curl vers l'arrière. */
function tailLift(joints, curl) {
  let lift = 0;
  for (let i = 2; i < joints.length; i++) {
    const part = joints[i].clone().sub(joints[i - 1]);
    const turned = (i - 1) * curl;
    lift += part.y * (Math.cos(turned) - 1) - part.z * Math.sin(turned);
  }
  return lift;
}

/**
 * Pli de chaque os de la queue (rad) quand son attache descend avec la croupe : elle tombe, puis s'allonge derrière en une
 * courbe régulière, au lieu de passer sous l'herbe.
 */
function tailCurl({ model }, { y, z, pitch }) {
  const joints = model.tailBones.map((b) => model.root.worldToLocal(place(b)));
  const drop = Math.sin(pitch) * (z - joints[0].z) - Math.max(0, joints.at(-1).y - y) + TAIL_CLEAR;
  let curl = 0;
  while (curl < MAX_CURL && tailLift(joints, curl) < drop) curl += CURL_STEP;
  return curl;
}

/** Mesuré une fois sur la pose couchée du clip : le poitrail { y, z }, la bascule qui pose le ventre, la queue (rad). */
export function measureRest(anim) {
  const points = trunkProfile(anim);
  const chest = points.reduce((low, p) => (p[0] < low[0] ? p : low), points[0]);
  let pitch = MAX_PITCH;
  for (const [y, z] of points) {
    const back = chest[1] - z;
    if (back > BELLY_GAP) pitch = Math.min(pitch, Math.atan2(y - chest[0], back));
  }
  const rest = { y: chest[0], z: chest[1], pitch: Math.max(0, pitch) };
  return { ...rest, curl: tailCurl(anim, rest) };
}

/** Oriente un os : sa direction from devient to (repère du monde). */
function aim(bone, from, to) {
  const spin = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
  const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  bone.quaternion.copy(parent.multiply(spin).multiply(bone.getWorldQuaternion(new THREE.Quaternion())));
  bone.updateWorldMatrix(false, true);
}

/** Replie un membre pour que son canon revienne à sa place, genou ou jarret du même côté. */
function bendLeg({ upper, mid, cannon, at, spin }) {
  const hip = place(upper);
  const thigh = place(mid).sub(hip);
  const a = thigh.length();
  const b = place(mid).distanceTo(place(cannon));
  const line = at.clone().sub(hip);
  const d = THREE.MathUtils.clamp(line.length(), Math.abs(a - b) * 1.02, (a + b) * 0.995);
  line.normalize();
  const side = thigh.clone().addScaledVector(line, -thigh.dot(line)).normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const bent = line.clone().multiplyScalar(along).addScaledVector(side, Math.sqrt(Math.max(0, a * a - along * along)));
  aim(upper, thigh, bent);
  aim(mid, place(cannon).sub(place(mid)), at.clone().sub(place(mid)));
  cannon.quaternion.copy(mid.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(spin));
  cannon.updateWorldMatrix(false, true);
}

/** Plie la queue ; le toupillon garde sa direction, à plat. */
function curlTail(anim, a, curl) {
  const tail = anim.model.tailBones;
  anim.turn(tail[1], X, a + curl);
  for (let i = 2; i < tail.length - 1; i++) anim.turn(tail[i], X, curl);
  anim.turn(tail.at(-1), X, -curl * (tail.length - 2));
}

/** Affaisse la vache couchée (k : 0 debout, 1 couchée ; sleep : 0-1, endormie) ; à appeler avant de la poser au sol. */
export function settleCow(anim, rest, k, sleep = 0) {
  const a = rest.pitch * k;
  if (a < 1e-4) return;
  const { model, base, rootBone } = anim;
  // (l'entité vient peut-être de bouger : ses matrices d'abord, sinon les pattes viseraient l'image d'avant)
  model.root.updateWorldMatrix(true, true);
  const held = base.legChains.map(([u, m, c]) => ({
    upper: model.bones[u],
    mid: model.bones[m],
    cannon: model.bones[c],
    at: place(model.bones[c]),
    spin: model.bones[c].getWorldQuaternion(new THREE.Quaternion()),
  }));
  const dy = rest.y - rootBone.position.y;
  const dz = rest.z - rootBone.position.z;
  anim.turn(rootBone, X, -a);
  rootBone.position.y += dy - (dy * Math.cos(a) + dz * Math.sin(a));
  rootBone.position.z += dz - (dz * Math.cos(a) - dy * Math.sin(a));
  anim.turn(model.bones[base.index.get('neck1')], X, a * (NECK_KEEP + (NECK_SLEEP - NECK_KEEP) * sleep));
  curlTail(anim, a, rest.curl * k);
  model.root.updateMatrixWorld(true);
  held.forEach(bendLeg);
}
