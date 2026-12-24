// 🧺 De retour à la ferme avec un panier neuf : le bouton vert propose de le voir. Un toucher, et on est dans la maison des
// animaux : il trotte jusqu'à SON panier, le renifle, tourne, se couche et s'endort. Un seul bouton : « Dors bien ! ».

import * as THREE from 'three';

import { ta } from '../../i18n.js';
import { BED_SPECIES } from '../../sim/petBeds.js';
import { BED_RIM } from '../../sim/petBedRoom.js';
import { showBedtime } from '../../ui/townRide.js';
import { gfx } from '../gfx.js';
import { BedTrial } from './petMarketTry.js';

const ROOM = 'pethouse';
const NEAR = { car: 9, door: 4 }; // (m) : le bouton se propose près de la voiture, puis devant la maison des animaux
const HER = [0, 1.75]; // (repère du bâtiment) : elle regarde depuis l'entrée
const FRIENDS = [[-0.85, 1.6], [0.85, 1.6], [-1.6, 1.45], [1.6, 1.45]]; // (les autres s'assoient à côté d'elle)
const RUN_UP = 1.35; // (m) : il arrive en trottant devant son panier
const DEEPEST = 1.5; // (m) : jamais dans le mur de la porte
// La caméra s'approche doucement pendant qu'il s'installe : around, la marge autour du panier (m).
const CAMERA = { around: 0.24, asleep: 0.02, share: 0.88, min: 1.2, yaw: 0.3, pitch: 0.5, up: 0.14, rate: 5, dolly: 0.45 };
const DAWN = 0.35; // (lumière du jour) : en dessous, il reste dormir là

/** Son panier posé à la maison, comme l'essai du magasin voit le sien (petMarketTry.js). */
const homeBed = (bed, lying) => ({
  item: { id: bed.model },
  plan: { turn: bed.turn, show: [bed.lx, bed.lz] },
  root: { position: { x: bed.lx, z: bed.lz } },
  radius: Math.max(bed.w, bed.d) / 2 + BED_RIM,
  top: bed.top,
  lying,
  face: () => true,
});

export class FirstSleep {
  constructor(game) {
    this.game = game;
    this.pet = null; // à qui est le panier neuf
    this.trial = null; // la scène en cours
    this.sleeper = null; // { pet, wasFollowing } : il dort pendant qu'on est dans la pièce
  }

  get active() {
    return !!this.trial;
  }

  get building() {
    return this.game.world.interiors?.[ROOM] ?? null;
  }

  /** On rentre avec le panier de pet. Vrai si on peut le lui montrer. */
  offer(pet) {
    const { game } = this;
    if (!this.building || !game.entities.has(pet.id)) return false;
    this.pet = pet;
    this.from = game.player.position.clone();
    this.button = { kind: 'act', id: 'first-sleep', icon: '🧺', label: () => ta('pm_seeBed', pet), run: () => this.start() };
    return true;
  }

  /** Le bouton vert, tant qu'on ne l'a pas vu (Game.updateFocus). */
  focusNear({ x, z }) {
    const { pet, game, building } = this;
    if (!pet || this.active || !building || game.interiors.inside) return null;
    if (!game.entities.has(pet.id)) return null;
    const door = this.at(0, building.d / 2);
    const isNear = Math.hypot(x - this.from.x, z - this.from.z) < NEAR.car || Math.hypot(x - door.x, z - door.z) < NEAR.door;
    return isNear ? this.button : null;
  }

  at(lx, lz) {
    return this.game.interiors.toWorld(this.building, lx, lz);
  }

  start() {
    const { game } = this;
    game.townTrip.showScene('bed', () => this.open(), 'pm_shh');
  }

  /** Derrière le voile : tout le monde est dans la pièce. */
  open() {
    const { game, pet, building } = this;
    this.pet = null;
    const room = game.interiors.petRoom;
    room?.refresh();
    const bed = room?.bedFor(pet.id);
    const entity = game.entities.get(pet.id);
    if (!bed || !entity) {
      game.townTrip.end();
      return;
    }
    entity.leaveHouse();
    this.wasFollowing = !!pet.following;
    this.bed = bed;
    this.standHer();
    this.seatFriends(entity);
    this.bringPet(entity);
    const group = building.model.group;
    const home = { group, floor: game.world.heightAt(building.x, building.z) + building.model.floorY };
    const show = homeBed(bed, building.rot + room.spots.get(pet.id).turn);
    this.trial = new BedTrial({ game, entity, show, isLoved: true, home, onDone: () => this.asleep(pet) });
    this.around = gfx.calm ? CAMERA.asleep : CAMERA.around;
    this.panel = showBedtime(() => this.finish(pet, entity));
  }

