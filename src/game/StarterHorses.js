// 🐴 Les trois chevaux du début, debout dans la cour devant le nouveau joueur (src/sim/starterHorses.js). On en touche un :
// on va vers lui, on lui donne un nom, il est à nous. Les deux autres repartent au pas, tranquillement.

import { starterHorses } from '../sim/starterHorses.js';
import { AnimalEntity } from './AnimalEntity.js';

/** Leur place dans la cour (m) : en arc de cercle, chacun tourné vers le joueur qui arrive. */
const PLACES = [{ x: -2.9, z: 1 }, { x: 0, z: 2.6 }, { x: 2.9, z: 1 }];
const ARRIVAL = { x: 0, z: -6 }; // là où le joueur arrive (Game.loadPlace)
const TURN = 0.75; // (rad) un peu de profil : on voit leur robe, pas seulement leur tête
const LEAVE = { speed: 1.7, turn: 1.6, seconds: 14 }; // ils s'en vont vers le pré, et disparaissent au loin
const STAND_BACK = 1.4; // (m) le joueur s'arrête à cette distance

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class StarterHorses {
  constructor(game) {
    this.game = game;
    this.partyId = null;
    this.waiting = []; // les trois, tant qu'on n'a pas choisi
    this.leaving = []; // { e, left (s) }
  }

  get isWaiting() {
    return this.waiting.length > 0;
  }

  /** Tous ceux qu'on voit (Game.allEntities : le vrai modèle peut arriver après eux). */
  all() {
    return [...this.waiting, ...this.leaving.map((l) => l.e)];
  }

  /** Les amène dans la cour, une seule fois par partie. */
  build(profile) {
    if (this.partyId === profile.id) return;
    this.clear();
    const { world, scene } = this.game;
    this.partyId = profile.id;
    this.waiting = starterHorses(profile).map((animal, i) => {
      const e = new AnimalEntity(animal, world, scene);
      const at = PLACES[i];
      e.scripted = true;
      e.heading = Math.atan2(ARRIVAL.x - at.x, ARRIVAL.z - at.z) + (i === 0 ? -TURN : TURN);
      e.position.set(at.x, 0, at.z);
      e.root.rotation.y = e.heading;
      e.snap();
      return e;
    });
  }

  /** La ferme est construite : ils sont là, s'il reste un cheval à choisir. */
  onPlaceLoaded() {
    const { profile } = this.game;
    if (!this.game.isHome) this.clear();
    else this.build(profile);
  }

  clear() {
    for (const e of this.all()) e.dispose();
    this.waiting = [];
    this.leaving = [];
    this.partyId = null;
  }

  /** Le plus proche du joueur (le repère du guide). */
  nearest() {
    const p = this.game.player.position;
    return [...this.waiting].sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0] ?? null;
  }

  /** On en touche un : on va vers lui, puis on choisit. Renvoie vrai si le toucher est pris. */
  onTap(raycaster) {
    if (!this.isWaiting) return false;
    const hit = raycaster.intersectObjects(this.waiting.map((e) => e.root), true)[0];
    let o = hit?.object;
    while (o && !o.userData.entity) o = o.parent;
    if (!o) return false;
    this.walkTo(o.userData.entity);
    return true;
  }

  walkTo(e) {
    this.game.walkTo(e.position, e.radius + STAND_BACK, () => this.game.ui.openStarter(e.data), true);
  }

  /** Il est choisi : il reste où il est, les autres s'en vont. */
  choose(animal, name) {
    const mine = this.waiting.find((e) => e.data === animal);
    if (!mine) return null;
    const { x, z } = mine.position;
    const { heading } = mine;
    this.leaving = this.waiting.filter((e) => e !== mine).map((e) => ({ e, left: LEAVE.seconds }));
    this.waiting = [];
    mine.dispose();
    const adopted = this.game.adopt({ ...animal, pos: [x, z] }, name, 0);
    const e = adopted && this.game.entities.get(adopted.id);
    if (e) e.heading = heading;
    return adopted;
  }

  update(dt, ctx) {
    if (!this.waiting.length && !this.leaving.length) return;
    // (un cheval venu d'ailleurs, du refuge ou de l'animalerie : il n'y a plus de premier cheval à choisir)
    if (this.isWaiting && this.game.profile.animals.some((a) => a.species === 'horse')) this.sendAway();
    for (const e of this.waiting) e.update(dt, ctx);
    for (const l of this.leaving) this.walkAway(l, dt, ctx);
    for (const l of this.leaving) if (l.left <= 0) l.e.dispose();
    this.leaving = this.leaving.filter((l) => l.left > 0);
  }

  sendAway() {
    this.leaving = this.waiting.map((e) => ({ e, left: LEAVE.seconds }));
    this.waiting = [];
  }

  walkAway(l, dt, ctx) {
    const { e } = l;
    const p = e.position;
    l.left -= dt;
    const diff = wrap(-e.heading); // (droit vers le pré, derrière eux)
    e.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * LEAVE.turn);
    e.speed += (LEAVE.speed - e.speed) * Math.min(1, dt * 2);
    p.x += Math.sin(e.heading) * e.speed * dt;
    p.z += Math.cos(e.heading) * e.speed * dt;
    e.snap(dt);
    e.update(dt, ctx);
  }
}
