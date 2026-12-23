// L'arrêt glissé (sliding stop) : les postérieurs s'engagent sous lui et glissent, l'avant-main reste légère, le cavalier
// s'assoit ; le sable gicle devant et deux sillons restent. La vitesse, elle, tombe avec son élan (handling.hold).
import * as THREE from 'three';

import { smooth } from '../../sim/western.js';
import { pitchAbout, resetPose } from '../Activities.js';
import { trackGroove } from './ground.js';
import { sandSlide } from './sounds.js';

const EASE_IN = 0.16; // (s)
const EASE_OUT = 0.38;
const SLIDES_FROM = 2.6; // (m/s : moins vite, il s'arrête sans glisser)
const PITCH = -0.15; // (rad : l'avant-main se lève)
const SINK = 0.13; // (m : la croupe s'abaisse)
const HIND_Z = -0.5;
const SIDE = 0.16;

export class SlidingStop {
  constructor(session) {
    this.session = session;
    this.k = 0;
    this.active = false;
    this.marks = [];
  }

  /** Il s'arrête : glissé s'il allait vite, sinon simplement. */
  begin() {
    const { session } = this;
    const { player, audio } = session.game;
    session.handling.hold = true;
    if (this.active || player.speed < SLIDES_FROM * session.scale) return false;
    this.active = true;
    this.from = session.horse();
    this.marks = [-1, 1].map((s) => {
      const m = session.arena.add(trackGroove([{ x: 0, z: 0 }, { x: 0, z: 1 }], { width: 0.2, opacity: 0.55 }));
      m.position.set(this.from.x + Math.cos(this.from.heading) * s * SIDE * session.scale, 0.004, this.from.z - Math.sin(this.from.heading) * s * SIDE * session.scale);
      m.position.addScaledVector(new THREE.Vector3(Math.sin(this.from.heading), 0, Math.cos(this.from.heading)), HIND_Z * session.scale * 0.4);
      m.rotation.y = this.from.heading;
      m.scale.z = 0.01;
      return m;
    });
    sandSlide(audio);
    return true;
  }

  /** Mètres glissés jusqu'ici. */
  get slid() {
    if (!this.from) return 0;
    const h = this.session.horse();
    return Math.hypot(h.x - this.from.x, h.z - this.from.z);
  }

  update(dt) {
    if (!this.active && this.k === 0) return;
    const { player } = this.session.game;
    if (this.active && player.speed < 0.3) this.active = false;
    this.k = this.active ? Math.min(1, this.k + dt / EASE_IN) : Math.max(0, this.k - dt / EASE_OUT);
    if (this.k === 0) {
      this.straighten();
      return;
    }
    this.pose(smooth(this.k, 0, 1), player);
    if (this.active) this.slideMarks(player.speed);
  }

  pose(k, player) {
    const e = this.session.mount;
    const sc = e.scaleGroup.scale.y;
    pitchAbout(e, PITCH * k, 0.05 * sc, HIND_Z * sc, player.avatar?.root);
    e.scaleGroup.position.y -= SINK * k * sc;
    if (player.avatar) player.avatar.root.position.y -= SINK * k * sc * 0.55;
    const mix = (obj, to) => { obj.rotation.x += (to - obj.rotation.x) * k; };
    for (const l of e.model.legs ?? []) {
      if (l.front || !l.knee) continue;
      mix(l.pivot, -0.92);
      mix(l.knee, 0.86);
      mix(l.fetlock, -0.18);
    }
    e.model.neck?.rotateX?.(0.1 * k);
  }

  slideMarks(speed) {
    const { session } = this;
    const h = session.horse();
    const length = this.slid;
    for (const m of this.marks) m.scale.z = Math.max(0.01, length);
    const at = { x: h.x + Math.sin(h.heading) * HIND_Z * 0.2 * session.scale, y: 0, z: h.z + Math.cos(h.heading) * HIND_Z * 0.2 * session.scale };
    if (speed > 1) session.spray.throw(at, h.heading, { n: 4, speed: 1.5 + speed * 0.5, spread: 0.75, lift: 1.9 });
    session.game.rideFeel?.dust?.add?.({ x: at.x + session.arena.root.position.x, y: session.arena.root.position.y, z: at.z + session.arena.root.position.z, heading: h.heading, surface: 'sand', force: 1.2, speed });
  }

  straighten() {
    resetPose(this.session.mount);
    const root = this.session.game.player.avatar?.root;
    if (root) root.rotation.x = 0;
  }

  cancel() {
    this.active = false;
    this.k = 0;
    if (this.session.mount) this.straighten();
  }
}
