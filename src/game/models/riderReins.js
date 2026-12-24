// Les rênes d'un cavalier (la joueuse, un élève, un visiteur en balade) : des anneaux du mors à ses mains, un peu
// détendues, recalculées à chaque image (rubans : reinRibbons.js ; western, tenues à une main : splitReins.js).

import * as THREE from 'three';

import { layRein, showReins } from './reinRibbons.js';
import { REIN_HAND, alongNeck } from './splitReins.js';

/** Une rêne détendue pend au milieu : une part de sa longueur, au plus tant de mètres. */
const SLACK = { share: 0.18, most: 0.12 };
/** Le bout libre d'une rêne western tombe de la main avant d'aller vers l'épaule (part du chemin, m). */
const TAIL = { at: 0.45, drop: 0.05 };

const _ring = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _hand = new THREE.Vector3();
const _spot = new THREE.Vector3();

/** Rênes western : leurs deux bouts libres retombent de la main sur les épaules du cheval. */
function hangTails(mesh, { model, reins, bend }) {
  for (const [i, spot] of reins.tails.entries()) {
    _spot.copy(spot).applyMatrix4(model.body.matrixWorld);
    _mid.lerpVectors(_hand, _spot, TAIL.at).setY(_hand.y - TAIL.drop);
    layRein(mesh, 2 + i, { from: _hand, mid: _mid, to: _spot, bend: bend(i ? -1 : 1, true) });
  }
}

/**
 * Tend mesh (reinRibbons.reinMesh) entre le mors du cheval horse et les mains de avatar. hand : les deux rênes dans cette
 * main-là (au lasso) ; sinon chaque main tient celle de son côté, et la gauche tient tout en western.
 */
export function tieReins(mesh, horse, { avatar, hand }) {
  const { reins } = horse.gearGroup.userData;
  const { model } = horse;
  reins.parent.updateWorldMatrix(true, false);
  const bend = reins.oneHand ? alongNeck(model, reins) : null;
  for (let r = 0; r < 2; r++) {
    _ring.copy(reins.points[r]).applyMatrix4(reins.parent.matrixWorld);
    const side = reins.points[r].x > 0 ? 0 : 1; // (main du même côté que l'anneau)
    avatar.hands[hand ?? (reins.oneHand ? REIN_HAND : side)].getWorldPosition(_hand);
    _mid.lerpVectors(_ring, _hand, 0.5);
    _mid.y -= Math.min(SLACK.most, _ring.distanceTo(_hand) * SLACK.share);
    layRein(mesh, r, { from: _ring, mid: _mid, to: _hand, bend: bend?.(side ? -1 : 1) });
  }
  if (bend) hangTails(mesh, { model, reins, bend });
  showReins(mesh, reins.oneHand ? 4 : 2, reins.color);
}
