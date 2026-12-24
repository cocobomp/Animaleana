// Le cavalier d'un autre cheval (client d'une balade, élève d'une leçon) : comme la joueuse, il suit l'allure, la foulée
// et le dos de son cheval, ses mains tiennent les rênes, ses cheveux suivent. Avant, il restait à la même hauteur : au
// galop, le cheval descendait sous lui.
import { Matrix4, Vector3 } from 'three';

import { animateAvatarRide, updateAvatarLife } from './avatarRig.js';

/** Hauteur du bassin assis au-dessus du repère du cavalier (m). */
const HIP_HEIGHT = 0.78;
const _seat = new Vector3();
const _m = new Matrix4();
const _inv = new Matrix4();

/** Du tronc du cheval au repère de sa racine (transformations locales du moment ; matrice réutilisée). */
export function bodyToRoot(e) {
  _m.identity();
  for (let o = e.model.body; o && o !== e.root; o = o.parent) {
    if (o.matrixAutoUpdate) o.updateMatrix();
    _m.premultiply(o.matrix);
  }
  return _m;
}

/**
 * Le dos monte, descend et avance sous la selle, le cavalier avec lui. Sa place sur le tronc est prise à la première
 * image, et reprise si le modèle du cheval est remplacé.
 */
function sitOnBack(ride, e) {
  if (!e.model.body || !e.root) return;
  const m = bodyToRoot(e);
  const y = ride.seatY + HIP_HEIGHT;
  if (ride.model !== e.model) {
    ride.model = e.model;
    ride.restZ ??= ride.seatZ;
    ride.inBody = new Vector3(0, y, ride.restZ).applyMatrix4(_inv.copy(m).invert());
  }
  _seat.copy(ride.inBody).applyMatrix4(m);
  ride.bob = _seat.y - y;
  ride.seatZ = _seat.z;
}

/**
 * Le cavalier d'un autre cheval (balade, leçon) prend l'allure, la foulée et le mouvement du dos de ce cheval e : à
 * l'arrêt, il ne bouge plus.
 */
export function followHorse(ride, e) {
  ride.speed = e.speed;
  if (e.gait === undefined || !Number.isFinite(e.phase) || e.model?.gltf) return;
  ride.gait = e.gait;
  ride.phase = e.phase;
  if (e.model) sitOnBack(ride, e);
}

const _life = { speed: 0, riding: true, carry: false };
/** Une image de ce cavalier (ride : réglages de animateAvatarRide) sur son cheval e. */
export function rideAlong(avatar, ride, e, dt) {
  followHorse(ride, e);
  animateAvatarRide(avatar, ride);
  _life.speed = e.speed;
  updateAvatarLife(avatar, dt, _life);
}
