// 🌑 Une ombre douce sous une petite chose posée (un jouet, un panier sur le plateau du magasin) : elle l'ancre au sol,
// la suit, et pâlit quand elle s'envole. C'est la tache du pied des arbres (contactShadows.js), à sa taille.

import { contactShadows } from './contactShadows.js';
import { INSIDE_LAYER } from './insideView.js';

/** La tache déborde de la chose. */
export const SPREAD = 1.9;
/** (m) Au-dessus du sol : plus bas que les pattes d'un canard en peluche. */
export const LOW = 0.004;
const STRENGTH = 0.6;
const GONE = 0.8; // (m : plus haut, on ne la voit plus)

export class SoftShadow {
  /** size : la moitié de sa largeur et de sa profondeur (m) ; isInside : dans un bâtiment (insideView.js). */
  constructor(parent, { size = [0.1, 0.1], isInside = false } = {}) {
    this.size = size;
    this.mesh = contactShadows([{ x: 0, z: 0, radius: SPREAD }], () => 0, LOW);
    if (isInside) this.mesh.layers.enable(INSIDE_LAYER);
    parent.add(this.mesh);
  }

  /** La chose est au-dessus du point at du sol (repère du parent), à up m de haut, tournée de turn ; k : sa taille (0 à 1). */
  follow(at, { up = 0, turn = 0, k = 1 } = {}) {
    const { mesh, size: [w, d] } = this;
    const near = Math.max(0, 1 - up / GONE);
    const wide = (1 + up) * k;
    mesh.visible = near > 0 && k > 0;
    mesh.position.copy(at);
    mesh.rotation.y = turn;
    mesh.scale.set(w * wide, 1, d * wide);
    mesh.material.opacity = STRENGTH * near ** 2;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
