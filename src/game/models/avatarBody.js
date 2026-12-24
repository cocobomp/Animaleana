// Corps souple des personnages (avatar de l'enfant, visiteurs, aides, voisin…) : un seul maillage déformé par un
// squelette (public/models/avatar_body*.glb, faits par tools/personnage depuis « Universal Base Characters » de
// Quaternius, CC0), habillé d'un tee-shirt, d'un pantalon et de bottines, avec de vraies mains à cinq doigts.
// Trois corps (BODY_KEYS) : enfant, femme et homme, mêmes articulations, silhouettes différentes.
// Il remplace les membres en tubes rigides du mannequin procédural (avatarModel.js), mais l'animation ne change pas :
// les os du GLB sont accrochés aux groupes du squelette du jeu (hanches, genoux, chevilles, torse, épaules, coudes,
// mains, tête), qui restent animés par avatarModel.js, avatarRig.js et avatarMotion.js (marche, vie, gestes de soin, cheval,
// cinématique inverse). La tête sculptée, le visage et les coiffures restent ceux du jeu.
// Couleurs par matière : peau (couleur unie choisie), haut, bas, chaussures.
// Deux niveaux de détail : le corps complet de près (≈ 16 k triangles), le corps allégé (≈ 5 k) au-delà de
// LOD_DISTANCE, et toujours en qualité basse (téléphone).
// Tant que le GLB n'est pas arrivé, le personnage garde le corps procédural ; il est changé sur place à l'arrivée
// (upgradeWhenReady) sans toucher à son animation.
// Personnages réalistes (avatarCharacters.js, public/models/human_*.glb, Microsoft Rocketbox, MIT) : même accroche
// des os, mais tête, visage, yeux et cheveux viennent du GLB avec ses textures ; la tête sculptée n'est pas construite
// (ou part avec le corps procédural à l'arrivée du GLB), les yeux du GLB suivent le regard et ses paupières le
// clignement (fitRealHead, updateRealLids).

import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

import { getModel, loadModel } from '../assets.js';
import { gfx, keepFrameAlpha } from '../gfx.js';
import { CHARACTERS, characterKey, characterOf } from './avatarCharacters.js';
import { clothMaterial } from './avatarCloth.js';
import { fineGeometry } from './avatarFine.js';
import { closeHands, curlFingers } from './avatarHands.js';
import { beanieModel, fitBeanie, fitHelmet, helmetStrapShapes, outfitGeometry, restPositions, scarfModel } from './avatarOutfit.js';
import { restHips } from './avatarPelvis.js';
import { teenStyle } from './avatarTeen.js';
import { hairEdgeMesh, softHairEdge } from './avatarHairCards.js';
import { chainGeometry, hairBones, hairChainOf, newHairChain } from './avatarHairChain.js';
import { applyTint, tintMaterial } from './avatarTint.js';
import { LID_OPEN, LID_CLOSED } from './avatarRig.js';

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
/** En qualité basse, le corps complet reste de près : sur un téléphone aussi, le visage est vu de tout près. */
const LOD_DISTANCE_LOW = 5;
/** Moyenne d'une éventuelle texture de détail de la peau (0,8 en sRVB, soit ≈ 0,6 en linéaire) : on la compense. */
const SKIN_DETAIL_GAIN = 1 / 0.604;
const CLOTH_ROUGHNESS = 0.88;
const SHOE_ROUGHNESS = 0.5;
const SOLE_COLOR = 0xe8e2d8;
/** Sphère englobante large (repère du personnage) : le maillage déformé n'en sort pas, à cheval compris. */
const BOUND_CENTER = new THREE.Vector3(0, 0.9, 0.1);
const BOUND_RADIUS = 1.3;
/** Le pied d'un vrai corps : talon et pointe (m, depuis la cheville) ; la semelle est mesurée sur le maillage (soleDepth). */
const REAL_FOOT = { heel: -0.045, ball: 0.115 };
const ANKLE_BONE = 0.06;
/** Épaules plus larges que ça (m, demi-largeur) : une carrure d'homme (il se tient et marche autrement). */
const BROAD_SHOULDER = 0.17;
/** Épaules tombantes (rad des clavicules) : celles des modèles, bras le long du corps, restaient carrées. */
const SHOULDER_SLOPE = { slim: 0.09, broad: 0.05 };
/** Quand les clavicules montent, les épaules (et les bras) montent avec elles (m par rad). */
const GIRDLE_LIFT = 0.2;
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
    pelvis: a.pelvis ?? a.torso,
    spine_01: a.waist ?? a.torso,
    spine_02: a.chest,
    spine_03: a.chest,
    clavicle_l: a.chest,
    clavicle_r: a.chest,
    neck_01: a.torso,
    // Haut du cou (os de la tête d'origine) : il suit la tête du jeu, le cou se plie quand elle tourne ou se penche.
    Head: a.head ?? a.torso,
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