  standHer() {
    const { player, rig } = this.game;
    const p = this.at(...HER);
    const to = this.at(this.bed.lx, this.bed.lz);
    player.spawn(p.x, p.z);
    player.heading = Math.atan2(to.x - p.x, to.z - p.z);
    player.scripted = true;
    player.auto = null;
    player.speed = 0;
    this.mode = rig.mode;
    rig.mode = 'third';
    rig.reset();
    rig.shotK = 1;
  }

  /** Ses autres animaux regardent, assis à côté d'elle. */
  seatFriends(entity) {
    const { game } = this;
    this.friends = [...game.entities.values()]
      .filter((e) => e !== entity && e.data.following && !e.inside && !e.ridden && BED_SPECIES.includes(e.data.species))
      .slice(0, FRIENDS.length);
    this.friends.forEach((e, i) => {
      const p = this.at(...FRIENDS[i]);
      e.root.position.set(p.x, game.world.heightAt(p.x, p.z), p.z);
      e.heading = game.player.heading;
      e.speed = 0;
      e.scripted = true;
      e.posing = 'sit';
    });
  }

  bringPet(entity) {
    const { lx, lz, d, turn } = this.bed;
    const far = d / 2 + BED_RIM + RUN_UP;
    const p = this.at(lx + Math.sin(turn) * far, Math.min(DEEPEST, lz + Math.cos(turn) * far));
    entity.root.position.set(p.x, 0, p.z);
    entity.heading = this.building.rot + turn + Math.PI;
  }

  asleep(pet) {
    this.panel?.asleep(ta('pm_sleepWell', pet));
  }

  /** « Dors bien ! » (ou « Passer ») : il dort, on peut se promener dans la pièce. */
  finish(pet, entity) {
    if (!this.trial) return;
    const { game } = this;
    this.trial.stop(true);
    this.trial = null;
    this.panel.remove();
    this.panel = null;
    for (const e of this.friends) Object.assign(e, { scripted: false, posing: null });
    Object.assign(pet, { following: false, housed: true });
    entity.inside = true;
    this.sleeper = { pet, wasFollowing: this.wasFollowing, profile: game.profile };
    game.player.scripted = false;
    game.rig.mode = this.mode;
    game.townTrip.end();
    game.save();
    game.ui.flushModals?.(); // (une fenêtre du jeu attendait)
  }

  /** On sort de la pièce : le jour, il se réveille et repart avec toi ; la nuit, il reste dormir. */
  wake() {
    const { pet, wasFollowing, profile } = this.sleeper;
    this.sleeper = null;
    if (this.game.profile !== profile || (this.game.dayLight ?? 1) < DAWN) return;
    pet.housed = false;
    pet.following = wasFollowing;
  }

  update(dt) {
    if (this.trial) {
      this.trial.update(dt);
      this.aim(dt);
    } else if (this.sleeper && this.game.interiors.inside !== ROOM) this.wake();
  }

  /** La caméra devant son panier : lui en entier, de face, un peu de côté. */
  aim(dt) {
    const { camera, rig } = this.game;
    const { bed, trial, building } = this;
    const half = Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect);
    const at = building.model.group.localToWorld(new THREE.Vector3(bed.lx, building.model.floorY + CAMERA.up, bed.lz));
    this.around += (CAMERA.asleep - this.around) * Math.min(1, dt * CAMERA.dolly);
    const dist = Math.max(CAMERA.min, (trial.show.radius + this.around) / (half * CAMERA.share));
    rig.focus = { shot: { at, heading: building.rot + bed.turn, dist, yaw: CAMERA.yaw, pitch: CAMERA.pitch } };
    rig.shotK = Math.min(1, (rig.shotK ?? 0) + dt * CAMERA.rate);
  }
}
