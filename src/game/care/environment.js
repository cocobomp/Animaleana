// Environnement des reflets des scènes de soin (le pelage, les yeux, le métal, l'eau du seau).
// - Dehors : le ciel du monde (World.envScene : ciel, soleil et sol de la ferme, à la même heure et au même temps),
//   « photographié » une fois par le rendu de la scène (son propre contexte WebGL : la texture du jeu n'y sert pas).
//   L'animal y prend un liseré bleuté en haut et, en dessous, le rebond du sol où il est (bounce.js).
// - Dedans, ou sans monde (aperçus, tests) : une pièce chaude (RoomEnvironment teinté), comme avant.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { ENV_GROUND, floorBounce } from './bounce.js';
import { gameAmbience } from './setting.js';

/** Force des reflets du ciel, dehors (la ferme en a 0,45 à 0,85 selon les nuages). */
export const OUTDOOR_ENV_INTENSITY = 0.6;

// Ciel presque gris dans les soins (0 à 1) : tout près de l'animal, son bleu verdissait les poils crème et roux à l'ombre.
const CARE_SKY_GREY = 0.7;

const ENV_SIZE_HIGH = 128;
const ENV_SIZE_LOW = 64;
const SKY_NEAR = 1;
const SKY_FAR = 1000;
const ROOM_NEAR = 0.1;
const ROOM_FAR = 100;
const ROOM_BLUR = 0.04;

const envSize = (high) => (high ? ENV_SIZE_HIGH : ENV_SIZE_LOW);

/** Une pièce chaude « photographiée » une fois (PMREM) ; tint : la couleur de ses murs. */
export function roomEnvironment(renderer, high, tint = new THREE.Color(1.0, 0.88, 0.72)) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  room.traverse((o) => {
    if (o.isMesh && o.material?.color) o.material.color.multiply(tint);
  });
  const env = pmrem.fromScene(room, ROOM_BLUR, ROOM_NEAR, ROOM_FAR, { size: envSize(high) });
  room.traverse((o) => {
    o.geometry?.dispose?.();
    o.material?.dispose?.();
  });
  pmrem.dispose();
  return env;
}

/** Le ciel du monde (World.envScene) « photographié » par ce rendu-ci, au-dessus d'un sol de la couleur bounce. */
export function skyEnvironment(renderer, envScene, high, bounce = null) {
  const ground = bounce ? envScene.getObjectByName(ENV_GROUND) : null;
  const meadow = ground?.material.color.clone();
  ground?.material.color.copy(bounce).multiplyScalar(ground.userData.daylight ?? 1);
  const { envGrey: grey, envPaint: paint } = envScene.children.find((o) => o.material?.uniforms?.envGrey)?.material.uniforms ?? {};
  const farmGrey = grey?.value;
  if (grey) grey.value = Math.max(farmGrey, CARE_SKY_GREY);
  if (paint) paint.value = 1;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0, SKY_NEAR, SKY_FAR, { size: envSize(high) });
  pmrem.dispose();
  // (le ciel de la ferme retrouve ses couleurs)
  if (grey) grey.value = farmGrey;
  if (paint) paint.value = 0;
  ground?.material.color.copy(meadow);
  return env;
}

/**
 * L'environnement d'une scène de soin (null sans WebGL, dans les tests). outdoor : le décor est dehors ; tint : la
 * couleur de la pièce, dedans (ou dehors sans monde) ; floor : le sol, dehors (bounce.js). Renvoie la cible PMREM
 * (texture, dispose) ou null.
 */
export function careEnvironment(stage, { outdoor = false, tint, floor } = {}) {
  if (stage.headless) return null;
  const sky = outdoor ? stage.game?.world?.envScene ?? null : null;
  if (!sky) return stage.track(() => roomEnvironment(stage.renderer, stage.high, tint));
  const bounce = floorBounce(floor, gameAmbience(stage.game).snowGround);
  return stage.track(() => skyEnvironment(stage.renderer, sky, stage.high, bounce));
}