/**
 * Clé du modèle d'un personnage : son personnage réaliste (avatarCharacters.js), sinon le corps dessiné de son type.
 * lookOrKind : une apparence, ou directement 'child', 'woman' ou 'man' (corps dessiné).
 */
export function bodyModelKey(lookOrKind = 'child') {
  if (typeof lookOrKind === 'string') return BODY_KEYS[lookOrKind] ?? AVATAR_BODY_KEY;
  const kind = bodyKind(lookOrKind);
  const id = characterOf(lookOrKind, kind);
  return id ? characterKey(id) : BODY_KEYS[kind];
}

/** Personnage réaliste (tête, visage et cheveux dans le GLB) ? */
export const isRealCharacter = (look) => !!characterOf(look, bodyKind(look));

/** Vrai si le corps de ce personnage (ou de ce type) est prêt (son GLB est chargé). */
export const hasAvatarBody = (lookOrKind = 'child') => !!getModel(bodyModelKey(lookOrKind));

const waiting = new Map();
const requested = new Set();

/** Demande le GLB d'un corps (une fois) ; à son arrivée, les personnages qui l'attendent changent de corps. */
export function requestAvatarBody(lookOrKind = 'child') {
  const key = bodyModelKey(lookOrKind);
  if (requested.has(key)) return;
  requested.add(key);
  loadModel(key).then((gltf) => {
    if (!gltf) return;
    for (const { a, look, bump } of waiting.get(key) ?? []) upgrade(a, look, bump);
    waiting.delete(key);
  });
}

/** Personnage construit avant l'arrivée du GLB : il prendra le corps souple dès qu'il sera là. */
export function upgradeWhenReady(a, look, bump = null) {
  const key = bodyModelKey(look);
  if (!waiting.has(key)) waiting.set(key, new Set());
  waiting.get(key).add({ a, look, bump });
  requestAvatarBody(look);
}

/**
 * Remplace le corps procédural (objets marqués userData.avatarBody : membres, et pour un personnage réaliste la tête
 * sculptée, le visage et les cheveux) par le corps souple.
 */
function upgrade(a, look, bump) {
  const old = [];
  a.root.traverse((o) => {
    if (o.userData.avatarBody) old.push(o);
  });
  for (const o of old) {
    o.parent?.remove(o);
    o.traverse((m) => {
      if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    });
  }
  attachAvatarBody(a, look, bump);
  a.onBody?.(); // (la bombe déjà sur la tête s'ajuste au vrai crâne)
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

/**
 * Niveaux de détail [maillage, distance]. look.closeUp : écran du personnage ; look.isPlayer : le personnage de la joueuse,
 * au milieu de l'écran tout le temps (le corps allégé, à 7 m sur un téléphone, avait des manches anguleuses) : toujours
 * le corps complet.
 */
function levelsFor(look, isReal) {
  if (look.closeUp || (look.isPlayer && isReal)) return [['high', 0]];
  if (gfx.quality === 'high') return [['high', 0], ['low', LOD_DISTANCE]];
  return isReal ? [['high', 0], ['low', LOD_DISTANCE_LOW]] : [['low', 0]];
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

/** Les maillages rangés par distance, dans leurs matières. */
function bodyLevels(meshes, levels, mats, hairEdge) {
  const lod = new THREE.LOD();
  lod.name = 'avatarBody';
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
      // (de près seulement : au loin, le cœur des mèches suffit)
      if (hairEdge && m.material === mats.hair && dist === 0) level.add(hairEdgeMesh(m, hairEdge));
    }
    lod.addLevel(level, dist);
  }
  return lod;
}

/**
 * Pose le corps souple sur le personnage a (buildAvatar, groupes au repos ou animés) ; renvoie false si le GLB n'est
 * pas encore chargé. bump : relief de tissu (qualité haute) ou null ; gltf : le GLB (celui du jeu par défaut).
 */
