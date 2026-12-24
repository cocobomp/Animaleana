// Une main qui tient vraiment quelque chose (longe, stick) : les doigts se ferment autour, le poignet se tourne pour que
// l'objet sorte du côté du pouce dans la direction voulue, la paume vers le corps. Sert au travail à pied.
import * as THREE from 'three';

import { gripFingers } from './avatarHands.js';

const FINGERS = { index: 0.92, middle: 1, ring: 1.04, pinky: 1.08 };
const CLOSE = [0.82, 0.78, 0.5]; // (rad) ce que chaque phalange se plie en plus : un poing sur un manche de 3 cm
const THUMB = { thumb_01: 0.3, thumb_02: 0.42, thumb_03: 0.4 };
const PALM = { along: 0.9, out: 0.021 }; // le creux de la main : part de la paume, puis (m) vers l'avant de la paume
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _w = new THREE.Vector3();
const _f = new THREE.Vector3();
const _n = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);

/** Matrice d'un os dans le repère de la main du jeu (group), sans toucher aux matrices de la scène. */
function inHand(bone, group) {
  const m = new THREE.Matrix4();
  for (let o = bone; o && o !== group; o = o.parent) m.premultiply(_m.compose(o.position, o.quaternion, o.scale));
  return m;
}

/** Ce qu'il faut savoir d'une main : ses axes, le creux de la paume, et de quoi plier chaque phalange. */
function readHand(skeleton, group, s) {
  const bone = (n) => skeleton.getBoneByName(`${n}_${s}`);
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(inHand(bone(n), group));
  if (!['hand', 'index_01', 'middle_01', 'pinky_01', 'thumb_03'].every(bone)) return null;
  const wrist = at('hand');
  const along = at('middle_01').sub(wrist);
  const length = along.length();
  along.normalize();
  const side = at('index_01').sub(at('pinky_01'));
  side.addScaledVector(along, -side.dot(along)).normalize();
  const palm = new THREE.Vector3().crossVectors(side, along);
  const turn = palm.dot(at('thumb_03').sub(at('middle_01'))) > 0 ? 1 : -1;
  palm.multiplyScalar(turn);
  const bend = (name, axis, angle) => {
    const b = bone(name);
    const parent = new THREE.Quaternion().setFromRotationMatrix(_m.extractRotation(inHand(b.parent, group)));
    return { bone: b, rest: b.quaternion.clone(), axis: axis.clone().applyQuaternion(parent.invert()), angle };
  };
  const folds = Object.entries(FINGERS).flatMap(([f, share]) => CLOSE.map((c, k) => bone(`${f}_0${k + 1}`) && bend(`${f}_0${k + 1}`, side, turn * c * share)));
  const thumbs = Object.entries(THUMB).map(([n, c]) => bone(n) && bend(n, along, -turn * c));
  return { along, side, palm, center: wrist.addScaledVector(along, length * PALM.along).addScaledVector(palm, PALM.out), folds: [...folds, ...thumbs].filter(Boolean) };
}

export class AvatarGrip {
  constructor(avatar) {
    this.a = avatar;
    this.read();
  }

  /** (le corps souple peut arriver après : on relit la main à ce moment-là) */
  read() {
    const { body } = this.a;
    this.skeleton = body?.skeleton ?? null;
    // (doigts d'abord détendus : en courant ou sur une corde, ils étaient déjà refermés)
    body?.hands?.forEach((joints, i) => {
      gripFingers(joints, 0);
      body.grip[i] = 0;
    });
    this.hands = ['l', 'r'].map((s, i) => (this.skeleton ? readHand(this.skeleton, this.a.hands[i], s) : null));
  }

  /**
   * Ferme la main i (0 : gauche) sur un objet qui sort côté pouce vers dir (monde) ; angle : entre l'objet et la main (rad) ;
   * k : 0 ouverte à 1 fermée. À appeler quand le bras est placé.
   */
  hold(i, { dir, angle, k }) {
    if (this.skeleton !== (this.a.body?.skeleton ?? null)) this.read();
    const h = this.hands[i];
    if (!h) return;
    for (const f of h.folds) f.bone.quaternion.copy(f.rest).premultiply(_q.setFromAxisAngle(f.axis, f.angle * k));
    if (k <= 0) return;
    const wrist = this.a.hands[i];
    // Les doigts partent sous l'objet, le pouce reste au-dessus.
    _w.copy(_down).addScaledVector(dir, dir.y).normalize();
    _f.copy(dir).multiplyScalar(Math.cos(angle)).addScaledVector(_w, Math.sin(angle));
    _s.copy(dir).multiplyScalar(Math.sin(angle)).addScaledVector(_w, -Math.cos(angle));
    _q.setFromRotationMatrix(_m.makeBasis(_f, _s, _n.crossVectors(_f, _s)));
    const own = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(h.along, h.side, _n.crossVectors(h.along, h.side)));
    _q.multiply(own.invert());
    wrist.parent.updateWorldMatrix(true, false);
    wrist.quaternion.slerp(own.setFromRotationMatrix(_m.extractRotation(wrist.parent.matrixWorld)).invert().multiply(_q), k);
  }

  /** Le creux de la main i (monde), là où passe ce qu'elle tient. */
  center(i, out) {
    const h = this.hands[i];
    return this.a.hands[i].localToWorld(h ? out.copy(h.center) : out.set(0, -0.045, 0.02));
  }

  /** Les doigts reprennent leur pose détendue. */
  release() {
    for (const h of this.hands) for (const f of h?.folds ?? []) f.bone.quaternion.copy(f.rest);
  }
}
