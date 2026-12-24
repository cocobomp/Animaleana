// 🚗 Aller en ville et en revenir (game.townTrip) : l'embarquement dans la cour, la route, l'arrivée au parking ; puis le
// retour, tout court. Entre deux scènes, un voile se ferme et se rouvre.

import * as THREE from 'three';

import { t } from '../../i18n.js';
import { planRoad, ROAD_MINUTES } from '../../sim/town.js';
import { showBoarding, showRoad } from '../../ui/townRide.js';
import { h } from '../../ui/dom.js';
import { keepTongueIn } from '../dogMouth.js';
import { warmScene } from '../farmWarmup.js';
import { Boarding } from './Boarding.js';
import { PetScript } from './petScript.js';
import { TownCar } from './TownCar.js';
import { preloadFolk } from './TownFolk.js';
import { TownRoad } from './TownRoad.js';
import { doorThunk } from './townSounds.js';

const VEIL_S = 0.34; // (s) : le voile se ferme
const DRAWN = 3; // (images) : la nouvelle scène a sa caméra et sa lumière avant que le voile se rouvre
const FIRST_STEP = 1 / 60; // (s) : la route se pose (ciel, bas-côtés) avant qu'on la prépare
const FALLBACK = { x: 7.5, z: -13, heading: Math.PI }; // (aucune place dans la cour : la voiture passe la prendre)
// Au retour, où chacun vient autour d'elle (m) : à sa gauche, devant ; on les voit tous.
const GREET = [[0.8, 1.15], [-0.8, 1.15], [1.5, 0.5], [-1.5, 0.5]];
const PET_ROOM = 0.3; // (m)

export class TownTrip {
  constructor(game) {
    this.game = game;
    this.phase = null; // 'board', 'road', 'home', 'bed' (son panier neuf : firstSleep.js)
    this.veil = null;
    this.next = null;
    this.toDraw = 0; // images à dessiner avant de rouvrir le voile
  }

  get active() {
    return !!this.phase;
  }

  /** On y va, avec ces animaux (ids). */
  start(ids) {
    const g = this.game;
    if (this.active || !g.isHome) return false;
    const plan = planRoad(g.profile, ids);
    this.ids = plan.pets;
    this.event = plan.event;
    this.phase = 'board';
    this.fromHome = g.profile.place;
    if (g.player.mount) g.dismount();
    g.ui.closePanel();
    this.curtain(() => this.board(), 'town_letsGo');
    return true;
  }

  /** Le voile se ferme, then() change la scène, il se rouvre ; words : ce qu'on y lit si l'appareil est lent. */
  curtain(then, words) {
    this.takeScreen(true);
    this.veil ??= document.body.appendChild(h('div', { class: 'tw-veil', role: 'status' }, h('span', { 'aria-hidden': 'true' }, '🚗'), h('b', {})));
    this.veil.lastChild.textContent = t(words);
    this.veil.getBoundingClientRect(); // (le navigateur note le départ de la transition)
    this.veil.classList.add('is-shut');
    this.next = then;
    this.toDraw = 0;
    this.wait = VEIL_S;
  }

  /** Une autre scène plein écran derrière le même voile, jusqu'à end(). */
  showScene(phase, open, words) {
    if (this.active) return;
    this.phase = phase;
    this.stopGreeting();
    this.curtain(open, words);
  }

  tick(dt) {
    if (this.toDraw && --this.toDraw === 0) this.unveil();
    if (!this.next) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    const { next } = this;
    this.next = null;
    next();
    if (this.boarding) this.toDraw = DRAWN; // (l'embarquement : toujours la ferme, déjà prête)
    else this.prepare();
  }

  /** La scène est prête et dessinée : on la montre, les compteurs déjà à l'heure. */
  unveil() {
    this.game.ui.refresh();
    this.veil.classList.remove('is-shut');
  }

  /**
   * Derrière le voile, la carte graphique prépare la nouvelle scène par petits lots (farmWarmup.js) : l'écran ne se fige
   * pas à la première image. Pendant ce temps, ni temps de jeu ni image (game.warming).
   */
  prepare() {
    const g = this.game;
    const token = {};
    g.warming = token;
    if (!this.road) g.world.updateSky(g.hour, g.weather, g.player.position, g.sun);
    const { scene, camera } = this.road ?? g;
    const open = () => {
      if (g.warming !== token) return;
      g.warming = null;
      g.clock.getDelta(); // (la préparation ne compte pas dans le temps de jeu)
      this.toDraw = DRAWN;
    };
    warmScene(g.renderer, scene, camera, { isCancelled: () => g.warming !== token }).then(open);
  }

  /** L'écran est à la scène : ni boutons ni joystick de la ferme ; ses messages attendent la fin (UI.toast). */
  takeScreen(on) {
    document.body.classList.toggle('town-ride', on);
    this.game.ui.tripBlocking = on;
    if (!on) this.game.ui.nextToast?.();
  }

  pets() {
    return this.ids.map((id) => this.game.entities.get(id)).filter(Boolean);
  }

  // ---------------------------------------------------------------- l'embarquement

