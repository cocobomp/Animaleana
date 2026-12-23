// Les petits moments de la grande animalerie : l'article qui saute dans son sac en papier, le sac qu'on porte à la main,
// l'animal qui montre son nouveau collier ou croque sa friandise, le jouet qu'il essaie.

import * as THREE from 'three';

import { lifeStage } from '../../sim/animal.js';
import { audio } from '../audio.js';
import { INSIDE_LAYER } from '../insideView.js';
import { PaintedSet } from '../models/paintedSet.js';
import { disposePaperBag, paperBagModel } from '../models/paperBagModel.js';
import { addTreat } from '../models/petBowlModels.js';
import { disposeToy, petToyModel } from '../models/petToyModels.js';
import { PetActor, Steps, during, once, smooth } from '../petActor.js';
import { ToyPlay } from '../petToyPlay.js';
import { toySound } from '../petToySounds.js';
import { FLOOR, SHELF_PLAN, SINK, showHeight } from './petMarketPlan.js';
import { popIn } from './petMarketShow.js';
import { floatUp } from './petMarketTry.js';

const BAG = { crouch: 0.1, up: 0.3, fall: 0.22, sit: 0.26, go: 0.36, shrink: 0.4 }; // (s ; shrink : de combien l'article rapetisse en l'air)
const HAND_BAG = 0.27; // (m)
const SNACK = 2.2; // (la friandise du bocal, plus grosse : on la voit)
const FLOOR_UP = FLOOR - SINK; // (le plancher au-dessus de la rue)

const light = (object) => object.traverse((o) => o.layers.enable(INSIDE_LAYER));

/** L'article bondit, un sac en papier s'ouvre dessous, il y tombe ; le sac se tasse, puis file vers toi. */
export class BagDrop {
  constructor(show, onDone) {
    this.show = show;
    this.onDone = onDone;
    const size = Math.max(0.17, Math.min(0.6, show.radius * 1.2));
    this.size = size;
    this.frame = { extra: size * 0.2, lift: size * 0.4, sheet: 0.1 };
    this.from = show.root.position.clone();
    this.at = new THREE.Vector3(this.from.x, showHeight(show.shelf), this.from.z);
    this.bag = paperBagModel(size);
    this.bag.position.copy(this.at);
    this.bag.rotation.y = show.plan.turn + 0.3;
    this.bag.scale.setScalar(0.001);
    light(this.bag);
    show.root.parent.add(this.bag);
    show.isHeld = true;
    this.steps = new Steps(this.script());
  }

  script() {
    const { show, bag, size, from, at } = this;
    const { root } = show;
    const top = size * 1.12;
    const turn = root.rotation.y;
    const to = this.exit();
    return [
      during(BAG.crouch, (k) => {
        const s = Math.sin(Math.PI * k);
        root.scale.set(1 + s * 0.07, 1 - s * 0.16, 1 + s * 0.07);
      }),
      during(BAG.up, (k) => {
        const s = 1 - (1 - k) ** 2;
        root.position.y = from.y + top * s;
        root.rotation.y = turn + s * 1.6;
        root.scale.setScalar(1 - s * BAG.shrink);
        bag.scale.setScalar(Math.max(0.001, popIn(Math.max(0, (k - 0.1) / 0.9))));
      }),
      during(BAG.fall, (k) => {
        root.position.y = from.y + top + (size * 0.4 - top) * k * k;
        root.scale.setScalar(Math.max(0.05, (1 - BAG.shrink) * (1 - k * 0.8)));
      }),
      once(() => {
        root.visible = false;
        toySound.soft();
      }),
      during(BAG.sit, (k) => {
        const s = Math.sin(Math.min(1, k * 1.3) * Math.PI) * 0.17;
        bag.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
      }),
      during(BAG.go, (k) => {
        const s = smooth(k);
        // (il passe par-dessus le bord du meuble, et ne descend qu'après)
        bag.position.set(at.x + (to.x - at.x) * s, at.y + (to.y - at.y) * k ** 3 + Math.sin(Math.PI * k) * size * 0.45, at.z + (to.z - at.z) * s);
        bag.scale.setScalar(1 - s * 0.6);
      }),
      once(() => this.finish()),
    ];
  }

