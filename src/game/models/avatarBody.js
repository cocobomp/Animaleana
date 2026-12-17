// Corps souple des personnages (avatar de l'enfant, visiteurs, aides, voisin…) : un seul maillage déformé par un
// squelette (public/models/avatar_body*.glb, faits par tools/personnage depuis « Universal Base Characters » de
// Quaternius, CC0), habillé d'un tee-shirt, d'un pantalon et de bottines, avec de vraies mains à cinq doigts.
// Trois corps (BODY_KEYS) : enfant, femme et homme, mêmes articulations, silhouettes différentes.
// Il remplace les membres en tubes rigides du mannequin procédural (avatarModel.js), mais l'animation ne change pas :
// les os du GLB sont accrochés aux groupes du squelette du jeu (hanches, genoux, chevilles, torse, épaules, coudes,
// mains), qui restent animés par avatarModel.js, avatarRig.js et avatarMotion.js (marche, vie, gestes de soin, cheval,
// cinématique inverse). La tête sculptée, le visage et les coiffures restent ceux du jeu.
// Couleurs par matière : peau (couleur unie choisie), haut, bas, chaussures.
// Deux niveaux de détail : le corps complet de près (≈ 16 k triangles), le corps allégé (≈ 5 k) au-delà de
// LOD_DISTANCE, et toujours en qualité basse (téléphone).
// Tant que le GLB n'est pas arrivé, le personnage garde le corps procédural ; il est changé sur place à l'arrivée
// (upgradeWhenReady) sans toucher à son animation.

import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

import { getModel, loadModel } from '../assets.js';
import { gfx } from '../gfx.js';

export const AVATAR_BODY_KEY = 'avatar_body';
/**
 * Trois corps : l'enfant (l'avatar du joueur, les élèves et les enfants qui passent), la femme et l'homme (visiteurs
 * adultes, aides, voisin, juge, entraîneuse, vendeur). look.body choisit ; sans précision, c'est l'enfant.
 */
export const BODY_KEYS = { child: AVATAR_BODY_KEY, woman: 'avatar_body_woman', man: 'avatar_body_man' };

/** Corps d'un personnage d'après son apparence ('child', 'woman' ou 'man'). */
export const bodyKind = (look) => (BODY_KEYS[look?.body] ? look.body : 'child');

/** Au-delà (m de la caméra), le corps allégé. */
const LOD_DISTANCE = 9;
/** Moyenne d'une éventuelle texture de détail de la peau (0,8 en sRVB, soit ≈ 0,6 en linéaire) : on la compense. */
const SKIN_DETAIL_GAIN = 1 / 0.604;
const CLOTH_ROUGHNESS = 0.88;
const SHOE_ROUGHNESS = 0.5;
const SOLE_COLOR = 0xe8e2d8;
/** Doigts un peu repliés (rad par phalange) : une main au repos, pas une main tendue. */
const FINGER_CURL = 0.22;
const THUMB_CURL = 0.12;
/** Sphère englobante large (repère du personnage) : le maillage déformé n'en sort pas, à cheval compris. */
const BOUND_CENTER = new THREE.Vector3(0, 0.9, 0.1);
const BOUND_RADIUS = 1.3;
/** Bras levé au-delà de cet angle (rad depuis le bras pendant) : l'épaule (clavicule) monte avec lui. */
const CLAVICLE_START = 1.0;
const CLAVICLE_SHARE = 0.35;

/**
 * Os du GLB → groupe du squelette du jeu (a : buildAvatar). Les os absents de la liste restent sous leur parent
 * (doigts sous la main, orteils sous le pied).
 */
function boneDrivers(a) {
  const d = {
    root: a.root,
    pelvis: a.torso,
    spine_01: a.torso,
    spine_02: a.chest,
    spine_03: a.chest,
    clavicle_l: a.chest,
    clavicle_r: a.chest,
    neck_01: a.torso,
    Head: a.torso,
  };
  ['l', 'r'].forEach((s, i) => {
    d[`thigh_${s}`] = a.legs[i];
    d[`calf_${s}`] = a.knees[i];
    d[`foot_${s}`] = a.ankles[i];
    d[`upperarm_${s}`] = a.arms[i];
    d[`lowerarm_${s}`] = a.elbows[i];
    d[`hand_${s}`] = a.hands[i];
  });
  return d;
}

