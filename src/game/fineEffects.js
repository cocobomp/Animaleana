// Les effets fins de la lumière et des matières (relief des murs, contact des corps avec le sol, liserés, brume, reflets) :
// tous là quand le décor est complet (sceneryDetail.js), aucun quand l'appareil peine. Un seul uniforme, gfx.fine (0 à 1),
// lu par les shaders : rien ne se recompile, ils vont et viennent en douceur, et à 0 leur calcul est sauté.
import { gfx } from './gfx.js';

const EASE_S = 1.2; // (d'un état à l'autre)

let goal = gfx.fine.value;

/** Le décor est dessiné à cette part (0 à 2). */
export function aimFine(share) {
  goal = share >= 1 ? 1 : 0;
}

/** Une image de dt secondes. */
export function easeFine(dt) {
  const step = dt / EASE_S;
  gfx.fine.value += Math.min(step, Math.max(-step, goal - gfx.fine.value));
}

/** Tout de suite : la ferme s'ouvre, ou un téléphone inconnu montre ce qu'il sait faire (son essai compte alors leur coût). */
export function settleFine() {
  gfx.fine.value = goal;
}
