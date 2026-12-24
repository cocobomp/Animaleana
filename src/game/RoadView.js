// Le trajet vu de la cabine : la route qui défile dans le paysage du pays (road/roadGround.js, road/roadside.js), sous le
// ciel, la lumière et la neige de la ferme (road/roadSky.js), à l'heure du voyage. Le véhicule (avec les animaux dedans)
// roule sur cette route ; on regarde depuis le siège du conducteur (on peut tourner la tête), de dehors, ou dans le van.
// Aux pauses, le véhicule s'arrête sur une aire de repos (ou devant le relais le soir : road/restArea.js).
// En avion ou en bateau, la traversée entre les deux routes : road/crossing.js.
// Une petite scène à part : le sol ne bouge pas (sa matière glisse), les tronçons de paysage reviennent devant.

import * as THREE from 'three';
import { L } from '../i18n.js';
import { mulberry32 } from '../sim/rng.js';
import { PLACES } from '../sim/places.js';
import { hourOf } from '../sim/time.js';
import { currentStop, phaseAt, progress } from '../sim/trip.js';
import { isHigh } from './gfx.js';
import { mountainRing } from './models/farHills.js';
import { Crossing } from './road/crossing.js';
import { RearMirror } from './road/rearMirror.js';
import { restArea } from './road/restArea.js';
import { disposeDecor, Roadside } from './road/roadside.js';
import { roadGround } from './road/roadGround.js';
import { RoadSky } from './road/roadSky.js';
import { CAB_PORTRAIT } from './Vehicle.js';
import { GROUND, WINTER_SNOW } from './World.js';

const BASE_SPEED = 22; // m/s (80 km/h) à la vitesse ×1
// On roule à droite (France) : la caméra regarde vers +z, donc la droite de l'écran est du côté des x négatifs.
const LANE_X = -1.9;
const SIDE = -1; // côté de l'aire de repos (à droite de la route)
const portrait = () => window.innerWidth < window.innerHeight;
// Netteté des reliefs (m) : la cabine est tout contre l'œil ; dehors, un plan plus loin garde la route nette à l'horizon.
const NEAR = { cab: 0.05, outside: 0.25 };
const CAB_WIDE_FOV = 70; // (au volant, écran large : le rétroviseur dans l'image)
const FAR = 2600;
// Part d'arbres au bord de la route selon le paysage.
const TREES = { countryside: 1, beach: 0.7, mountain: 1.2, tundra: 0.3, prairie: 0.4, garden: 1.1, mediterranean: 0.65, outback: 0.35 };
// La halte se montre avant qu'on y arrive (m) ; elle demande cette place (m, devant et derrière elle).
const HALT = { seen: 280, clear: 42, brake: 1.2 };
const SHEET_ROUND = 28; // (px : les coins arrondis de la fiche laissent voir la scène)
const BEAM = 5; // (force des phares sur la route, la nuit)
const FALLEN = { autumn: 0.5 };
const FLOWERS = { spring: 0.6, summer: 0.45 };
const PATH = { outback: 0x8f5230, mountain: 0x6f6050, tundra: 0x6f6050 };
const WHITE_GROUND = [0xeef2f6, 0xeef1f4, 0xf0f3f6]; // (le pré des lieux enneigés tout l'hiver : World.build)
const SNOWY_MEADOW = 0x8b8c58; // (l'herbe couchée, sous la neige)

/** Ce qu'on traverse près d'un lieu : { place, tree, meadow, snowable, white }. */
export function landOf(place, season) {
  const meadow = GROUND[place.biome][season];
  const white = WHITE_GROUND.includes(meadow);
  return { place, tree: TREES[place.biome] ?? 0.8, meadow: white ? SNOWY_MEADOW : meadow, white, snowable: white || WINTER_SNOW.has(place.biome) };
}