/** Vrai si le corps souple de ce type est prêt (son GLB est chargé). */
export const hasAvatarBody = (kind = 'child') => !!getModel(BODY_KEYS[kind] ?? AVATAR_BODY_KEY);

const waiting = new Map();
const requested = new Set();

/** Demande le GLB d'un corps (une fois) ; à son arrivée, les personnages qui l'attendent changent de corps. */
export function requestAvatarBody(kind = 'child') {
  if (requested.has(kind)) return;
  requested.add(kind);
  loadModel(BODY_KEYS[kind]).then((gltf) => {
    if (!gltf) return;
    for (const { a, look, bump } of waiting.get(kind) ?? []) upgrade(a, look, bump);
    waiting.delete(kind);
  });
}

/** Personnage construit avant l'arrivée du GLB : il prendra le corps souple dès qu'il sera là. */
export function upgradeWhenReady(a, look, bump = null) {
  const kind = bodyKind(look);
  if (!waiting.has(kind)) waiting.set(kind, new Set());
  waiting.get(kind).add({ a, look, bump });
  requestAvatarBody(kind);
}

/** Remplace le corps procédural (meshes marqués userData.avatarBody) par le corps souple. */
function upgrade(a, look, bump) {
  const old = [];
  a.root.traverse((o) => {
    if (o.userData.avatarBody) old.push(o);
  });
  for (const o of old) {
    o.parent?.remove(o);
    if (!o.geometry.userData.shared) o.geometry.dispose();
  }
  attachAvatarBody(a, look, bump);
}

/** Matières d'un personnage (les textures du GLB sont partagées : jamais libérées avec lui). */
function makeMaterials(src, look, bump) {
  const skinSrc = src.skin;
  for (const t of [skinSrc?.map, skinSrc?.normalMap]) if (t) t.userData.shared = true;
  // Peau unie (corps actuels) ; une texture de détail, si un GLB en apporte une, est compensée.
  const skin = new THREE.MeshStandardMaterial({
    color: new THREE.Color(look.skin).multiplyScalar(skinSrc?.map ? SKIN_DETAIL_GAIN : 1),
    map: skinSrc?.map ?? null,
    normalMap: skinSrc?.normalMap ?? null,
    roughness: 0.6,
  });
  const cloth = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: CLOTH_ROUGHNESS, ...(bump ? { bumpMap: bump, bumpScale: 0.6 } : {}) });
  return {
    skin,
    top: cloth(look.top),
    bottom: cloth(look.bottom),
    shoes: new THREE.MeshStandardMaterial({ color: look.shoes, roughness: SHOE_ROUGHNESS }),
    sole: new THREE.MeshStandardMaterial({ color: SOLE_COLOR, roughness: 0.75 }),
  };
}

/** Matrice de chaque groupe du jeu au repos (rotations nulles), dans le repère de a.root. */
function restMatrices(a, groups) {
  const saved = groups.map((g) => g.quaternion.clone());
  for (const g of groups) g.quaternion.identity();
  a.root.updateMatrixWorld(true);
  const inv = a.root.matrixWorld.clone().invert();
  const out = new Map(groups.map((g) => [g, inv.clone().multiply(g.matrixWorld)]));
  groups.forEach((g, i) => g.quaternion.copy(saved[i]));
  a.root.updateMatrixWorld(true);
  return out;
}

/** Plie un peu les doigts (os des phalanges, autour de leur axe x). */
function relaxFingers(bones) {
  for (const b of bones) {
    const m = /^(index|middle|ring|pinky|thumb)_0([123])_[lr]$/.exec(b.name);
    if (!m) continue;
    b.rotateX(m[1] === 'thumb' ? THUMB_CURL : FINGER_CURL * (m[2] === '1' ? 0.7 : 1));
  }
}