export function attachAvatarBody(a, look, bump = null, gltf = getModel(bodyModelKey(look))) {
  if (!gltf) return false;
  const real = realMarks(gltf);
  // (le repos se mesure bassin et hanches à leur place, même si le personnage marchait déjà)
  if (a.hips) restHips(a);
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
  if (real) {
    fitRealHead(a, real, skeleton, drivers);
    fitRealFrame(a, real, soleDepth(gltf, meshes.high ?? meshes.low));
  }
  const isFine = !!real?.tint && (look.closeUp || gfx.quality === 'high');
  if (isFine) for (const m of meshes.high ?? []) m.geometry = fineGeometry(m);
  // (variantes du maillage, bombe, bonnet : mesurés au repos, avant de déplacer les os)
  const dress = real ? dressUp(a, look, real, meshes) : null;
  const groups = [...new Set(Object.values(drivers))];
  const rest = restMatrices(a, groups);
  // Repos de chaque os (repère du GLB = repère du personnage : +Y en haut, +Z devant), avant de les déplacer.
  const boneRest = new Map(skeleton.bones.map((b) => [b, b.matrixWorld.clone()]));
  const hair = real ? growHair(look, skeleton, meshes, { bone: boneRest.get(skeleton.getBoneByName('Head')), group: rest.get(a.head) }) : null;
  const tmp = new THREE.Matrix4();
  for (const b of skeleton.bones) {
    const g = drivers[b.name];
    if (!g) continue;
    // Os accroché au groupe : décalage fixe (repos de l'os vu depuis le repos du groupe).
    tmp.copy(rest.get(g)).invert().multiply(boneRest.get(b));
    g.add(b);
    tmp.decompose(b.position, b.quaternion, b.scale);
  }
  const hands = real ? curlFingers(skeleton, boneRest) : null;
  const mats = real ? realMaterials(collectMaterials(meshes.high ?? meshes.low), real.tint, look) : makeMaterials(collectMaterials(meshes.high ?? meshes.low), look, bump);
  // (au téléphone, en jeu, la frange tient dans un point : un dessin de moins par personnage)
  const hairEdge = isFine && mats.hair ? softHairEdge(mats.hair) : null;
  const lod = bodyLevels(meshes, levelsFor(look, !!real), mats, hairEdge);
  a.root.add(lod);
  for (const [part, group] of dress?.parts ?? []) {
    part.applyMatrix4(rest.get(group).clone().invert());
    group.add(part);
  }
  const clavicles = ['clavicle_l', 'clavicle_r'].map((n) => {
    const bone = skeleton.getBoneByName(n);
    return bone ? { bone, rest: bone.quaternion.clone() } : null;
  });
  a.body = { lod, skeleton, materials: mats, clavicles, hair, hands, grip: [0, 0], lids: real ? realLids(skeleton) : null, tint: real?.tint ?? null };
  a.realHead = dress?.helmet ? { helmet: dress.helmet, straps: dress.straps, rest: rest.get(a.head) } : null;
  if (real?.tint) applyTint(mats, teenStyle(look), real.tint);
  return true;
}

// ------------------------------------------------------------------ personnages réalistes (avatarCharacters.js)

/**
 * Tête du visage sculpté (repère de sa tête, avatarHead.js) : yeux à 6,4 cm au-dessus du centre et 11 cm devant, haut
 * du crâne 14,6 cm au-dessus des yeux. La tête d'un personnage réaliste est placée et mise à l'échelle pour que ces
 * repères tombent sur les siens : les gestes autour de la tête (se gratter, la bombe) restent à leur place.
 */
const SCULPT_EYE_Y = 0.064;
const SCULPT_EYE_Z = 0.11;
const SCULPT_EYE_TO_TOP = 0.146;
/** Part de la hauteur des cheveux comptée dans la taille de la tête (les cheveux ne sont pas le crâne). */
const HEAD_FIT = 0.9;
/** Paupière fermée : la paupière du haut descend de cette part de l'écart avec celle du bas. */
const LID_TRAVEL = 0.85;

/**
 * Un seul squelette pour tous les maillages du personnage (il se calculait une fois par maillage), avec les os de ses
 * cheveux s'ils pendent (avatarHairChain.js) ; renvoie l'état de la chevelure, ou null. À faire avant de déplacer les os.
 */
