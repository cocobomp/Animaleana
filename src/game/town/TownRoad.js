// 🛣️ La route jusqu'à la ville (ou presque : une petite demi-minute). On voit la voiture de derrière, un peu de côté,
// avec le chien à la fenêtre. Elle tient sa voie toute seule et s'arrête toute seule : le pouce ne fait qu'accélérer,
// ralentir et pencher. Un seul petit événement par trajet.

import * as THREE from 'three';

import { ROAD_EVENT_AT, ROAD_MINUTES, ROAD_SECONDS } from '../../sim/town.js';
import { audio } from '../audio.js';
import { RoadView } from '../RoadView.js';
import { CowCrossing } from './roadCows.js';
import { DuckCrossing } from './roadDucks.js';
import { SlowTractor } from './roadTractor.js';
import { LevelCrossing } from './roadTrain.js';
import { horn } from './townSounds.js';

const EVENTS = { cows: CowCrossing, ducks: DuckCrossing, tractor: SlowTractor, train: LevelCrossing };
const CRUISE = 17; // (m/s)
const LENGTH = CRUISE * (ROAD_SECONDS - 6); // (m) : l'arrêt et le départ prennent le reste
const THUMB = { faster: 0.35, slower: 0.55, side: 0.42 }; // (parts de la vitesse, et mètres de côté)
const FRONT = 2.35; // (m) : du milieu de la voiture au pare-chocs
const BRAKE = 4.2; // (m/s²)
const CLEARING = 14; // (m) : ni haie ni clôture autour de l'événement
const LANE_X = -1.9;
// Dehors : derrière à gauche, au-dessus du toit ; [x, y, z] autour de la voiture.
const OUTSIDE = { tall: { pos: [1.6, 2.5, -7.6], look: [-0.1, 0.95, 2.5], fov: 62 }, wide: { pos: [2.6, 2.1, -5.4], look: [0.4, 0.95, 4], fov: 50 } };
// Au départ : tout près de la fenêtre, pour voir qui regarde dehors (le chien, sinon le chat dans sa caisse) ; puis la
// caméra recule.
const HELLO_S = 3.4;
const HELLO = {
  dog: { tall: { pos: [3.1, 1.75, -3.1], look: [0.7, 1.1, -0.4], fov: 46 }, wide: { pos: [3.3, 1.7, -2.9], look: [0.6, 1.1, -0.2], fov: 38 } },
  cat: { tall: { pos: [3.2, 1.7, -2.1], look: [0.5, 1.05, -0.8], fov: 44 }, wide: { pos: [3.4, 1.65, -2.1], look: [0.4, 1.1, -0.6], fov: 36 } },
};
const GLIDE = { goal: 2.6, eye: 3.2 }; // (par seconde) : la caméra part et arrive en douceur
const ARRIVE_AT = 0.985; // (part du chemin)
// Le volant suit le pouce : (rad par mètre d'écart à la voie voulue), au plus ça, les petites corrections de la route, et sa douceur.
const STEER = { turn: 1.1, most: 0.5, hum: 0.035, pace: 1.7, ease: 6 };
const BARK_NEAR = 26; // (m)

export class TownRoad extends RoadView {
  /** from, to : les lieux ; kind : ce qu'on rencontre ; car : TownCar, animaux installés. */
  constructor(game, car, { from, to, kind, km = 12 }) {
    super(game, car, {
      from, to, km, elapsed: 0, totalHours: ROAD_MINUTES / 60, status: 'moving', stops: [], stopIndex: 0, mode: 'road',
      phases: [{ kind: 'road', start: 0, end: ROAD_MINUTES / 60 }],
    }, { bothSides: true });
    this.cameraMode = 'outside';
    this.dist = 0;
    this.thumb = { x: 0, y: 0 };
    this.sway = { x: 0, lean: 0 };
    this.accel = 0.9;
    this.brake = 2.4;
    this.speed = CRUISE * 0.7;
    this.now = { eye: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 0 }; // la caméra, autour de la voiture
    this.goal = { eye: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 0 }; // (où elle va : lissé lui aussi)
    this.event = kind ? new EVENTS[kind]({ game, scene: this.scene }) : null;
    if (this.event) this.event.at = LENGTH * ROAD_EVENT_AT;
    this.barkIn = 0;
  }

  get isArrived() {
    return this.dist >= LENGTH * ARRIVE_AT;
  }

  /** La vitesse voulue : celle du pouce, jamais plus que ce qui permet de s'arrêter devant l'événement. */
  wantedSpeed() {
    const { y } = this.thumb;
    const want = CRUISE * (1 + y * (y > 0 ? THUMB.faster : THUMB.slower));
    return Math.min(want, this.safeSpeed());
  }

  safeSpeed() {
    const e = this.event;
    if (!e || !e.isBlocking() || e.wall.at < 0) return Infinity;
    const room = e.wall.at - e.stopGap - FRONT;
    if (room < 0.4) return e.wall.speed;
    return e.wall.speed + Math.sqrt(2 * BRAKE * room);
  }

