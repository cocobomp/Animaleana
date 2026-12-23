// Lumière de l'aperçu de l'avatar (écran « Avatar ») : un studio dehors, comme une photo prise dans la cour.
// - La photo du ciel de la ferme (src/game/hdri.js) éclaire un peu le personnage, sous une lumière neutre (le rebond chaud de
//   son sol, plus fort, orangeait les visages) : reflets doux dans les cheveux et les yeux ; avant, deux lampes et un dégradé uni le rendaient plat.
// - Un soleil de trois quarts avec une ombre portée douce sur un sol invisible, et une ombre de contact sous les
//   pieds : le personnage est posé par terre au lieu de flotter sur le fond.
// - Une lumière de face très douce : le visage n'est jamais dans l'ombre.
import * as THREE from 'three';

import { hdriEnvironment, loadHdri } from '../game/hdri.js';
import { addAvatarShadow } from '../game/models/avatarModel.js';

// Sans la photo (pas encore chargée, ou absente) : la lumière d'avant, à peine moins forte que le soleil.
const SKY_ALONE = 1.6;
// Avec la photo : la lumière du ciel vient surtout d'elle, l'hémisphère ne fait plus que déboucher le dessous.
const SKY_WITH_PHOTO = 0.85;
// (assez douces pour qu'un vêtement ait la couleur de sa pastille : plus fortes, un vert sapin virait au menthe)
const PHOTO_INTENSITY = 0.2;
const SUN_INTENSITY = 1.25;
const FILL_INTENSITY = 0.35;
const GROUND_LIGHT = 0xe2e4e6;
// L'ombre du soleil sur le sol : assez légère pour un fond clair, floue comme par temps voilé.
const FLOOR_SHADOW_OPACITY = 0.18;
const SHADOW_MAP = 512;
const SHADOW_RADIUS = 10;
const SHADOW_BLUR_SAMPLES = 16;
const SHADOW_HALF = 1.3;

function castShadows(root) {
  root.traverse((o) => {
    if (o.isMesh && !o.castShadow) o.castShadow = true;
  });
}

/** Prépare la scène de l'aperçu (lumières, sol d'ombre) ; renvoie { setAvatar, dispose }. */
export function setupAvatarStudio(renderer, scene) {
  renderer.shadowMap.enabled = true;
  // (VSM : une ombre floutée pour de bon, comme sous un ciel voilé ; PCFSoft ignore le rayon de flou)
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const hemi = new THREE.HemisphereLight(0xffffff, GROUND_LIGHT, SKY_ALONE);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfffdfa, SUN_INTENSITY);
  sun.position.set(1.2, 6, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  sun.shadow.radius = SHADOW_RADIUS;
  sun.shadow.blurSamples = SHADOW_BLUR_SAMPLES;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF * 2, bottom: -SHADOW_HALF, near: 0.5, far: 12 });
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xf6f9ff, FILL_INTENSITY);
  fill.position.set(-0.8, 0.4, 4);
  scene.add(fill);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: FLOOR_SHADOW_OPACITY, depthWrite: false }),
  );
  floor.receiveShadow = true;
  scene.add(floor);

  let env = null;
  let isDisposed = false;
  loadHdri().then((tex) => {
    if (isDisposed || !tex) return;
    env = hdriEnvironment(renderer, tex);
    if (!env) return;
    scene.environment = env.texture;
    scene.environmentIntensity = PHOTO_INTENSITY;
    hemi.intensity = SKY_WITH_PHOTO;
  });

  return {
    /** Le personnage projette son ombre, et a sa tache de contact sous les pieds (dans parent, qui tourne avec lui). */
    setAvatar(avatar, parent) {
      castShadows(avatar.root);
      addAvatarShadow(avatar, parent);
    },
    /** Le corps réaliste arrive après coup (GLB chargé) : ses maillages projettent aussi leur ombre. */
    sync(avatar) {
      if (avatar) castShadows(avatar.root);
    },
    dispose() {
      isDisposed = true;
      env?.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
    },
  };
}
