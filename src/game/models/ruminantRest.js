// Repos des ruminants réalistes (mouton, chèvre, vache) : rythme propre à chaque bête, et lever avant de partir.
import { hashString } from '../../sim/rng.js';

/** Durée (s) pendant laquelle une bête appelée ne se recouche pas : couvre l'animation une image sur trois hors champ. */
export const GO_HOLD = 0.5;

/**
 * Décalage (rad) du rythme de repos d'un animal, tiré de tout son identifiant. (Les deux premières lettres, lues avant,
 * viennent de la date : elles ne changent que tous les 25 jours, et tout le troupeau se couchait en même temps.)
 */
export const restSeedOf = (id) => ((hashString(String(id ?? '')) % 6283) / 1000);

/** La bête doit partir (RealSheepAnim.steer) : elle se lève et reste debout. À appeler une fois par image. */
export function risingToGo(anim, dt) {
  if (!(anim.goFor > 0)) return false;
  anim.goFor -= dt;
  return true;
}
