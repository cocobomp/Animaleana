// Tourner autour de l'animal, s'en approcher, aller voir une tache : où est la caméra, à chaque image. Règles pures (des
// nombres et des tableaux), sans WebGL : tests/petOrbit.test.js.
//
// yaw : la direction d'où on le regarde, dans son repère à lui (0 : de face ; positif : de son côté gauche). pitch : la
// hauteur du regard. zoom : 1, tout l'animal ; au-delà, on s'approche de focus (un point de son repère).

import { fitView } from '../thumbs.js';

export const FOV = 30;
const PAD = 1.08;
/** Ce qu'on regarde est un peu au-dessus du milieu (part de la hauteur) : les boutons posés en bas ne le cachent pas. */
const LIFT = { whole: 0.02, near: 0.14 };
/** Les directions essayées pour trouver le recul qui le montre en entier de tous les côtés. */
const AROUND = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 8);
const PITCH_STEP = 0.05;
const PITCH = { rest: 0.2, min: -0.08, max: 0.95 };
export const MAX_ZOOM = 3.2;
/** Demi-vies (s) : vers un but, et l'élan quand on lâche. */
const HALF = { turn: 0.16, zoom: 0.17, glide: 0.16 };
const TINY = 1e-4;

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (dt, half) => 1 - Math.pow(0.5, dt / half);
/** L'angle équivalent à a, à un tour près, le plus proche de near. */
const nearAngle = (a, near) => near + ((((a - near) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;

/** Un point du repère de l'animal, l'animal tourné pour être vu de yaw (la caméra reste devant, en +z). */
export const turned = ([x, y, z], yaw) => [x * Math.cos(yaw) - z * Math.sin(yaw), y, x * Math.sin(yaw) + z * Math.cos(yaw)];

export class PetOrbit {
  /** restYaw : d'où on le voit en ouvrant (de trois quarts) ; isStill : sans mouvement de caméra (moins d'animations). */
  constructor({ restYaw, isStill = false }) {
    Object.assign(this, { yaw: restYaw, pitch: PITCH.rest, zoom: 1, focus: null, spin: 0, isHeld: false, isStill, points: [] });
    this.goal = { yaw: restYaw, pitch: PITCH.rest, zoom: 1 };
  }

  /** Les bords de l'animal, dans son repère : ce qui doit tenir dans l'image. */
  setOutline(points) {
    this.points = points;
    this.backing = null;
  }

  /** Le doigt tourne l'animal : dx, dy en radians. */
  drag(dx, dy) {
    this.goal.yaw -= dx;
    this.goal.pitch = clamp(this.goal.pitch + dy, PITCH.min, PITCH.max);
    this.yaw = this.goal.yaw;
    this.spin = 0;
  }

  /** Le doigt est parti en plein élan (radians par seconde) : l'animal finit de tourner en douceur. */
  release(speed) {
    this.spin = this.isStill ? 0 : -speed;
  }

  /** Deux doigts : k fois plus près de focus. */
  pinch(k, focus) {
    this.goal.zoom = clamp(this.goal.zoom * k, 1, MAX_ZOOM);
    this.zoom = this.goal.zoom;
    this.lookAt(focus);
  }

  /** Va voir ce point : yaw (null : sans tourner), pitch, zoom. */
  visit({ focus, yaw = null, pitch = PITCH.rest, zoom = 1 }) {
    this.spin = 0;
    this.goal = { yaw: yaw ?? this.goal.yaw, pitch: clamp(pitch, PITCH.min, PITCH.max), zoom: clamp(zoom, 1, MAX_ZOOM) };
    this.lookAt(focus);
  }

  lookAt(focus) {
    if (!focus) return;
    // (déjà près d'un autre point : on glisse de l'un à l'autre, voir step)
    this.focusGoal = focus;
    this.focus ??= focus;
  }

  /** Tout l'animal de nouveau, du même côté. */
  backOff() {
    this.goal.zoom = 1;
  }

  /** Le côté de l'animal qu'on voit : 'left' ou 'right'. */
  get seenSide() {
    return Math.sin(this.yaw) >= 0 ? 'left' : 'right';
  }

  step(dt) {
    if (this.spin) {
      this.goal.yaw += this.spin * dt;
      this.spin *= Math.pow(0.5, dt / HALF.glide);
      if (Math.abs(this.spin) < 0.02) this.spin = 0;
    }
    const [turn, near] = this.isStill ? [1, 1] : [ease(dt, HALF.turn), ease(dt, HALF.zoom)];
    this.goal.yaw = nearAngle(this.goal.yaw, this.yaw);
    this.yaw = lerp(this.yaw, this.goal.yaw, turn);
    this.pitch = lerp(this.pitch, this.goal.pitch, turn);
    this.zoom = lerp(this.zoom, this.goal.zoom, near);
    if (this.focus) this.focus = this.focus.map((v, k) => lerp(v, this.focusGoal[k], near));
    if (this.zoom < 1 + TINY && this.goal.zoom === 1) this.focus = null;
  }

  /** Tout l'animal, vu de yaw et de pitch : { target, distance }. */
  fit(yaw, pitch, aspect) {
    return fitView(this.points.map((p) => turned(p, yaw)), { dir: [0, Math.sin(pitch), Math.cos(pitch)], fov: FOV, aspect, pad: PAD });
  }

  /** Le recul : le même de tous les côtés, il tourne sans grandir ni rapetisser. */
  distance(aspect) {
    const pitch = Math.round(this.pitch / PITCH_STEP) * PITCH_STEP;
    if (this.backing?.pitch !== pitch || this.backing.aspect !== aspect) {
      this.backing = { pitch, aspect, distance: Math.max(...AROUND.map((yaw) => this.fit(yaw, pitch, aspect).distance)) };
    }
    return this.backing.distance;
  }

  /** La caméra de cette image, pour un cadre de rapport aspect : { position, target }. */
  camera(aspect) {
    const dir = [0, Math.sin(this.pitch), Math.cos(this.pitch)];
    const far = this.distance(aspect);
    const whole = this.fit(this.yaw, this.pitch, aspect).target;
    // (de plus près : le regard glisse vers le point visé)
    const near = this.focus ? clamp((this.zoom - 1) / 0.6, 0, 1) : 0;
    const share = near * near * (3 - 2 * near);
    const spot = this.focus ? turned(this.focus, this.yaw) : whole;
    const target = whole.map((v, k) => lerp(v, spot[k], share));
    const distance = far / this.zoom;
    target[1] -= lerp(LIFT.whole, LIFT.near, share) * 2 * distance * Math.tan((FOV * Math.PI) / 360);
    return { position: target.map((v, k) => v + dir[k] * distance), target };
  }
}