function growHair(look, skeleton, meshes, head) {
  const all = [...(meshes.high ?? []), ...(meshes.low ?? [])];
  const def = head.bone ? hairChainOf(characterOf(look, bodyKind(look))) : null;
  const first = skeleton.bones.length;
  if (def) for (const m of all) if (!m.material.name.startsWith('body')) m.geometry = chainGeometry(m.geometry, restPositions(m), def, { first, isHair: m.material.name.startsWith('hair') });
  const headBone = skeleton.getBoneByName('Head');
  const grown = def ? hairBones(def, headBone, head.bone, skeleton.boneInverses[skeleton.bones.indexOf(headBone)]) : { bones: [], inverses: [] };
  const shared = new THREE.Skeleton([...skeleton.bones, ...grown.bones], [...skeleton.boneInverses, ...grown.inverses]);
  for (const m of all) if (m.skeleton.bones.length === first) m.skeleton = shared;
  return def ? newHairChain(def, grown.bones, head) : null;
}

/** Pieds (sole : épaisseur de la semelle, m), carrure et pente des épaules d'un personnage réaliste. */
function fitRealFrame(a, real, sole) {
  a.foot = { ...REAL_FOOT, ankle: ANKLE_BONE + sole };
  a.broad = real.shoulder[0] > BROAD_SHOULDER;
  a.slope = a.broad ? SHOULDER_SLOPE.broad : SHOULDER_SLOPE.slim;
}

/** De combien la semelle descend sous le repère du sol de l'ancien corps (m ; mesuré une fois par modèle). */
function soleDepth(gltf, parts) {
  const known = gltf.scene.userData.soleDepth;
  if (known !== undefined) return known;
  let low = 0;
  for (const m of parts.filter((p) => p.material.name.startsWith('body'))) {
    const rest = restPositions(m);
    for (let i = 1; i < rest.length; i += 3) low = Math.min(low, rest[i]);
  }
  gltf.scene.userData.soleDepth = -low;
  return -low;
}

