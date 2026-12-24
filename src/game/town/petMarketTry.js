// 🧺 « L'essayer » : il vient, renifle le panier, monte dedans, tourne deux fois sur lui-même, se couche en rond et
// soupire. Dans son préféré, il s'endort tout de suite et un cœur monte. Un chiot trébuche et s'assoit au milieu.

import * as THREE from 'three';

import { lifeStage } from '../../sim/animal.js';
import { audio } from '../audio.js';
import { emojiTexture } from '../textures.js';
import { INSIDE_LAYER } from '../insideView.js';
import { PetActor, Steps, during, once, smooth } from '../petActor.js';
import { FLOOR, SINK } from './petMarketPlan.js';

const FRAME = { extra: 0.06, lift: 0.1, sheet: 0.08 }; // (pendant l'essai la fiche est petite : on s'approche)
const FAR = 2.6; // (m) : plus loin, il arrive par le bord de l'image
const ASLEEP = 1.15; // (couché en travers, la tête vers toi)
const BACK = { dog: 0.07, cat: 0.08, rabbit: 0 }; // (m, à l'échelle 1 : couché, son corps est devant ses hanches ; il recule au milieu)
// Sous la tente, la toile est basse : il se fait petit pour tourner, puis se couche la tête à l'entrée, un peu au fond (m).
const TENT = { slim: 0.8, turns: 1.5, sec: 2.1, look: 0.18, back: 0.06 };

const HOME_TURN = 1.7; // (s)

/** Un soupir : un souffle qui descend. */
export function sigh() {
  if (!audio.ready()) return;
  audio.burst(audio.sfx, { dur: 0.75, gain: 0.05, attack: 0.18, decay: 0.5, filter: { type: 'lowpass', f: 900, q: 0.6, to: 260 } });
}

/** Un cœur (ou des étoiles) qui monte en se balançant ; se retire tout seul. */
export function floatUp(parent, emoji, at, { size = 0.2, delay = 0 } = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), transparent: true, depthWrite: false, depthTest: false }));
  s.position.copy(at);
  s.renderOrder = 12;
  s.layers.enable(INSIDE_LAYER);
  s.scale.setScalar(0.001);
  parent.add(s);
  let t = -delay;
  return (dt) => {
    t += dt;
    const k = Math.min(1, Math.max(0, t / 1.7));
    s.position.set(at.x + Math.sin(k * 5) * 0.05, at.y + smooth(k) * 0.55, at.z);
    s.scale.setScalar(Math.max(0.001, size * Math.min(1, k * 6) * (1 + Math.sin(k * 14) * 0.07)));
    s.material.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    if (k < 1) return false;
    s.removeFromParent();
    s.material.dispose();
    return true;
  };
}

/** Au magasin : son repère, et son plancher au-dessus de la rue (m). */
const atMarket = (game) => ({ group: game.world.interiors.petmarket.model.group, floor: FLOOR - SINK });

export class BedTrial {
  /**
   * o : { game, entity, show (MarketShow), isLoved, onDone(isLoved), home }. home (firstSleep.js) : { group, floor }, la
   * maison des animaux et la hauteur de son plancher ; il connaît déjà ce panier : il y va tout droit et tourne une fois.
   */
  constructor({ game, entity, show, isLoved, onDone, home }) {
    const place = home ?? atMarket(game);
    Object.assign(this, { show, isLoved, onDone, floor: place.floor, isHome: !!home });
    this.actor = new PetActor(entity);
    this.isPuppy = lifeStage(entity.data) === 'baby';
    this.isTent = show.item.id === 'tent';
    this.frame = FRAME;
    this.floats = [];
    this.root = place.group;
    this.turn = show.plan.turn + 0.16;
    this.center = this.root.localToWorld(new THREE.Vector3(show.root.position.x, 0, show.root.position.z));
    this.top = show.top; // (au-dessus du plancher)
    this.steps = new Steps(this.script());
  }

  /** Un point au sol, devant le panier (d m devant, side m à droite). */
  spot(d, side = 0) {
    const s = Math.sin(this.turn);
    const c = Math.cos(this.turn);
    return { x: this.center.x + s * d + c * side, y: 0, z: this.center.z + c * d - s * side };
  }

  script() {
    const { actor, isPuppy, isLoved } = this;
    const front = this.show.radius * 0.8 + actor.reach + 0.1;
    const door = this.spot(front);
    const bed = { x: this.center.x, y: this.top, z: this.center.z };
    const start = this.turn;
    const r = Math.min(0.12, this.show.radius * 0.16);
    const steps = [
      once(() => this.bring(front)),
      (dt, t) => this.show.face(this.turn, dt) && t > 0.2,
      (dt, t) => actor.go(door, actor.trot, dt) || t > 5,
      (dt) => actor.face(this.turn + Math.PI, dt),
      ...(this.isHome ? [] : this.sniff()),
      during(isPuppy ? 0.62 : 0.5, (k) => actor.hop(door, bed, k, isPuppy ? 0.04 : 0.1)),
      ...(this.isTent ? [this.squeeze(bed, start)] : this.circles(bed, start, r)),
      (dt) => actor.face(this.lying, dt, 6),
      once(() => {
        actor.speed = 0;
        actor.pose = 'down';
      }),
      during(0.7, (k) => this.settle(bed, smooth(k))),
      once(() => sigh()),
      during(isLoved ? 0.35 : 0.9),
    ];
    return [...steps, ...(isLoved ? this.sleep(bed) : [once(() => { actor.e.happyFor = 3; })]), once(() => this.onDone(isLoved)), () => false];
  }

