// Notre main pendant l'examen (vetScene.js) : à plat sur le poil pour palper, les doigts sur la cloche du stéthoscope, ou
// fermée sur un outil (vetTools.js, gumLens.js). Le bras vient toujours d'en bas de l'image.

import * as THREE from 'three';

import { holdBar } from './holding.js';
import { StrokeHand } from './strokeHand.js';

const FLAT = { curl: 0.1, thumb: 0.1, spread: 0.15 };
const FIST = { curl: 0.62, thumb: 0.95 };
const ARM = 0.5; // (m : l'épaule, dans la direction du bras)
const SLEEVE = 3; // (une manche assez longue pour sortir de l'image, même autour d'un cheval)

export class VetHand {
  /** len : la longueur de l'animal (m), qui donne la taille de la main. */
  constructor(stage, len) {
    this.stroke = new StrokeHand(stage, len, { fade: null });
    this.stroke.hand.getObjectByName('sleeve').scale.x *= SLEEVE;
  }

  /** 1 : une main d'enfant de 13,5 cm. Les outils sont à cette taille. */
  get size() {
    return this.stroke.size;
  }

  get visible() {
    return this.stroke.hand.visible;
  }

  /** Vers où va le bras, de la main à l'épaule (monde). */
  get arm() {
    return this.stroke.arm;
  }

  /** Le bout des doigts posé en point (monde), sur une peau tournée vers normal ; dt : il y glisse (sinon, il y est). */
  lay(point, normal, { dt = null, curl = FLAT.curl } = {}) {
    const { hand } = this.stroke;
    hand.userData.pose({ ...FLAT, curl });
    hand.userData.forearm?.quaternion.identity();
    this.stroke.put(point, normal, dt ?? 1, dt === null);
  }

  /** Fermée sur un manche qui passe en at ; axis : vers le bout de l'outil ; from : d'où vient le bras (directions monde). */
  hold(at, axis, from) {
    const { hand } = this.stroke;
    hand.userData.pose(FIST);
    holdBar(hand, at.clone(), axis, at.clone().addScaledVector(from.clone().normalize(), ARM));
    hand.visible = true;
  }

  hide() {
    this.stroke.show(false);
  }

  dispose() {
    this.stroke.dispose();
  }
}