  drive(dt, ctrl, pad) {
    const { move } = ctrl;
    const k = Math.min(1, dt * 5);
    this.thumb.x += (THREE.MathUtils.clamp(pad.x + move.x, -1, 1) - this.thumb.x) * k;
    this.thumb.y += (THREE.MathUtils.clamp(pad.y + move.y, -1, 1) - this.thumb.y) * k;
    const safe = this.safeSpeed();
    this.brake = safe < this.speed ? 7 : 1.6;
    this.dist += this.speed * dt;
    this.trip.elapsed = Math.min(1, this.dist / LENGTH) * this.trip.totalHours;
    const ahead = this.event ? this.event.at - this.dist : 0;
    this.keepClear = this.event ? [ahead - CLEARING, ahead + CLEARING] : null;
    this.update(dt, ctrl, 1, null);
    if (this.event) this.event.update(dt, this.event.at - this.dist, this.speed);
    this.bark(dt);
  }

  /** Il tient sa voie : le pouce le penche un peu, la caisse suit avec un temps de retard. */
  updateCarrier(dt, step) {
    const car = this.vehicle;
    const goal = -this.thumb.x * THUMB.side + (this.event?.dodge ?? 0);
    const before = this.sway.x;
    this.sway.x += (goal - this.sway.x) * Math.min(1, dt * 1.8);
    const drift = (this.sway.x - before) / Math.max(dt, 1e-3);
    this.sway.lean += (drift * 0.035 - this.sway.lean) * Math.min(1, dt * 5);
    this.steer(goal, dt);
    car.spinWheels(step);
    car.update(dt, this.speed);
    car.root.position.x = LANE_X + this.sway.x;
    car.root.rotation.y = Math.atan2(drift, Math.max(6, this.speed)) * 0.9;
    const hum = this.speed > 1 ? Math.sin(this.time * 1.7) * 0.004 + Math.sin(this.time * 4.3) * 0.0015 : 0;
    car.main.group.rotation.z = hum + this.sway.lean;
    car.main.group.rotation.x = THREE.MathUtils.clamp((this.lastSpeed ?? this.speed) - this.speed, -0.2, 0.2) * 0.12;
    this.lastSpeed = this.speed;
  }

  /** Le volant suit le pouce, en douceur, avec les petites corrections de la route. */
  steer(goal, dt) {
    const wheel = this.vehicle.main.steering.rotation;
    const turn = THREE.MathUtils.clamp((this.sway.x - goal) * STEER.turn, -STEER.most, STEER.most);
    const want = turn + (this.speed > 1 ? Math.sin(this.time * STEER.pace) * STEER.hum : 0);
    wheel.z += (want - wheel.z) * Math.min(1, dt * STEER.ease);
  }

  updateCamera(dt, ctrl) {
    if (this.cameraMode === 'cab') {
      super.updateCamera(dt, ctrl);
      return;
    }
    const cam = this.camera;
    cam.aspect = window.innerWidth / window.innerHeight;
    cam.near = 0.25;
    const { pos, look, fov } = this.shotNow(cam.aspect < 1 ? 'tall' : 'wide');
    const { now, goal } = this;
    this.glide(goal, { eye: this.v1.set(...pos), aim: this.v2.set(...look), fov }, dt * GLIDE.goal);
    this.glide(now, goal, dt * GLIDE.eye);
    this.hasEye = true;
    const { x } = this.vehicle.root.position;
    cam.position.set(x + now.eye.x, now.eye.y + Math.sin(this.time * 7) * 0.006 * Math.min(1, this.speed / 10), now.eye.z);
    this.lookAt.set(x + now.aim.x, now.aim.y, now.aim.z);
    this.focus.set(x, 0, 2);
    cam.fov = now.fov;
    this.finishCamera(dt);
  }

  /** Le cadrage du moment : ce qu'on rencontre, celui qui est à la fenêtre (au départ), ou la voiture de derrière. */
  shotNow(kind) {
    if (this.event?.isWatched(this.speed)) return this.event.view;
    const { atWindow } = this.vehicle;
    return (atWindow && this.time < HELLO_S ? HELLO[atWindow] : OUTSIDE)[kind];
  }

  /** at avance vers to (la première fois : tout de suite). */
  glide(at, to, amount) {
    const k = this.hasEye ? Math.min(1, amount) : 1;
    at.eye.lerp(to.eye, k);
    at.aim.lerp(to.aim, k);
    at.fov += (to.fov - at.fov) * k;
  }

  honk() {
    horn();
    this.event?.isStarted && this.event.onHorn();
    this.barkIn = Math.min(this.barkIn, 0.5);
  }

  /** Son chien aboie, tout content, quand il se passe quelque chose devant. */
  bark(dt) {
    this.barkIn -= dt;
    const e = this.event;
    const isNear = e?.isStarted && Math.abs(e.ahead) < BARK_NEAR;
    if (this.barkIn > 0 || !isNear) return;
    this.barkIn = 2.2 + Math.random() * 2;
    const dog = this.vehicle.headOut;
    if (!dog) return;
    audio.animal('dog', 'happy', dog.data.id);
    dog.happyFor = 2;
  }

  dispose() {
    this.event?.dispose();
    super.dispose();
  }
}
