// Les rênes du western, tenues à une main (bridleWestern, bridleOneEar) : la gauche au milieu, devant la corne ; la
// droite posée sur la cuisse. Les rênes ne se rejoignent pas : leurs deux bouts libres retombent sur les épaules.

import * as THREE from 'three';

import { armIK, avatarBusy, rootToTorso } from './avatarRig.js';
import { rayHit } from './sdf.js';

const _l = new THREE.Vector3();
const _r = new THREE.Vector3();
const _t = new THREE.Vector3();
const _pole = new THREE.Vector3();
/** La main des rênes (0 : la gauche), et où elle se tient par rapport au milieu des deux mains (m). */
export const REIN_HAND = 0;
const HOLD = { x: 0.012, y: 0.045, z: 0.015 };
/** La main libre sur la cuisse : à mi-chemin du genou, au-dessus du jean (m). */
const THIGH = { at: 0.52, up: 0.105, out: 0.012 };
/** Longueur du bout libre qui pend, et son écart à l'épaule (m, cheval de 1,5 m de corps). */
const TAIL = { ahead: 0.3, drop: 0.36, out: 0.018 };

/** Les bras, après la pose de l'allure : à refaire à chaque image. */
export function holdWithOneHand(a) {
  a.root.updateWorldMatrix(true, true);
  const local = (o, v) => a.root.worldToLocal(o.getWorldPosition(v));
  local(a.hands[0], _l);
  local(a.hands[1], _r);
  _t.set((_l.x + _r.x) / 2 + HOLD.x, Math.max(_l.y, _r.y) + HOLD.y, (_l.z + _r.z) / 2 + HOLD.z);
  armIK(a, REIN_HAND, rootToTorso(a, _t), _pole.set(0.55, -1, -0.7), 1);
  if (avatarBusy(a)) return; // (il le caresse : la main droite est prise)
  local(a.legs[1], _l);
  local(a.knees[1], _r);
  _t.lerpVectors(_l, _r, THIGH.at);
  _t.x -= THIGH.out;
  _t.y += THIGH.up;
  armIK(a, 1, rootToTorso(a, _t), _pole.set(-0.8, -0.7, -0.6), 1);
}

/** Où pendent les deux bouts libres (repère du corps) : à gauche et à droite du garrot, au ras du poil. */
export function reinTails(model) {
  const { torso } = model.sdf;
  const k = model.dims.L / 1.5;
  const z = -model.dims.L * 0.05 + TAIL.ahead * k;
  const y = model.backTop(z) - TAIL.drop * k;
  return [1, -1].map((side) => {
    const p = rayHit(torso, [0, y, z], [side, 0, 0], 1.2);
    p.x += side * TAIL.out;
    return p;
  });
}
