// Les bêtes de la ferme partagent leurs programmes de robe (models/coatTrim.js) : à l'ouverture, sur un téléphone, un seul
// programme par espèce au lieu d'un par bête. Celle qui arrive ensuite s'en sert aussi, s'il sait la peindre.

import { gfx } from './gfx.js';
import { gatherCoats } from './models/coatTrim.js';

function coatsOf(roots) {
  const coats = new Set();
  for (const root of roots) {
    root.traverse((o) => {
      if (o.isSkinnedMesh) for (const m of [o.material].flat()) coats.add(m);
    });
  }
  return coats;
}

/** Avant de préparer roots (la scène, farmWarmup.js ; ou des bêtes arrivées ensemble, objectWarmup.js). L'ordinateur, sans robes de loin, garde des programmes au plus juste. */
export function gatherHerd(roots) {
  if (gfx.quality === 'low') gatherCoats(coatsOf(roots));
}

/** Une bête neuve, avant sa première image. */
export function joinHerd(root) {
  if (gfx.quality === 'low') gatherCoats(coatsOf([root]), { canGrow: false });
}