/**
 * Pose le corps souple sur le personnage a (buildAvatar, groupes au repos ou animés) ; renvoie false si le GLB n'est
 * pas encore chargé. bump : relief de tissu (qualité haute) ou null ; gltf : le GLB (celui du jeu par défaut).
 */
export function attachAvatarBody(a, look, bump = null, gltf = getModel(BODY_KEYS[bodyKind(look)])) {
  if (!gltf) return false;
  const scene = cloneSkeleton(gltf.scene);
  scene.updateMatrixWorld(true);
  const meshes = {};
  let skeleton = null;
  scene.traverse((o) => {
    if (o.isSkinnedMesh) {
      const key = o.name.startsWith('BodyLow') || o.parent?.name?.startsWith('BodyLow') ? 'low' : 'high';
      (meshes[key] ??= []).push(o);
      skeleton = o.skeleton;
    }
  });
  if (!skeleton) return false;
  const drivers = boneDrivers(a);
  const groups = [...new Set(Object.values(drivers))];
  const rest = restMatrices(a, groups);
  // Repos de chaque os (repère du GLB = repère du personnage : +Y en haut, +Z devant), avant de les déplacer.
  const boneRest = new Map(skeleton.bones.map((b) => [b, b.matrixWorld.clone()]));
  relaxFingers(skeleton.bones);
  const tmp = new THREE.Matrix4();
  for (const b of skeleton.bones) {
    const g = drivers[b.name];
    if (!g) continue;
    // Os accroché au groupe : décalage fixe (repos de l'os vu depuis le repos du groupe).
    tmp.copy(rest.get(g)).invert().multiply(boneRest.get(b));
    g.add(b);
    tmp.decompose(b.position, b.quaternion, b.scale);
  }
  const mats = makeMaterials(collectMaterials(meshes.high ?? meshes.low), look, bump);
  const lod = new THREE.LOD();
  lod.name = 'avatarBody';
  const levels = gfx.quality === 'high' ? [['high', 0], ['low', LOD_DISTANCE]] : [['low', 0]];
  for (const [key, dist] of levels) {
    const parts = meshes[key] ?? meshes.high;
    const level = new THREE.Group();
    for (const m of parts) {
      const world = m.matrixWorld.clone();
      m.material = mats[materialKey(m.material)] ?? mats.skin;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.boundingSphere = new THREE.Sphere(BOUND_CENTER.clone(), BOUND_RADIUS);
      level.add(m);
      world.decompose(m.position, m.quaternion, m.scale);
    }
    lod.addLevel(level, dist);
  }
  a.root.add(lod);
  const clavicles = ['clavicle_l', 'clavicle_r'].map((n) => {
    const bone = skeleton.getBoneByName(n);
    return bone ? { bone, rest: bone.quaternion.clone() } : null;
  });
  a.body = { lod, skeleton, materials: mats, clavicles };
  return true;
}

const _arm = new THREE.Vector3();
const _lift = new THREE.Quaternion();
const FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * À chaque image, après la pose (updateAvatarLife) : quand un bras se lève (saluer, s'étirer, lancer), l'épaule suit
 * (la clavicule tourne vers le haut) ; sans cela, le haut du bras s'enfonçait dans l'épaule.
 */
export function updateAvatarBody(a) {
  const cl = a.body?.clavicles;
  if (!cl) return;
  for (let i = 0; i < 2; i++) {
    const c = cl[i];
    if (!c) continue;
    // Direction du bras dans le repère du torse (le groupe de l'épaule est un enfant du torse, comme la poitrine).
    _arm.set(0, -1, 0).applyQuaternion(a.arms[i].quaternion);
    const elevation = Math.acos(Math.max(-1, Math.min(1, -_arm.y)));
    const lift = Math.max(0, elevation - CLAVICLE_START) * CLAVICLE_SHARE;
    _lift.setFromAxisAngle(FORWARD, (i === 0 ? 1 : -1) * lift);
    c.bone.quaternion.multiplyQuaternions(_lift, c.rest);
  }
}

const materialKey = (m) => (m?.name ?? '').replace(/\.\d+$/, '');

function collectMaterials(parts) {
  const out = {};
  for (const m of parts ?? []) out[materialKey(m.material)] = m.material;
  return out;
}