  /** Il fait connaissance avec le panier. */
  sniff() {
    const { actor, isPuppy } = this;
    return [
      once(() => { actor.pose = 'sniff'; }),
      during(isPuppy ? 0.8 : 1.15),
      once(() => { actor.pose = 'stand'; }),
    ];
  }

  /** Deux tours (un seul à la maison) ; le chiot s'assoit par surprise au milieu, puis reprend. */
  circles(bed, start, r) {
    const { actor, isPuppy } = this;
    if (this.isHome) return [during(HOME_TURN, (k, dt) => actor.circle(bed, start, k, { turns: 1, r, dt }))];
    const legs = isPuppy ? [[0, 1.1, 1.9], [1.1, 2, 1.5]] : [[0, 2, 2.6]];
    const list = legs.map(([from, to, sec]) => during(sec, (k, dt) => actor.circle(bed, start + from * Math.PI * 2, k, { turns: to - from, r, dt })));
    if (isPuppy) {
      list.splice(1, 0, once(() => {
        actor.speed = 0;
        actor.pose = 'sit';
        audio.animal(actor.species, 'happy', actor.e.data.id, { pitch: 1.25, gain: 0.5 });
      }), during(0.75), once(() => { actor.pose = 'stand'; }));
    }
    return list;
  }

  /** Sous la tente : un tour et demi, serré. */
  squeeze(bed, start) {
    const { actor } = this;
    return during(TENT.sec, (k, dt) => {
      actor.circle(bed, start, k, { turns: TENT.turns, r: 0, dt });
      this.size(1 - (1 - TENT.slim) * smooth(Math.min(1, Math.min(k, 1 - k) * 7)));
    });
  }

  /** Dans quel sens il se couche. */
  get lying() {
    return this.show.lying ?? this.turn + (this.isTent ? TENT.look : ASLEEP);
  }

  /** En se couchant, il se met bien au milieu (k de 0 à 1). */
  settle(bed, k) {
    const { actor } = this;
    const d = k * (this.isTent ? TENT.back : BACK[actor.species] * actor.e.scale);
    actor.pos.x = bed.x - Math.sin(this.lying) * d;
    actor.pos.z = bed.z - Math.cos(this.lying) * d;
  }

  size(k) {
    const { e } = this.actor;
    e.scaleGroup?.scale.setScalar(e.scale * k);
  }

  sleep(bed) {
    const { actor } = this;
    const isBall = actor.species === 'cat'; // (en boule, il est rond autour de ses hanches)
    return [
      once(() => {
        actor.pose = 'sleep';
        const at = this.root.worldToLocal(actor.pos.clone());
        at.y += 0.28 * Math.max(0.6, actor.e.scale);
        this.floats.push(floatUp(this.root, '❤️', at, { size: 0.24 }), floatUp(this.root, '💤', at.clone().add(new THREE.Vector3(0.12, -0.04, 0)), { size: 0.12, delay: 1.2 }));
        audio.minigame('done');
      }),
      during(0.9, (k) => isBall && this.settle(bed, 1 - smooth(k))),
    ];
  }

  /** S'il est loin, il arrive en trottant depuis le bord de l'image. */
  bring(front) {
    const { actor } = this;
    const d = Math.hypot(actor.pos.x - this.center.x, actor.pos.z - this.center.z);
    if (d <= FAR && d > this.show.radius + actor.reach) return;
    const side = this.show.plan.show[0] > 0 ? -1 : 1;
    const from = this.spot(front + 0.45, side * (this.show.radius + 1.15));
    actor.pos.set(from.x, 0, from.z);
    actor.e.heading = this.turn + Math.PI + side * 0.9;
  }

  /** Acheté : il saute du panier, puis after() (le panier part dans son sac). */
  hopOff(after) {
    const { actor } = this;
    const from = { x: actor.pos.x, y: actor.lift, z: actor.pos.z };
    const to = this.spot(this.show.radius + actor.reach + 0.12, 0.42);
    this.isOver = false;
    this.steps = new Steps([
      once(() => { actor.pose = 'stand'; }),
      (dt, t) => actor.face(Math.atan2(to.x - from.x, to.z - from.z), dt, 14) || t > 0.4,
      during(0.4, (k) => actor.hop(from, to, k, 0.12)),
      once(after),
    ]);
  }

  update(dt) {
    this.steps.update(dt);
    this.actor.update(dt, () => this.floor);
    this.floats = this.floats.filter((f) => !f(dt));
  }

  /** Fini, ou on passe à autre chose : il descend devant le panier (stays : il y reste). */
  stop(stays = false) {
    const p = this.spot(this.show.radius + this.actor.reach + 0.25, 0.35);
    if (this.actor.lift && !stays) this.actor.pos.set(p.x, 0, p.z);
    this.size(1);
    this.actor.release();
    for (const f of this.floats) while (!f(0.2));
  }
}
