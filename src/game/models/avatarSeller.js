// Le vendeur derrière son comptoir (animalerie, sellerie) : il attend comme les autres (poids sur une jambe, respiration,
// petits gestes) et tourne les yeux et la tête vers le joueur qui entre. Avant, il restait planté, les bras raides.
import * as THREE from 'three';
import { animateAvatarWalk, updateAvatarLife } from './avatarModel.js';

const LIFE = { speed: 0, face: 0 };
const _at = new THREE.Vector3();

/** Sa place dans la pièce : la racine du personnage monte et descend un peu avec ses jambes, sa place reste au sol. */
export function standAt(avatar, at, rotY) {
  const spot = new THREE.Group();
  spot.position.set(...at);
  spot.rotation.y = rotY;
  spot.add(avatar.root);
  return spot;
}

/** Une image : player (position du joueur dans le monde), ou null s'il n'est pas dans la pièce. */
export function keepShop(avatar, dt, player) {
  LIFE.face = 0;
  if (player) {
    const q = avatar.root.worldToLocal(_at.set(player.x, player.y + 1.4, player.z));
    LIFE.face = Math.atan2(q.x, q.z);
  }
  animateAvatarWalk(avatar, 0, 0);
  updateAvatarLife(avatar, dt, LIFE);
}
