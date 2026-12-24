// Notre main, la vraie : une main humaine articulée (hand.glb, tools/main), avec ses plis, ses jointures et ses ongles, à la
// couleur de peau de l'avatar. petHand.js la prend dès que le fichier est là.

import * as THREE from 'three';

import { getModel, instantiateGltf } from '../assets.js';
import { endUnderCuff, handSleeve } from './handSleeve.js';

export const HAND_KEY = 'hand';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
/** Part du poing que prend chaque phalange (rad), et ce qu'elles gardent de pli, main ouverte. */
const CURL = [1.2, 1.5, 0.95];
const EASE = [0.02, 0.1, 0.07];
const SPREAD = 0.13;
const CLOSED = 0.1; // (au repos, les doigts se rapprochent)
/** Où pointe le pouce (os du bas) : le long de la main, puis en face des doigts ; et le pli de ses deux phalanges. */
const THUMB = {
  open: v3(0.83, 0.12, 0.54).normalize(),
  held: v3(0.62, 0.77, 0.16).normalize(),
  bend: [0.02, 0.1],
  close: [0.42, 0.62],
};
/** Le milieu de son épaisseur (m) : le fichier a son origine plus près du dos de la main. */
const MIDDLE = v3(0, -0.0065, 0);
/** Où passe ce qu'elle tient (m, main de taille 1), quel que soit le poing : mesuré sur la main fermée, elle se décale. */
export const HELD = v3(0.032, 0.0185, 0);
const FIST = { from: 0.3, to: 0.52, reach: 0.0815, slide: 0.094, high: 0.0325, tight: 0.75, lower: 0.018 };
const RELIEF = 1.15;
const BLUSH = new THREE.Color(0xff8f7c); // (le sang sous la peau, sur les bords)

function skinMaterial(mesh, skin, gain) {
  const color = new THREE.Color(skin);
  const { map, normalMap } = mesh.material;
  return new THREE.MeshPhysicalMaterial({
    map, normalMap, normalScale: new THREE.Vector2(RELIEF, RELIEF), roughness: 0.58,
    color: color.clone().multiplyScalar(1 / gain), // (la texture ne porte que le détail, de moyenne `gain`)
    sheen: 0.45, sheenRoughness: 0.5, sheenColor: color.clone().lerp(BLUSH, 0.55),
  });
}

/** Les os du pouce : de quoi l'amener de sa place d'origine vers une direction de la main. */
function thumbSwing(bone) {
  const rest = bone.quaternion.clone();
  const axis = v3(1, 0, 0).applyQuaternion(rest);
  const [open, held] = [THUMB.open, THUMB.held].map((to) => new THREE.Quaternion().setFromUnitVectors(axis, to).multiply(rest));
  return (k) => bone.quaternion.slerpQuaternions(open, held, k);
}

/** Le décalage de la main (m) pour que le creux du poing reste en HELD. */
function shiftFor(curl, out) {
  const hollow = out.set(FIST.reach - FIST.slide * curl, FIST.high - FIST.lower * Math.max(0, curl - FIST.tight), 0);
  const isFist = THREE.MathUtils.smoothstep(curl, FIST.from, FIST.to);
  return hollow.negate().add(HELD).lerp(MIDDLE, 1 - isFist);
}

/** pose({ curl, thumb, spread }) : comme petHand.js. */
function poser(bones, body) {
  const rest = Object.fromEntries(Object.entries(bones).map(([name, bone]) => [name, bone.quaternion.clone()]));
  const swing = thumbSwing(bones.thumb1);
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const bend = (name, z, y = 0) => bones[name].quaternion.copy(rest[name]).multiply(turn.setFromEuler(euler.set(0, y, z)));
  return ({ curl = 0.12, thumb = 0, spread = 0 } = {}) => {
    FINGERS.forEach((finger, i) => {
      const c = curl * (0.96 + i * 0.02); // (l'index se plie un peu moins que le petit doigt)
      const aside = (i - 1.5) * (spread * SPREAD * (1 - Math.min(1, curl)) - CLOSED);
      CURL.forEach((share, k) => bend(`${finger}${k + 1}`, EASE[k] + c * share, k === 0 ? aside : 0));
    });
    shiftFor(curl, body.position).multiplyScalar(body.scale.x);
    swing(Math.min(1, thumb));
    THUMB.bend.forEach((open, k) => bend(`thumb${k + 2}`, open + thumb * THUMB.close[k]));
  };
}

/** Notre main d'après hand.glb, ou null si le fichier n'est pas (encore) là. Mêmes réglages que petHand.js. */
export function realHand(keep, { skin, sleeve, size, forearm, fade }, gltf = getModel(HAND_KEY)) {
  if (!gltf) return null;
  const { scene } = instantiateGltf(gltf);
  const bones = {};
  let mesh = null;
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isSkinnedMesh) mesh = o;
  });
  keep(mesh.material); // (la copie faite par instantiateGltf)
  mesh.material = keep(skinMaterial(mesh, skin, gltf.scene.userData.gain ?? 1));
  if (fade) endUnderCuff(mesh.material, forearm);
  mesh.frustumCulled = false; // (sa boîte est celle de la main ouverte)
  keep(mesh.skeleton);
  scene.scale.setScalar(size);
  bones.forearm.add(handSleeve(keep, { color: sleeve, bare: forearm, fade }));
  bones.forearm.children.at(-1).position.sub(bones.forearm.position);
  const hand = new THREE.Group();
  hand.add(scene);
  hand.userData.pose = poser(bones, scene);
  hand.userData.forearm = bones.forearm;
  return hand;
}
