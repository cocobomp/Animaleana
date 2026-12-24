// Le studio de « Mon vrai animal » : un fond clair uni, une lumière douce de face, et la vraie ombre de l'animal sur le
// sol. Les mêmes lumières que les vignettes (src/game/thumbs.js) : sa photo dans les listes aura les mêmes couleurs.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const BACKDROP = 0xe4ede7;
const SKY = { top: 0xffffff, ground: 0xcdbfa8, intensity: 0.55 };
const KEY = { color: 0xfff3e2, intensity: 1.9, direction: new THREE.Vector3(-0.55, 1.1, 0.75).normalize() };
const ENVIRONMENT = { intensity: 0.75, blur: 0.04, near: 0.1, far: 100, size: 64 };
const SHADOW = { opacity: 0.2, map: 1024, bias: -0.0006, normalBias: 0.02, softness: 5 };
const REACH = 1.4; // (l'ombre couvre l'animal et ce qu'il projette, en rayons de sa boîte)

/** Une pièce blanche et douce, pour les reflets (peinte une fois par rendu). */
function paintRoom(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, ENVIRONMENT.blur, ENVIRONMENT.near, ENVIRONMENT.far, { size: ENVIRONMENT.size });
  room.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  pmrem.dispose();
  return target;
}

function makeKey() {
  const key = new THREE.DirectionalLight(KEY.color, KEY.intensity);
  key.castShadow = true;
  key.shadow.mapSize.set(SHADOW.map, SHADOW.map);
  key.shadow.bias = SHADOW.bias;
  key.shadow.normalBias = SHADOW.normalBias;
  key.shadow.radius = SHADOW.softness;
  return key;
}

/** Décor d'une scène de soin (CareStage, option set) : { group, fit(points), restore(stage), dispose() }. */
export function petStudio(stage) {
  const { scene, renderer, headless } = stage;
  const group = new THREE.Group();
  const key = makeKey();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: SHADOW.opacity }));
  floor.receiveShadow = true;
  group.add(new THREE.HemisphereLight(SKY.top, SKY.ground, SKY.intensity), key, key.target, floor);
  scene.background = new THREE.Color(BACKDROP);
  scene.environmentIntensity = ENVIRONMENT.intensity;
  let room = null;
  const light = () => {
    room?.dispose();
    room = headless ? null : paintRoom(renderer);
    scene.environment = room?.texture ?? null;
  };
  light();
  return {
    group,
    /** La lumière, le sol et l'ombre à la taille de l'animal (ses bords, THREE.Vector3), de quelque côté qu'il soit tourné. */
    fit(points) {
      const center = new THREE.Vector3(0, Math.max(...points.map((p) => p.y)) / 2, 0);
      const radius = Math.max(...points.map((p) => p.distanceTo(center))) * REACH;
      key.target.position.copy(center);
      key.position.copy(center).addScaledVector(KEY.direction, radius * 3);
      Object.assign(key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: radius, far: radius * 5 });
      key.shadow.camera.updateProjectionMatrix();
      floor.scale.setScalar(radius * 2);
    },
    restore: light,
    dispose() {
      room?.dispose();
      key.shadow.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
    },
  };
}