/** Repères d'un GLB de personnage réaliste (tools/personnage-reel : scene.extras.rbx), sinon null. */
function realMarks(gltf) {
  const raw = gltf.scene?.userData?.rbx ?? gltf.userData?.rbx;
  if (!raw) return null;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

/**
 * Personnage réaliste : épaules à la place de celles du GLB (largeur, profondeur), tête du jeu sur la sienne, yeux
 * accrochés à des groupes de la tête (le regard de avatarRig.js les tourne), paupières pilotées par le clignement.
 * À faire avant la mesure des repos (les groupes y changent de place).
 */
function fitRealHead(a, real, skeleton, drivers) {
  const [sx, , sz] = real.shoulder;
  a.arms.forEach((arm, i) => arm.position.set((i === 0 ? 1 : -1) * sx, arm.position.y, sz));
  const eyesY = real.eyes[1];
  const hs = (HEAD_FIT * (real.top - eyesY)) / SCULPT_EYE_TO_TOP;
  a.head.scale.setScalar(hs);
  a.head.position.set(0, eyesY - SCULPT_EYE_Y * hs - a.torso.position.y, real.eyes[2] - SCULPT_EYE_Z * hs);
  a.hairBulk = 0.012;
  a.hat = null;
  a.hairTail = null;
  a.realEyes = true;
  const headRest = restMatrices(a, [a.torso, a.head]).get(a.head).invert();
  a.eyeBalls = ['eye_l', 'eye_r'].map((n) => {
    const bone = skeleton.getBoneByName(n);
    const g = new THREE.Group();
    g.name = `realEye_${n}`;
    if (bone) g.position.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(headRest);
    a.head.add(g);
    drivers[n] = g;
    return g;
  });
  a.lids = [0, 1].map(() => {
    const o = new THREE.Object3D();
    o.rotation.x = LID_OPEN;
    return o;
  });
}

/**
 * Tenue et coiffe d'un personnage réaliste : variantes de maillage (bottes, doudoune, cheveux rentrés), bonnet et
 * écharpe. Renvoie { helmet (coiffe ajustée), straps (sangles, avec la bombe seulement), parts }.
 */
function dressUp(a, look, real, meshes) {
  const style = teenStyle(look);
  const all = meshes.high ?? meshes.low;
  const helmet = fitHelmet(all, real.eyes);
  const isWinter = !!real.tint && style.outfit === 'winter';
  const beanie = isWinter && !style.helmet && !style.bareHead ? fitBeanie(helmet) : null;
  const hat = style.helmet ? helmet : beanie;
  const outfit = real.tint ? style.outfit : 'stable';
  const { hem = 0, isSpiked = false } = CHARACTERS[characterOf(look, bodyKind(look))] ?? {};
  // (les mesures se font sur les formes d'origine)
  const measured = helmet && style.helmet ? helmetStrapShapes(all, real.eyes, helmet) : null;
  for (const m of [...(meshes.high ?? []), ...(meshes.low ?? [])]) {
    const isBody = m.material.name.startsWith('body');
    if (!real.tint && !hat) continue;
    const shape = isBody ? { outfit, hem, isSpiked } : { hat };
    m.geometry = outfitGeometry(m, { ...shape, zones: !!real.tint });
  }
  const parts = [];
  if (isWinter) parts.push([scarfModel(real.shoulder[2]), a.torso]);
  if (beanie) parts.push([beanieModel(beanie), a.head]);
  return { helmet, straps: measured, parts };
}

/** Change les couleurs d'un ado sans le reconstruire ; false si ce personnage ne se teint pas (ou pas encore chargé). */
export function tintAvatar(a, look) {
  if (!a.body?.tint) return false;
  applyTint(a.body.materials, teenStyle(look), a.body.tint);
  return true;
}

/** Paupières du haut d'un personnage réaliste : leur os, son repos et sa course jusqu'à la paupière du bas. */
function realLids(skeleton) {
  return ['l', 'r'].map((s) => {
    const top = skeleton.getBoneByName(`lid_${s}`);
    const low = skeleton.getBoneByName(`lidlow_${s}`);
    if (!top || !low || top.parent !== low.parent) return null;
    return { bone: top, rest: top.position.clone(), travel: low.position.clone().sub(top.position).multiplyScalar(LID_TRAVEL) };
  });
}

/** Matières d'un personnage réaliste : celles du GLB (textures partagées, jamais libérées avec lui). */
function realMaterials(src, tint, look) {
  const isOnPage = !!look.closeUp;
  const wear = { id: characterOf(look, bodyKind(look)), color: look.wear }; // (la couleur de son haut : avatarWear.js)
  const out = {};
  for (const [k, m] of Object.entries(src)) {
    if (tint) {
      out[k] = tintMaterial(m, k, tint);
      continue;
    }
    const c = m.clone();
    for (const t of [c.map, c.normalMap]) if (t) t.userData.shared = true;
    c.metalness = 0;
    out[k] = k === 'body' && c.map ? clothMaterial(c, wear) : c;
  }
  // Mèches : bords fondus par l'anticrénelage, au lieu de marches d'escalier (celles des ados ont leur frange).
  if (out.hair && !tint && (isOnPage || gfx.msaa)) {
    out.hair.alphaToCoverage = true;
    if (!isOnPage) keepFrameAlpha(out.hair); // (l'écran du personnage, lui, est posé sur la page : il a besoin de cet alpha)
  }
  out.skin ??= out.body;
  return out;
}

/** Yeux d'ado au repos : paupières un peu détendues (grand ouverts, ils fixaient). */
const TEEN_LID_REST = 0.07;
const _lidK = (rot) => Math.max(-0.15, Math.min(1, (rot - LID_OPEN) / (LID_CLOSED - LID_OPEN)));

/** Clignement d'un personnage réaliste : la paupière suit la rotation que avatarRig.js donne à a.lids. */
function updateRealLids(a) {
  const rest = a.body.tint ? TEEN_LID_REST : 0;
  a.body.lids.forEach((l, i) => {
    if (!l) return;
    l.bone.position.copy(l.rest).addScaledVector(l.travel, rest + (1 - rest) * _lidK(a.lids[i].rotation.x));
  });
}

const _arm = new THREE.Vector3();
const _lift = new THREE.Quaternion();
const FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * À chaque image, après la pose (updateAvatarLife) : quand un bras se lève (saluer, s'étirer, lancer), l'épaule suit
 * (la clavicule tourne vers le haut) ; sans cela, le haut du bras s'enfonçait dans l'épaule.
 */
export function updateAvatarBody(a) {
  if (a.body?.lids) updateRealLids(a);
  const cl = a.body?.clavicles;
  if (!cl) return;
  closeHands(a);
  const girdle = (a.life?.girdle ?? 0) - (a.slope ?? 0);
  a.shoulderY ??= a.arms[0].position.y;
  for (let i = 0; i < 2; i++) {
    a.arms[i].position.y = a.shoulderY + girdle * GIRDLE_LIFT;
    const c = cl[i];
    if (!c) continue;
    // Direction du bras dans le repère du torse (le groupe de l'épaule est un enfant du torse, comme la poitrine).
    _arm.set(0, -1, 0).applyQuaternion(a.arms[i].quaternion);
    const elevation = Math.acos(Math.max(-1, Math.min(1, -_arm.y)));
    const lift = Math.max(0, elevation - CLAVICLE_START) * CLAVICLE_SHARE + girdle;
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
