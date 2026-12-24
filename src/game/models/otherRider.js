// Un élève ou un visiteur à cheval (cours d'équitation, balade guidée) : assis sur le siège, les pieds dans des étriers
// réglés à ses jambes, les rênes en main. Avant, un enfant avait les pieds en l'air, et personne ne tenait rien.
// Les mesures (riderFit.js) sont prises une fois, en se mettant en selle : à chaque image, seuls ses pieds suivent les
// étriers et les rênes suivent ses mains. La joueuse, vue de près, a mieux (Player.js, fitRider à chaque image).

import * as THREE from 'three';

import { LEG, stirrupFor } from './avatarMotion.js';
import { poseAvatar } from './avatarModel.js';
import { footTo, legReach } from './avatarRig.js';
import { bodyToRoot, rideAlong } from './avatarRider.js';
import { reinMesh } from './reinRibbons.js';
import { fitRider, prepareRiderFit, releaseRiderFit, seatOnSaddle } from './riderFit.js';
import { tieReins } from './riderReins.js';
import { REIN_HAND } from './splitReins.js';

/** Sans mesures (cheval dessiné) : le bassin, un peu en arrière du milieu du dos ; les mains devant le garrot (m). */
const SEAT = { back: 0.05, hip: 0.78, reinsY: 1.02, reinsZ: 0.36 };
/** Jambe presque tendue au plus (m) ; pied dans l'étrier, talon un peu bas, pointe vers l'extérieur (rad). */
const REACH = LEG.thigh + LEG.shin - 0.01;
const FOOT = { heel: -0.22, out: 0.28 };
/** Pour la photo : le bras droit levé (rad), en un quart de seconde ; la main gauche garde les rênes. */
const CHEER = { arm: -2.8, speed: 8 };

const _seat = {};
const _ankle = new THREE.Vector3();
const _leg = new THREE.Vector3();
const _knee = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _euler = new THREE.Euler();

export class OtherRider {
  /** horse : l'animal en scène (AnimalEntity) ; avatar : déjà à sa taille ; scene : où dessiner les rênes. */
  constructor(horse, avatar, scene) {
    Object.assign(this, { horse, avatar, scene, fit: null, reins: null, cheer: 0 });
    this.sit();
  }

  /** En selle (ou de nouveau en selle, après une chute). */
  sit() {
    const { horse, avatar } = this;
    const hasSaddle = !!horse.data.gear?.saddle;
    horse.root.add(avatar.root);
    avatar.root.rotation.set(0, 0, 0);
    /** Les réglages de sa pose, à chaque image (avatarRig.animateAvatarRide). */
    this.ride = this.guess(hasSaddle);
    poseAvatar(avatar, 'ride', this.ride);
    this.fit = prepareRiderFit(horse, avatar, !hasSaddle);
    if (!this.fit) return;
    seatOnSaddle(this.fit, _seat);
    this.ride.seatY = _seat.y;
    this.ride.seatZ = _seat.z;
    poseAvatar(avatar, 'ride', this.ride);
    this.ride.seatY += fitRider(this.fit, avatar);
  }

  /** Sa place à peu près, d'après la taille du cheval et la sienne. */
  guess(hasSaddle) {
    const { model, scale, data: { look } } = this.horse;
    const size = this.avatar.root.scale.x;
    const belly = ((model.dims?.R ?? look.bodyR * (look.fluff ?? 1)) * scale) / size; // (dans son propre repère)
    const foot = stirrupFor(belly, hasSaddle, {});
    return {
      gait: 0, phase: Math.random() * 6, bob: 0, posting: hasSaddle,
      seatY: model.saddleY * scale - SEAT.hip * size, seatZ: -look.bodyLen * scale * SEAT.back,
      reinsY: SEAT.reinsY, reinsZ: SEAT.reinsZ, footX: foot.x, footY: foot.y, footZ: foot.z, kneeOut: foot.out,
    };
  }

  /** Une image : il suit l'allure et le dos de son cheval ; isCheering : il fait signe pour la photo. */
  step(dt, { isCheering = false } = {}) {
    rideAlong(this.avatar, this.ride, this.horse, dt);
    if (this.fit) this.keepFeet();
    this.cheer = Math.min(1, Math.max(0, this.cheer + (isCheering ? dt : -dt) * CHEER.speed));
    if (this.cheer > 0) this.raiseArm();
    this.holdReins(this.cheer > 0 ? REIN_HAND : undefined);
  }

  raiseArm() {
    const { arms, elbows } = this.avatar;
    arms[1].quaternion.slerp(_turn.setFromEuler(_euler.set(CHEER.arm, 0, 0)), this.cheer);
    elbows?.[1].quaternion.slerp(_turn.identity(), this.cheer);
  }

  /** Les étriers suivent le tronc du cheval, les pieds suivent les étriers. */
  keepFeet() {
    const { avatar, fit, horse } = this;
    const toRoot = bodyToRoot(horse);
    fit.feet.forEach((foot, i) => {
      const side = i ? -1 : 1;
      const hip = avatar.legs[i].position;
      _ankle.copy(foot).applyMatrix4(toRoot).sub(avatar.root.position).divideScalar(fit.rider);
      _leg.subVectors(_ankle, hip);
      if (_leg.length() > REACH) _ankle.copy(hip).addScaledVector(_leg.normalize(), REACH);
      legReach(avatar, i, _ankle, _knee.set(side * Math.sin(fit.phi[i]), -0.1, Math.cos(fit.phi[i])));
      footTo(avatar, i, _turn.setFromEuler(_euler.set(FOOT.heel, side * FOOT.out, 0)));
    });
  }

  holdReins(hand) {
    if (!this.horse.gearGroup?.userData.reins) return this.dropReins();
    if (!this.reins) this.scene.add((this.reins = reinMesh()));
    return tieReins(this.reins, this.horse, { avatar: this.avatar, hand });
  }

  dropReins() {
    if (this.reins) this.reins.visible = false;
  }

  /** Il descend, ou il tombe : les étriers reprennent leur longueur. */
  leave() {
    this.dropReins();
    releaseRiderFit(this.fit);
    this.fit = null;
    this.avatar.root.removeFromParent();
  }

  dispose() {
    this.leave();
    this.reins?.removeFromParent();
    this.reins?.geometry.dispose();
    this.reins?.material.dispose();
    this.reins = null;
  }
}