  /** Où file le sac : vers nous, en bas à droite de l'image. */
  exit() {
    const { show, at } = this;
    const a = show.plan.turn + 0.16;
    const near = show.dist * 0.5;
    const side = show.dist * 0.2;
    return new THREE.Vector3(at.x + Math.sin(a) * near + Math.cos(a) * side, at.y - (show.plan.floor ? 0 : show.dist * 0.4), at.z + Math.cos(a) * near - Math.sin(a) * side);
  }

  finish() {
    const { onDone } = this;
    this.stop();
    onDone();
  }

  update(dt) {
    this.steps.update(dt);
  }

  stop() {
    if (this.bag) disposePaperBag(this.bag);
    this.bag = null;
    this.show.root.visible = true;
    this.show.isHeld = false;
  }
}

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Le sac porté à la main, tant qu'on est en ville : il pend droit et se balance un peu quand on marche. */
export class HandBag {
  constructor(game) {
    this.game = game;
    this.mesh = null;
    this.t = 0;
  }

  give() {
    if (this.mesh) return;
    this.mesh = paperBagModel(HAND_BAG);
    this.mesh.userData.handheld = true; // (se voit aussi dans un bâtiment : insideView.js)
    this.game.scene.add(this.mesh);
  }

  update(dt) {
    const { mesh, game } = this;
    if (!mesh) return;
    const hand = game.player.avatar?.hands?.[0];
    mesh.visible = !!hand && !game.player.mount && game.rig.mode === 'third' && game.player.root.visible;
    if (!mesh.visible) return;
    this.t += dt;
    hand.getWorldPosition(_p);
    hand.getWorldQuaternion(_q);
    const sway = Math.min(1, (game.player.speed ?? 0) / 1.4) * Math.sin(this.t * 7) * 0.12;
    mesh.position.set(_p.x, _p.y - HAND_BAG * 1.32, _p.z);
    mesh.rotation.set(sway, game.player.root.rotation.y + Math.PI / 2, 0);
  }

  drop() {
    if (this.mesh) disposePaperBag(this.mesh);
    this.mesh = null;
  }
}

/** D'où l'on regarde l'animal devant ce rayon. */
const stageTurn = (shelf) => SHELF_PLAN[shelf].turn + (SHELF_PLAN[shelf].look ?? 0);

/** Il montre ce qu'il porte, ou croque sa friandise (treat : laquelle), devant le rayon. */
export class PetMoment {
  constructor({ game, entity, shelf, treat = null, onDone }) {
    this.treat = treat;
    this.actor = new PetActor(entity);
    this.floats = [];
    this.group = game.world.interiors.petmarket.model.group;
    this.turn = stageTurn(shelf);
    const [x, z] = SHELF_PLAN[shelf].stage;
    this.center = this.group.localToWorld(new THREE.Vector3(x, FLOOR, z));
    const { actor } = this;
    this.steps = new Steps([
      once(() => this.bring()),
      (dt, t) => actor.go(this.center, actor.trot, dt) || t > 4,
      (dt) => actor.face(this.turn + (treat ? 0.75 : 0.55), dt),
      ...(treat ? this.eat() : this.wear()),
      once(onDone),
      () => false,
    ]);
  }

  bring() {
    const { actor, center, turn } = this;
    if (Math.hypot(actor.pos.x - center.x, actor.pos.z - center.z) < 2.4) return;
    const side = 1.5;
    actor.pos.set(center.x + Math.cos(turn) * side, 0, center.z - Math.sin(turn) * side);
    actor.e.heading = turn - Math.PI / 2;
  }

  heart() {
    const at = this.group.worldToLocal(this.actor.pos.clone());
    at.y += 0.75 * Math.max(0.45, this.actor.e.scale);
    this.floats.push(floatUp(this.group, '❤️', at, { size: 0.2 }));
  }

  wear() {
    const { actor } = this;
    return [
      once(() => {
        actor.pose = actor.species === 'rabbit' ? 'stand' : 'sit';
        audio.animal(actor.species, 'happy', actor.e.data.id, {});
        this.heart();
      }),
      during(1.3),
      once(() => { actor.pose = actor.species === 'dog' ? 'wag' : 'sit'; }),
      during(1),
    ];
  }

