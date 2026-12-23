// 🛣️ Ce qu'on rencontre en route : la base commune. Un événement attend à sa place sur la route (at, en mètres depuis le
// départ) ; ahead dit à combien de mètres il est devant la voiture. Tant qu'il barre la route, la voiture s'arrête toute
// seule stopGap mètres avant.

import * as THREE from 'three';

import { disposeDecor } from '../road/roadside.js';
import { roadsideHeight } from '../road/roadGround.js';

/** Le monde du bord de route, vu par ceux qui y marchent. */
export const ROADSIDE = { heightAt: (x) => roadsideHeight(x), isWater: () => false, resolveCollisions: () => {}, insideBuilding: () => false, fences: [], structureHomes: [], stallOf: () => null, petHouse: null };

export class RoadEvent {
  constructor({ game, scene }) {
    this.game = game;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.at = 0;
    this.ahead = Infinity;
    this.stopGap = 6;
    this.isStarted = false;
    this.time = 0;
    this.view = null; // un autre regard : { pos, look, fov } autour de la voiture (isWatched)
    this.dodge = 0; // (m) : la voiture se décale un peu à gauche
  }

  /** À cette distance (m), ça commence. */
  get startsAt() {
    return 120;
  }

  isBlocking() {
    return false;
  }

  /** La caméra le regarde-t-elle ? D'ordinaire, à l'arrêt devant lui. */
  isWatched(speed) {
    return !!this.view && speed < 1.5 && this.isBlocking() && this.ahead < 14;
  }

  /** Ce qui barre la route : à combien de mètres devant nous, et à quelle vitesse il s'éloigne. */
  get wall() {
    return { at: this.ahead, speed: 0 };
  }

  /** ahead : mètres devant la voiture ; speed : sa vitesse. */
  update(dt, ahead, speed) {
    this.ahead = ahead;
    this.group.position.z = ahead;
    if (!this.isStarted && ahead < this.startsAt) this.isStarted = true;
    if (!this.isStarted) return;
    this.time += dt;
    this.play(dt, speed);
  }

  play() {}

  /** Un coup de klaxon : chacun répond à sa façon. */
  onHorn() {}

  dispose() {
    this.group.removeFromParent();
    disposeDecor(this.group);
  }
}
