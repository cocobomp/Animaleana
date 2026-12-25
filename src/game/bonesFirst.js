// Les os partent avant le dessin. three.js envoie les os de chaque corps à la carte graphique — une petite image par
// squelette — juste avant de le dessiner, donc au milieu de l'image. Elle doit alors ranger en mémoire tout ce qu'elle a déjà
// dessiné (couleurs et profondeurs, quatre échantillons par point), recevoir les os, puis tout reprendre : une coupure par
// bête, une par passant. Envoyés tous ensemble avant le premier trait, ils ne coupent plus rien.
//
// Mesuré dans la cour (Mac M2 Pro, réglages du téléphone) : douze bêtes ajoutaient 5,4 ms à l'image, elles en ajoutent 1,2 ;
// deux passants 2,4 ms, puis rien. La même image, au point près.

import * as THREE from 'three';

/** Le rendu en train de faire une image. Il met les os à jour en listant ce qu'il voit : rien n'est encore dessiné. */
let drawing = null;
let isPatched = false;

/** Un squelette mis à jour pendant une image part aussitôt pour la carte graphique. */
function sendOnUpdate() {
  if (isPatched) return;
  isPatched = true;
  const { update } = THREE.Skeleton.prototype;
  THREE.Skeleton.prototype.update = function updateAndSend() {
    update.call(this);
    if (drawing && this.boneTexture) drawing.initTexture(this.boneTexture);
  };
}

/** Pour toutes les images que dessinera renderer. */
export function sendBonesFirst(renderer) {
  sendOnUpdate();
  const { render } = renderer;
  renderer.render = (...args) => {
    const before = drawing;
    drawing = renderer;
    try {
      render.apply(renderer, args);
    } finally {
      drawing = before;
    }
  };
}
