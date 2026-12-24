// 🎾 « L'essayer », pour un jouet : il y joue une fois, devant le rayon (petToyPlay.js). Elle le lance d'à côté de la
// caméra, ou tient le plumeau au-dessus du chat (petMarketHolder.js).

import * as THREE from 'three';

import { lifeStage } from '../../sim/animal.js';
import { INSIDE_LAYER } from '../insideView.js';
import { disposeToy, petToyModel, toyFoot } from '../models/petToyModels.js';
import { ToyPlay } from '../petToyPlay.js';
import { SoftShadow } from '../softShadow.js';
import { ToyHolder } from './petMarketHolder.js';
import { FLOOR, SHELF_PLAN, SINK, stageTurn } from './petMarketPlan.js';

const FAR = 1.9; // (m) : plus loin, il arrive tout de suite par le bord de l'image
const VIEW = { h: -0.1, pitch: 0.36 };
const VIEWS = { // (dist : recul de la caméra ; h : le point qu'elle vise, au-dessus de la rue)
  fetch: { dist: 2.7 }, tug: { dist: 2.3 }, chew: { dist: 2.1 }, nudge: { dist: 2.3 }, chase: { dist: 2.7 },
  wand: { dist: 2.6, h: 0.36, pitch: 0.28 }, tunnel: { dist: 3.5 }, tree: { dist: 3.7, h: 0.42 },
};
const FLOOR_UP = FLOOR - SINK; // (le plancher au-dessus de la rue)

export class ToyTrial {
  /** o : { game, entity, shelf, id (le jouet), play (sa façon de jouer), color, onDone }. */
  constructor({ game, entity, shelf, id, play, color, onDone }) {
    const { stage, stand } = SHELF_PLAN[shelf];
    this.group = game.world.interiors.petmarket.model.group;
    this.center = this.group.localToWorld(new THREE.Vector3(stage[0], FLOOR, stage[1]));
    this.turn = stageTurn(shelf) + 0.12;
    this.view = { ...VIEW, ...VIEWS[play] };
    this.scale = entity.scale;
    this.toy = petToyModel(id, color);
    this.toy.position.set(stage[0], FLOOR, stage[1]);
    if (play === 'tree') this.toy.rotation.y = this.turn - 0.35;
    this.toy.traverse((o) => o.layers.enable(INSIDE_LAYER));
    this.group.add(this.toy);
    this.shadow = play === 'wand' ? null : new SoftShadow(this.group, { size: toyFoot(id), isInside: true });
    this.play = new ToyPlay({
      entity, toy: this.toy, id, shadow: this.shadow, stage: { x: this.center.x, z: this.center.z, turn: this.turn },
      heightAt: () => FLOOR_UP, isClumsy: lifeStage(entity.data) === 'baby', onDone,
    });
    const home = this.group.localToWorld(new THREE.Vector3(stand[0], 0, stand[1]));
    this.holder = new ToyHolder(game.player, {
      isHolding: play === 'wand', at: (d, side) => this.play.at(d, side), turn: this.turn,
      home: { x: home.x, z: home.z, heading: stageTurn(shelf) + Math.PI },
    });
    this.play.holder = this.holder;
    this.bring(entity);
  }

  bring({ root, data }) {
    if (Math.hypot(root.position.x - this.center.x, root.position.z - this.center.z) <= FAR) return;
    const from = this.play.at(0.7, data.species === 'cat' ? -0.8 : -1);
    root.position.set(from.x, 0, from.z);
    this.play.actor.e.heading = this.turn + Math.PI * 0.6;
  }

  shot() {
    const { dist, h, pitch } = this.view;
    return { at: this.center.clone().setY(h), heading: this.turn, dist: dist + Math.max(0, this.scale - 0.7) * 0.8, yaw: 0, pitch };
  }

  update(dt) {
    this.play.update(dt);
  }

  stop() {
    this.play.stop();
    this.holder.release();
    this.shadow?.dispose();
    disposeToy(this.toy);
  }
}