  eat() {
    const { actor } = this;
    const bites = [0.8, 0.6, 0.4, 0].flatMap((left) => [once(() => {
      toySound.crunch();
      this.snack.scale.setScalar(Math.max(0.001, left));
    }), during(0.32)]);
    return [once(() => {
      this.serve();
      actor.pose = 'eat';
    }), during(0.45), ...bites, once(() => {
      actor.pose = 'sit';
      this.heart();
      audio.animal(actor.species, 'happy', actor.e.data.id, {});
    }), during(0.9)];
  }

  /** La friandise, posée devant son nez. */
  serve() {
    const { actor } = this;
    const set = new PaintedSet();
    addTreat(set, this.treat, { scale: SNACK });
    this.snack = set.build({ roughness: 0.8 });
    const a = actor.e.heading;
    const at = this.group.worldToLocal(actor.pos.clone());
    this.snack.position.set(at.x + Math.sin(a) * actor.reach * 1.12, FLOOR + 0.002, at.z + Math.cos(a) * actor.reach * 1.12);
    this.snack.rotation.y = a + 0.5;
    light(this.snack);
    this.group.add(this.snack);
  }

  /** Le plan de la caméra : lui en entier. */
  shot() {
    const at = this.center.clone();
    const size = Math.max(0.45, this.actor.e.scale);
    at.y = 0.1 * size;
    return { at, heading: this.turn, dist: 1.1 + 1.5 * size, yaw: 0.12, pitch: 0.24 };
  }

  update(dt) {
    this.steps.update(dt);
    this.actor.update(dt, () => FLOOR_UP);
    this.floats = this.floats.filter((f) => !f(dt));
  }

  stop() {
    this.actor.release();
    if (this.snack) disposeToy(this.snack);
    this.snack = null;
    for (const f of this.floats) while (!f(0.2));
  }
}

const FAR = 1.9; // (m) : plus loin, il arrive tout de suite par le bord de l'image
const PLAY_SHOT = { fetch: 2.7, tug: 2.3, chew: 2.1, nudge: 2.3, chase: 2.7, wand: 2.5, tunnel: 3.5, tree: 3.7 };

/** Il essaie un jouet devant le rayon. */
export class ToyTrial {
  constructor({ game, entity, shelf, id, play, color, onDone }) {
    this.kind = play;
    this.group = game.world.interiors.petmarket.model.group;
    const [x, z] = SHELF_PLAN[shelf].stage;
    const c = this.group.localToWorld(new THREE.Vector3(x, FLOOR, z));
    this.center = c;
    this.turn = stageTurn(shelf) + 0.12;
    this.toy = petToyModel(id, color);
    this.group.add(this.toy);
    this.toy.position.set(x, FLOOR, z);
    light(this.toy);
    if (play === 'tree') this.toy.rotation.y = this.turn - 0.35;
    this.scale = entity.scale;
    this.play = new ToyPlay({ entity, toy: this.toy, id, stage: { x: c.x, z: c.z, turn: this.turn }, heightAt: () => FLOOR_UP, isClumsy: lifeStage(entity.data) === 'baby', onDone });
    this.bring(entity);
  }

  bring({ root, data }) {
    if (Math.hypot(root.position.x - this.center.x, root.position.z - this.center.z) <= FAR) return;
    const from = this.play.at(0.7, data.species === 'cat' ? -0.8 : -1);
    root.position.set(from.x, 0, from.z);
    this.play.actor.e.heading = this.turn + Math.PI * 0.6;
  }

  shot() {
    const at = this.center.clone();
    at.y = this.kind === 'tree' ? 0.42 : -0.1;
    return { at, heading: this.turn, dist: PLAY_SHOT[this.kind] + Math.max(0, this.scale - 0.7) * 0.8, yaw: 0, pitch: 0.36 };
  }

  update(dt) {
    this.play.update(dt);
  }

  stop() {
    this.play.stop();
    disposeToy(this.toy);
  }
}
