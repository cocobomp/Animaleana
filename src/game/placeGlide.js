// 🎥 Elle monte ou descend de cheval : ses yeux changent de place d'un coup, de deux mètres. La vue, elle, y glisse en douceur.

import * as THREE from 'three';

const TIME = 0.6; // (s)
const FARTHEST = 5; // (m) : au-delà, elle a changé d'endroit, pas de monture

const smooth = (t) => t * t * (3 - 2 * t);

export class PlaceGlide {
  constructor() {
    /** Ce qui sépare encore la vue de ses yeux (m) : à ajouter à ce que la caméra regarde. */
    this.gap = new THREE.Vector3();
    this.from = new THREE.Vector3();
    this.last = new THREE.Vector3();
    this.wasUp = null;
    this.left = 0;
  }

  /** À chaque image : la place de ses yeux, et si elle est à cheval. */
  step(dt, place, isUp) {
    const hasChanged = this.wasUp !== null && isUp !== this.wasUp;
    if (hasChanged && this.last.distanceTo(place) < FARTHEST) {
      this.from.subVectors(this.last, place).add(this.gap);
      this.left = TIME;
    } else {
      this.left = Math.max(0, this.left - dt);
    }
    this.gap.copy(this.from).multiplyScalar(smooth(this.left / TIME));
    this.wasUp = isUp;
    this.last.copy(place);
  }
}