export class RoadView {
  /**
   * vehicle : le véhicule du voyage (voiture, van) ; null pour le chemin à cheval (TrailView, qui installe le
   * cavalier à la place). opts.trail : chemin de terre, piquets de clôture en bois, aire de pause à l'abreuvoir.
   */
  constructor(game, vehicle, trip, opts = {}) {
    this.game = game;
    this.vehicle = vehicle;
    this.trip = trip;
    this.trail = !!opts.trail;
    this.opts = opts; // (lu par TrailView.attachCarrier, appelé ici même)
    this.cameraMode = this.trail ? 'behind' : 'cab';
    this.resetLook(); // un peu vers le bas : on voit le tableau de bord et la route
    this.orbit = 0.6;
    this.time = 0;
    this.speed = 0;
    const scene = new THREE.Scene();
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, NEAR.cab, FAR);
    this.sky = new RoadSky(game, scene);
    // Le paysage du départ, puis celui de l'arrivée à mi-chemin.
    const from = PLACES[trip.from] ?? PLACES.maison;
    this.season = game.season ?? 'summer';
    this.landA = landOf(from, this.season);
    this.landB = landOf(PLACES[trip.to] ?? from, this.season);
    this.land = this.landA;
    this.white = this.landA.white ? 1 : 0;
    this.holds = this.landA.snowable ? 1 : 0; // (part de la neige du départ qui tient encore ici)
    this.focus = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    this.v1 = new THREE.Vector3();
    this.v2 = new THREE.Vector3();
    this.build();
    this.attachCarrier();
  }

  /** Le véhicule (et ses passagers) passe dans cette scène pour la durée du trajet. */
  attachCarrier() {
    const vehicle = this.vehicle;
    const scene = this.scene;
    vehicle.removeColliders();
    vehicle.root.removeFromParent();
    vehicle.lead.visible = false;
    vehicle.setCutaway(false);
    vehicle.closeRamp();
    for (const p of vehicle.parts) {
      p.t = p.target;
      p.obj.rotation[p.axis] = p.closed + (p.open - p.closed) * p.t;
    }
    vehicle.root.position.set(LANE_X, 0, 0); // voie de droite
    vehicle.root.rotation.set(0, 0, 0);
    vehicle.heading = 0;
    vehicle.root.visible = true;
    scene.add(vehicle.root);
    vehicle.seatDriver();
    this.mirror = new RearMirror(this.game.renderer, vehicle.main.mirror);
  }

  build() {
    const { land, season } = this;
    const look = { dirt: PATH[land.place.biome] ?? 0x6f5339, leaves: FALLEN[season] ?? 0, flowers: land.white ? 0 : FLOWERS[season] ?? 0 };
    this.ground = roadGround({ isTrail: this.trail, high: isHigh(), look });
    this.meadow = new THREE.Color(land.meadow);
    this.tone = new THREE.Color();
    this.ground.tint(this.meadow);
    this.scene.add(this.ground.group);
    this.roadside = new Roadside(this.scene, {
      isTrail: this.trail, season, clearSide: SIDE, bothSides: this.opts.bothSides, seed: this.trip.km, landAt: () => this.land, signText: L(this.landB.place.name),
    });
    this.raiseHills();
    this.halt = null;
  }

  /** Les lointains du pays traversé : le bocage ou les montagnes de la ferme (models/farHills.js). */
  raiseHills() {
    if (this.hills) {
      this.hills.removeFromParent();
      disposeDecor(this.hills);
    }
    const { place, meadow, snowable, white } = this.land;
    const winter = this.season === 'winter';
    const look = { snowable, snow: white || (winter && snowable && !!place.mountains), season: this.season, winter: winter && !white, meadow, woods: place.trees, range: place.range, treeless: !!place.volcano };
    const rng = mulberry32(place.id.length * 977 + 13);
    this.hills = place.mountains ? mountainRing(330, true, place.volcano ? 0x4a4644 : 0x77716b, rng, look) : mountainRing(340, false, 0x6f8a6a, rng, look);
    this.scene.add(this.hills);
  }

  /** Le paysage passe de celui du départ à celui de l'arrivée vers le milieu du trajet (f : 0 à 1). */
  crossCountry(f, dt) {
    const land = f < 0.5 ? this.landA : this.landB;
    if (land !== this.land) {
      const isNew = land.place.biome !== this.land.place.biome;
      this.land = land;
      if (isNew) this.raiseHills();
    }
    // (l'herbe et la neige changent peu à peu, pas d'un coup)
    const k = Math.min(1, dt * 0.35);
    this.white += ((land.white ? 1 : 0) - this.white) * k;
    this.holds += ((land.snowable ? 1 : 0) - this.holds) * k;
    this.ground.tint(this.meadow.lerp(this.tone.set(land.meadow), k));
  }

  /** Une image : la route défile selon la vitesse du trajet (0 pendant une pause). */
  update(dt, ctrl, speedMul, flow) {
    this.time += dt;
    const { trip } = this;
    const stop = currentStop(trip);
    const isHalted = !!stop;
    const isAway = !stop && trip.status === 'moving' && phaseAt(trip).kind === 'hold';
    if (isAway !== !!this.crossing) this.cross(isAway);
    if (this.crossing) return this.updateCrossing(dt, ctrl, progress(trip));
    const want = this.wantedSpeed(speedMul);
    this.speed += (want - this.speed) * Math.min(1, dt * (want > this.speed ? this.accel ?? 0.6 : this.brake ?? HALT.brake));
    if (this.speed < 0.05 && want === 0) this.speed = 0;
    const step = this.speed * dt;
    this.ground.shift.value += step;
    this.crossCountry(progress(trip), dt);
    this.updateHalt(step, isHalted, stop, speedMul > 0 ? flow?.hoursPerSecond?.() : 0);
    const at = this.halt?.position.z;
    this.roadside.move(step, at === undefined ? this.keepClear ?? null : [at - HALT.clear, at + HALT.clear]);
    this.updateCarrier(dt, step, ctrl, flow);
    this.updateCamera(dt, ctrl);
    this.light(dt);
    this.seeInside(dt);
    return undefined;
  }

  /** Au volant : sans la tête du conducteur, et avec un vrai rétroviseur. */
  seeInside(dt) {
    if (!this.vehicle) return;
    const isInside = this.cameraMode === 'cab';
    this.vehicle.seatDriver(isInside);
    if (isInside) this.mirror.update(dt, this.scene);
  }

  /** Le ciel et la lumière à l'heure du trajet ; la nuit, les phares et les feux s'allument. */
  light(dt) {
    const hour = hourOf(this.game.profile.clock + this.trip.elapsed * 60);
    const day = this.sky.update(dt, { hour, focus: this.focus, white: this.white, holds: this.holds, camera: this.camera });
    if (!this.vehicle || this.crossing) return;
    const night = Math.max(0, 1 - day * 1.4);
    this.ground.beam.value.set(LANE_X, 2.3, night * BEAM);
    for (const part of [this.vehicle.main, this.vehicle.trailer]) {
      if (!part?.P) continue;
      part.P.lamp.emissiveIntensity = 0.35 + night * 2.6;
      part.P.tail.emissiveIntensity = 0.5 + night * 3;
    }
  }

  /** Embarqué (ou débarqué) : la route fait place à la mer de nuages ou à la mer, et inversement. */
  cross(isAway) {
    if (isAway) {
      this.leaveHalt();
      this.crossing = new Crossing(this.trip.mode, this.game.world.sky);
      this.scene.add(this.crossing.group);
    } else {
      this.crossing.group.removeFromParent();
      disposeDecor(this.crossing.group);
      this.crossing = null;
    }
    for (const o of [this.ground.group, this.hills, this.vehicle.root]) o.visible = !isAway;
    this.roadside.show(!isAway);
    this.resetLook();
  }

  updateCrossing(dt, ctrl, f) {
    const cam = this.camera;
    this.crossCountry(f, dt);
    this.hills.visible = false;
    this.crossing.update(dt, matchMedia('(prefers-reduced-motion: reduce)').matches);
    cam.aspect = window.innerWidth / window.innerHeight;
    const dx = ctrl?.look?.dx ?? 0;
    this.orbit += dt * 0.05 - dx * 0.006;
    this.yaw = THREE.MathUtils.clamp(this.yaw - dx * 0.006, -1.2, 1.2);
    this.pitch = THREE.MathUtils.clamp(this.pitch - (ctrl?.look?.dy ?? 0) * 0.004, -0.5, 0.45);
    cam.near = 0.5;
    this.focus.set(0, 0, 0);
    cam.fov = this.crossing.frameView({ view: this.cameraMode, orbit: this.orbit, yaw: this.yaw, pitch: this.pitch, isTall: cam.aspect < 1, pos: cam.position, look: this.lookAt });
    this.finishCamera(dt);
    this.light(dt);
  }

  /**
   * La halte : on la voit venir de loin (rate : heures de voyage par seconde, qui dit quand on y sera), le véhicule
   * freine pour s'y arrêter, puis elle repart derrière nous.
   */
  updateHalt(step, isHalted, stop, rate) {
    if (!this.halt) {
      const next = stop ?? this.trip.stops?.[this.trip.stopIndex];
      const seconds = rate > 0 && next && phaseAt(this.trip).kind !== 'hold' ? (next.at - this.trip.elapsed) / rate : Infinity;
      const braking = this.speed / HALT.brake;
      const ahead = isHalted ? braking : this.reachIn(seconds) + this.wantedSpeed(1) / HALT.brake;
      if (ahead > HALT.seen) return;
      this.halt = restArea({ isTrail: this.trail, side: SIDE, land: this.land, season: this.season });
      this.halt.position.z = ahead;
      this.halt.visible = true;
      this.halt.userData.stable.visible = next.kind === 'night';
      this.haltFor = next;
      this.scene.add(this.halt);
      return;
    }
    const { position } = this.halt;
    position.z -= step;
    if (isHalted) {
      if (stop !== this.haltFor) position.z = 0;
      this.brake = this.speed > 0 ? THREE.MathUtils.clamp(this.speed / Math.max(1, position.z), 0.5, 4) : HALT.brake;
      return;
    }
    this.brake = HALT.brake;
    if (position.z < -HALT.clear - 90) this.leaveHalt();
  }

  /** Mètres parcourus en seconds secondes, le temps de prendre de la vitesse compris. */
  reachIn(seconds) {
    if (seconds === Infinity) return Infinity;
    const cruise = this.wantedSpeed(1);
    const rate = this.accel ?? 0.6;
    return cruise * seconds + ((this.speed - cruise) * (1 - Math.exp(-rate * seconds))) / rate;
  }

  leaveHalt() {
    this.halt?.userData.dispose();
    this.halt = null;
  }

  /** Vitesse voulue (m/s) : la route défile selon la vitesse du trajet (0 pendant une pause). */
  wantedSpeed(speedMul) {
    return speedMul > 0 ? BASE_SPEED * (1 + (speedMul - 1) * 0.35) : 0;
  }

  /** Le véhicule : roues, petit roulis, volant ; les animaux à bord bougent. */
  updateCarrier(dt, step) {
    const v = this.vehicle;
    v.main.steering.rotation.z = Math.sin(this.time * 0.5) * 0.05 * Math.min(1, this.speed / 10);
    v.spinWheels(step);
    v.update(dt);
    const sway = this.speed > 1 ? Math.sin(this.time * 1.7) * 0.004 + Math.sin(this.time * 4.3) * 0.0015 : 0;
    v.main.group.rotation.z = sway;
    if (v.trailer) v.trailer.group.rotation.z = -sway * 1.5;
  }

  /** Caméra : au volant (on tourne la tête en faisant glisser), dehors (elle tourne autour), dans le van. */
  updateCamera(dt, ctrl) {
    const v = this.vehicle;
    const cam = this.camera;
    if (cam.aspect !== window.innerWidth / window.innerHeight) {
      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
    }
    const dx = ctrl?.look?.dx ?? 0;
    const dy = ctrl?.look?.dy ?? 0;
    v.root.updateWorldMatrix(true, true);
    cam.near = this.cameraMode === 'cab' ? NEAR.cab : NEAR.outside;
    this.focus.set(v.root.position.x, 0, v.trailer ? -2 : 2);
    if (this.cameraMode === 'cab') {
      this.yaw = THREE.MathUtils.clamp(this.yaw - dx * 0.006, -1.9, 1.9);
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -0.6, 0.45);
      const m = v.main.group.matrixWorld;
      cam.position.copy(v.cabEye(this.v2, cam.aspect < 1)).applyMatrix4(m);
      cam.position.y += Math.sin(this.time * 9) * 0.004 * Math.min(1, this.speed / 10);
      const dir = this.v1.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch) - 0.04, Math.cos(this.yaw) * Math.cos(this.pitch));
      this.lookAt.copy(cam.position).add(dir);
      cam.fov = cam.aspect < 1 ? CAB_PORTRAIT.fov : CAB_WIDE_FOV;
    } else if (this.cameraMode === 'trailer' && v.trailer) {
      // Le van en coupe (le flanc gauche est caché) : on voit les animaux voyager, le paysage défile derrière.
      const pose = v.view('stall');
      if (cam.aspect < 1) pose.pos.sub(pose.look).multiplyScalar(1.5).add(pose.look);
      cam.position.copy(pose.pos);
      this.lookAt.copy(pose.look);
      cam.fov = 55;
    } else {
      // Dehors : la caméra tourne doucement autour du véhicule (on peut la faire tourner avec le doigt).
      // En portrait, l'image est étroite : on recule pour voir tout l'attelage.
      this.orbit += dt * 0.08 - dx * 0.006;
      const center = this.v2.set(v.root.position.x, 1.4, v.trailer ? -2.6 : 0);
      const far = cam.aspect < 1 ? 1.55 : 1;
      const r = (v.trailer ? 13 : 9) * far;
      cam.position.set(center.x + Math.sin(this.orbit) * r, 3.4 + (far - 1) * 3, center.z + Math.cos(this.orbit) * r);
      this.lookAt.copy(center);
      cam.fov = 55;
    }
    this.finishCamera(dt);
  }

  /**
   * La fiche du trajet cache une partie de l'écran : à droite sur un écran large ou un téléphone couché,
   * en bas sur un téléphone debout. On décale l'image pour que la route et le véhicule restent visibles à côté.
   */
  finishCamera(dt) {
    const cam = this.camera;
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.sheetAcc = (this.sheetAcc ?? 1) + dt;
    if (this.sheetAcc > 0.5) {
      this.sheetAcc = 0;
      const r = this.game.ui.tripEl?.firstChild?.getBoundingClientRect();
      this.sheetSide = !!r && r.left > W * 0.35;
      this.sheetW = r ? W - r.left : 0;
      this.sheetH = r ? r.height : 0;
    }
    const ox = this.sheetSide ? Math.round(Math.min(W * 0.25, this.sheetW / 2)) : 0;
    const oy = this.sheetSide ? 0 : Math.round(H * Math.min(0.24, (this.sheetH ?? 0) / H / 2));
    const key = `${ox}|${oy}|${W}x${H}|${cam.fov}|${cam.near}`;
    if (key !== this.offsetKey) {
      this.offsetKey = key;
      if (ox || oy) cam.setViewOffset(W, H, ox, oy, W, H);
      else cam.clearViewOffset();
    }
    cam.updateProjectionMatrix();
    cam.lookAt(this.lookAt);
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.vehicle?.setCutaway(mode === 'trailer');
    this.resetLook();
  }

  /** Regard de départ au volant : un peu vers le bas (en portrait : presque droit devant, vers le rétroviseur). */
  resetLook() {
    const look = this.vehicle.cabLook(portrait(), -0.15);
    this.yaw = look.yaw;
    this.pitch = look.pitch;
  }

  /** La même finition d'image que la ferme. Sur un téléphone debout, rien n'est peint sous la fiche du trajet. */
  render() {
    const { game } = this;
    const hidden = this.sheetSide || game.finish ? 0 : Math.floor((this.sheetH ?? 0) - SHEET_ROUND);
    if (hidden <= 0) {
      game.drawScene(this.scene, this.camera);
      return;
    }
    const { renderer } = game;
    const { innerWidth: w, innerHeight: h } = window;
    renderer.setScissorTest(true);
    renderer.setScissor(0, hidden, w, h - hidden);
    try {
      game.drawScene(this.scene, this.camera);
    } finally {
      renderer.setScissorTest(false);
      renderer.setScissor(0, 0, w, h);
    }
  }

  dispose() {
    this.detachCarrier();
    this.leaveHalt();
    if (this.crossing) disposeDecor(this.crossing.group);
    this.roadside.dispose();
    disposeDecor(this.ground.group);
    disposeDecor(this.hills);
    this.sky.giveBack();
  }

  /** Le véhicule quitte la scène du trajet. */
  detachCarrier() {
    this.mirror?.dispose();
    this.vehicle?.root.removeFromParent();
  }
}