  board() {
    const g = this.game;
    this.pets().filter((e) => e.inside).forEach((e) => e.leaveHouse());
    this.pets().forEach(keepTongueIn);
    g.farmCar.hide(true);
    this.car = new TownCar(g, g.farmCar.spot ?? FALLBACK);
    this.boarding = new Boarding(g, this.car, this.pets());
    this.panel = showBoarding(() => this.leaveYard());
  }

  leaveYard() {
    if (this.next) return;
    this.curtain(() => this.startRoad(), 'town_onWay');
  }

  // ---------------------------------------------------------------- la route

  startRoad() {
    const g = this.game;
    this.panel?.remove();
    this.boarding = null;
    this.car.release();
    this.car.seatAll(this.pets());
    this.phase = 'road';
    preloadFolk(g);
    this.road = new TownRoad(g, this.car, { from: g.profile.place, to: 'ville', kind: this.event });
    this.road.drive(FIRST_STEP, g.input.poll(), { x: 0, y: 0 });
    this.panel = showRoad(this.road, () => this.arrive());
  }

  /** On y est (ou « Arriver »). */
  arrive() {
    if (this.next) return;
    this.curtain(() => this.reachTown(), 'town_nearly');
  }

  reachTown() {
    const g = this.game;
    this.panel?.remove();
    this.panel = null;
    this.road.dispose();
    this.road = null;
    this.car.dispose();
    this.car = null;
    g.player.scripted = false;
    g.farmCar.hide(false);
    g.advanceTime(ROAD_MINUTES / 60);
    g.town.arrive(this.ids);
    this.end();
  }

  end() {
    this.phase = null;
    this.takeScreen(false);
  }

  // ---------------------------------------------------------------- le retour

  goHome() {
    const g = this.game;
    if (this.active || !g.town.active) return;
    this.phase = 'home';
    [0, 180, 420].forEach((ms) => setTimeout(() => doorThunk(0.24), ms));
    this.curtain(() => this.reachYard(), 'town_heading');
  }

  /** Dans la cour : tout le monde descend, content. */
  reachYard() {
    const g = this.game;
    const ids = g.animalsHere().map((a) => a.id);
    g.advanceTime(ROAD_MINUTES / 60);
    g.town.leave();
    doorThunk(0.26);
    this.end();
    this.greet(ids);
  }

  /** Ils sautent de la voiture et viennent devant elle, de chaque côté. */
  greet(ids) {
    const g = this.game;
    const { position: p } = g.player;
    this.scripts = ids.map((id) => g.entities.get(id)).filter(Boolean).map((e, i) => {
      const goal = this.greetSpot(i);
      const out = g.farmCar.group?.parent ? g.farmCar.at(0.25 * (i % 2 ? -1 : 1), -3) : goal;
      e.scripted = true;
      keepTongueIn(e);
      e.position.set(out.x, g.world.heightAt(out.x, out.z), out.z);
      return new PetScript(e, (x, z) => g.world.heightAt(x, z))
        .wait(0.25 + i * 0.3)
        .walk(goal, e.data.species === 'dog' ? 3.4 : 2)
        .turn(Math.atan2(p.x - goal.x, p.z - goal.z))
        .run(() => {
          e.scripted = false;
          e.happyFor = 4;
          e.emit('💕', 3);
          e.speak('happy', 2);
        });
    });
  }

  stopGreeting() {
    for (const s of this.scripts ?? []) s.who.scripted = false;
    this.scripts = null;
  }

  greetSpot(i) {
    const { player, world } = this.game;
    const [left, ahead] = GREET[i % GREET.length];
    const [s, c] = [Math.sin(player.heading), Math.cos(player.heading)];
    const spot = new THREE.Vector3(player.position.x + s * ahead + c * left, 0, player.position.z + c * ahead - s * left);
    world.resolveCollisions(spot, PET_ROOM);
    return spot;
  }

  /** On quitte la partie en route : tout est rangé (elle est encore à la ferme dans la partie enregistrée). */
  reset() {
    this.panel?.remove();
    this.panel = null;
    this.road?.dispose();
    this.road = null;
    this.car?.dispose();
    this.car = null;
    this.boarding = null;
    this.scripts = null;
    this.next = null;
    this.toDraw = 0;
    this.veil?.classList.remove('is-shut');
    if (this.active) this.end();
    this.game.farmCar.hide(false);
    if (this.game.player) this.game.player.scripted = false;
    this.game.town.clear();
    document.body.classList.remove('in-town');
  }

  // ---------------------------------------------------------------- chaque image

  /** Vrai pendant la route : c'est elle que l'on dessine, la ferme attend. */
  frame(dt) {
    this.tick(dt);
    if (!this.road) return false;
    const { input, ui } = this.game;
    this.road.drive(dt, input.poll(), this.panel?.pad ?? { x: 0, y: 0 });
    if (this.road.isArrived) this.arrive();
    if (this.road && !ui.vxCover) this.road.render();
    return !!this.road;
  }

  /** L'embarquement et l'arrivée dans la cour, après les animaux. */
  update(dt) {
    this.boarding?.update(dt);
    if (this.boarding?.isDone) this.leaveYard();
    if (!this.scripts) return;
    for (const s of this.scripts) s.update(dt);
    if (this.scripts.every((s) => s.isDone)) this.scripts = null;
  }

  viewCamera(dt) {
    if (!this.boarding) return false;
    this.boarding.viewCamera(dt);
    return true;
  }
}
