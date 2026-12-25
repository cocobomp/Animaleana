// Les bêtes de la ferme partagent leurs programmes de robe (models/coatTrim.js) : à l'ouverture, sur un téléphone, un seul
// programme par espèce au lieu d'un par bête. Celle qui arrive ensuite s'en sert aussi, s'il sait la peindre.

import { gfx } from './gfx.js';
import { gatherCoats } from './models/coatTrim.js';

function coatsOf(root) {
  const coats = new Set();
  root.traverse((o) => {
    if (o.isSkinnedMesh) for (const m of [o.material].flat()) coats.add(m);
  });
  return coats;
}

/** Avant de préparer scene (farmWarmup.js). L'ordinateur, sans robes de loin, garde des programmes au plus juste. */
export function gatherHerd(scene) {
  if (gfx.quality === 'low') gatherCoats(coatsOf(scene));
}

/** Une bête neuve, avant sa première image. */
export function joinHerd(root) {
  if (gfx.quality === 'low') gatherCoats(coatsOf(root), { canGrow: false });
}
