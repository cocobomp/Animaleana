// 🙋 Elle joue aussi : pendant l'essai d'un jouet, elle se tient à côté de la caméra, hors de l'image (c'est elle qui
// lance). Avec le plumeau, elle est en face du chat, un peu penchée, et le tient au-dessus de lui.

import * as THREE from 'three';

import { startAvatarGesture, stopAvatarGesture } from '../models/avatarModel.js';

const PLACE = { holding: [-0.8, 0.14], aside: [0.9, 1.5] }; // (m : vers la caméra, à droite)
const HAND = { x: -0.24, y: 0.56, z: 0.38 }; // (m : où va sa main droite, sur le côté ; si bas, elle plie les genoux)
const LONG = 60; // (s : elle garde la main tendue jusqu'à la fin de l'essai)
const GRIP = 0.21; // (m, du milieu de la baguette à sa poignée)
const X = new THREE.Vector3(1, 0, 0);

const _hand = new THREE.Vector3();
const _way = new THREE.Vector3();

export class ToyHolder {
  /** o : { isHolding, at(d, side) (un point de la scène), turn (vers la caméra), home ({ x, z, heading } : où elle revient) }. */
  constructor(player, { isHolding, at, turn, home }) {
    this.player = player;
    this.home = home;
    this.stand({ ...at(...(isHolding ? PLACE.holding : PLACE.aside)), heading: isHolding ? turn : turn + Math.PI });
    if (isHolding) startAvatarGesture(player.avatar, 'offer', { duration: LONG, ...HAND });
  }

  stand({ x, z, heading }) {
    const { player } = this;
    player.auto = null; // (elle marchait peut-être encore vers le rayon)
    player.position.setX(x).setZ(z);
    player.heading = heading;
  }

  /** La baguette part de sa main vers target (point du monde). */
  aim(toy, target) {
    const hand = toy.parent.worldToLocal(this.player.avatar.hands[1].getWorldPosition(_hand));
    toy.parent.worldToLocal(_way.copy(target)).sub(hand).normalize();
    toy.quaternion.setFromUnitVectors(X, _way);
    toy.position.copy(hand).addScaledVector(_way, GRIP);
  }

  release() {
    stopAvatarGesture(this.player.avatar);
    this.stand(this.home);
  }
}
