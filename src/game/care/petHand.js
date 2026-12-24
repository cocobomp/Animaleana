// Notre main pour les soins : la vraie main articulée (realHand.js), ou celle que dessine le code (drawnHand.js) tant que
// son fichier n'est pas là. Une manche en tricot aux couleurs de l'avatar.
//
// Repère : origine au milieu de la paume, les doigts vers +x, la paume vers +y, le pouce vers +z ; le bras part vers -x (la
// manche est longue : elle sort toujours de l'image). userData.pose({ curl, thumb, spread }) plie la main : curl 0 (à plat)
// → 1 (le poing), thumb 0 (le long de la main) → 1 (en face des doigts, pour tenir), spread : les doigts s'écartent.
// userData.forearm : l'avant-bras et la manche, qui tournent au poignet.

import * as THREE from 'three';

import { drawnHand } from './drawnHand.js';
import { realHand } from './realHand.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const REST = 0.12; // (une main au repos n'est jamais toute plate)
const SMALL = 0.8; // (plus petite, près d'un lapin, elle garde un bras aussi long : il sort toujours de l'image)

/** Couleurs de notre main (celles de l'avatar : peau, haut). */
export function handColors(o = {}) {
  return { skin: o.skin ?? 0xf0c29a, sleeve: o.sleeve ?? 0x3f7fd0 };
}

/**
 * keep : ce qu'on crée, à libérer. grip : la main se ferme d'autant (0 : ouverte). size : échelle (1 : 13,5 cm du poignet au
 * bout du majeur, une main d'enfant). forearm : longueur de l'avant-bras nu, manche retroussée (0 : jusqu'au poignet).
 * fade : la manche s'efface vers le coude, pour une main loin de nous (handSleeve.js).
 */
export function petHand(keep, { skin = 0xf0c29a, sleeve = 0x3f7fd0, grip = 0, size = 1, forearm = 0, fade = null } = {}) {
  const options = { skin, sleeve, size, forearm, fade };
  const hand = realHand(keep, options) ?? drawnHand(keep, options);
  hand.userData.size = size;
  if (size < SMALL) hand.getObjectByName('sleeve').scale.x = SMALL / size;
  hand.userData.pose(grip > 0 ? { curl: 0.15 + grip * 0.85, thumb: Math.min(1, grip * 1.2) } : { curl: REST });
  return hand;
}

/**
 * L'épaule de notre bras, pour une main posée en `at` : en bas et un peu à droite de l'image, vers nous (on tend le
 * bras devant soi ; il entre par le bas de l'image, jamais d'en haut). sc : la scène (sa caméra).
 */
export function shoulderFor(sc, at) {
  const c = sc.camera;
  const right = v3(1, 0, 0).applyQuaternion(c.quaternion);
  const up = v3(0, 1, 0).applyQuaternion(c.quaternion);
  const toCam = c.position.clone().sub(at);
  const d = toCam.length();
  return at.clone().addScaledVector(toCam.normalize(), d * 0.7).addScaledVector(right, d * 0.32).addScaledVector(up, -d * 0.42);
}
