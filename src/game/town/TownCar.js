// 🚗 Sa voiture en route pour la ville, avec ses chiens et ses chats dedans, vivants : le premier chien a la tête à la
// fenêtre, oreilles au vent ; les chats regardent dehors depuis leur caisse. Le reste vient du véhicule des voyages.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { TripVehicle } from '../Vehicle.js';
import { crate, disposeVehicle } from '../models/vehicles.js';
import { CAR_ACCENT, CAR_COLOR } from './bakedCar.js';
import { cutWindow } from './openWindow.js';
import { showShadow } from './petShadow.js';
import { swissPlate } from './swissPlate.js';

/** Le plancher, banquette rabattue (m). */
export const FLOOR = 0.64;
// Quatre places : à la fenêtre de gauche, de droite, puis derrière.
const SEATS = [{ x: 0.42, z: -0.92 }, { x: -0.42, z: -0.92 }, { x: 0.4, z: -1.62 }, { x: -0.4, z: -1.62 }];
// (à l'échelle 1 — chest : le poitrail et les pattes restent derrière la portière ; chin : une grosse tête passe au-dessus)
const WINDOW = { side: 1, z0: -1.3, z1: -0.5, x: 0.84, chest: 0.13, z: -0.86, neckY: 1.08, chin: 0.115 };
const HEAD_OUT = 0.85; // (rad) : le chien tourné vers la fenêtre
const HEADROOM = 1.3; // (m) : plus haut, assis, il toucherait le toit : il se couche
const HEAD_UP = 0.2; // (m, à l'échelle 1) : du cou au haut du crâne
const SIT_UP = 0.2; // … et ce que son cou gagne quand il s'assoit
const SETTLE = { steps: 50, dt: 1 / 30 }; // le temps de s'asseoir, avant qu'on le voie
const RIDE_S = 99; // (plus long que la route)
const CRATE = { len: 0.56, y: 0.99, turn: 2.15, // (tournée vers la vitre et un peu vers l'arrière : de dehors, on voit le chat)
  colors: [0xd98a5a, 0x7fa7a0, 0xcf9db0, 0xb9a15c] };
const CUSHION = { w: 0.5, h: 0.17, d: 0.54, round: 0.07, twist: 0.09, colors: [0xe6d6b8, 0x8fb3aa] };
const CLEAR_GLASS = 0.26; // (opacité) : on voit ses animaux à travers
const CAB_TALL_PITCH = -0.28; // (rad)
const WIND = { speed: 9, full: 14 }; // (oreilles : rythme, et vitesse de la voiture où elles volent)

const _p = new THREE.Vector3();

export class TownCar extends TripVehicle {
  constructor(game, spot) {
    super(game, 'car', [], { color: CAR_COLOR, accent: CAR_ACCENT, isPlain: true });
    this.removeColliders();
    this.main.P.glass.opacity = CLEAR_GLASS;
    this.main.P.plate.map = swissPlate();
    this.root.position.set(spot.x, game.world.heightAt(spot.x, spot.z), spot.z);
    this.root.rotation.y = spot.heading;
    this.heading = spot.heading;
    this.crates = new Map(); // id du chat -> caisse
    this.cushions = [];
    this.time = 0;
  }

  /** Une caisse de transport pour ce chat, porte ouverte. */
  addCatCrate(e) {
    const i = this.crates.size;
    const c = crate(CRATE.len, CRATE.colors[i % CRATE.colors.length]);
    c.part = this.part(c.door, 'y', 0, 1.9);
    this.main.group.add(c.group);
    this.crates.set(e.data.id, c);
    return c;
  }

  /** L'animal entre dans la voiture : elle le porte. (x, y, z) et cap dans le repère de parent. */
  hold(e, parent, { x, y, z, heading }) {
    parent.add(e.root);
    e.scripted = true;
    e.speed = 0;
    e.root.position.set(x, y, z);
    e.heading = heading;
    e.root.rotation.set(0, heading, 0);
    this.passengers.set(e.data.id, { entity: e });
    e.isAboard = true;
    showShadow(e, false);
  }

  /** Chacun à sa place pour la route : les chiens d'abord (le premier à la fenêtre), puis les caisses des chats. */
  seatAll(pets) {
    const dogs = pets.filter((e) => e.data.species === 'dog');
    const cats = pets.filter((e) => e.data.species === 'cat');
    dogs.forEach((e, i) => this.seatDog(e, SEATS[i], i));
    cats.forEach((e, i) => this.seatCat(e, SEATS[dogs.length + i]));
    if (dogs.length) this.openWindow();
  }

  seatDog(e, seat, i) {
    const side = Math.sign(seat.x);
    this.hold(e, this.main.group, { ...seat, y: FLOOR, heading: i < 2 ? HEAD_OUT * side : 0.25 * side });
    e.posing = 'sit';
    // (un chien : la langue au vent ; un chat : tout content)
    if (e.data.species === 'dog') e.panting = RIDE_S;
    else e.happyFor = RIDE_S;
    this.settle(e);
    if (i > 0 && !this.canSit(e)) {
      e.posing = 'down';
      this.settle(e);
    }
    if (i === 0) this.putAtWindow(e);
  }

  /** A-t-il la place d'être assis sous le toit ? (posé dans la voiture, debout ou déjà assis) */
  canSit(e) {
    const rise = e.posing === 'sit' ? 0 : SIT_UP;
    return this.neckOf(e).y + e.scale * (HEAD_UP + rise) <= HEADROOM;
  }

  /** Quelques instants d'avance : il est déjà assis quand on le voit. */
  settle(e) {
    this.ctx ??= { playerPos: this.game.player.position, night: false, entities: [], game: this.game };
    for (let i = 0; i < SETTLE.steps; i++) e.update(SETTLE.dt, this.ctx);
  }

  /** Son cou (l'attache de la laisse), dans le repère de la voiture. */
  neckOf(e) {
    this.main.group.updateWorldMatrix(true, true);
    const node = e.model.leashPoint ?? e.model.head ?? e.root;
    return this.main.group.worldToLocal(node.getWorldPosition(_p));
  }

  /** Le premier chien : le cou juste dans la fenêtre, la tête dehors ; un petit a un coussin, un grand s'enfonce (la portière le cache). */
  putAtWindow(e) {
    const neck = this.neckOf(e);
    const p = e.root.position;
    p.x += WINDOW.x - WINDOW.chest * e.scale - neck.x;
    p.z += WINDOW.z - neck.z;
    p.y += WINDOW.neckY + WINDOW.chin * e.scale - neck.y;
    this.headOut = e;
    if (p.y > FLOOR + 0.03) this.addCushion(p.x - 0.12, p.z, p.y - FLOOR);
  }

  /** Qui regarde dehors de ce côté-là : 'dog', 'cat', ou null si personne n'est venu. */
  get atWindow() {
    if (this.headOut) return 'dog';
    return this.crates.size ? 'cat' : null;
  }

  /** Des coussins empilés, jusqu'à la hauteur h. */
  addCushion(x, z, h) {
    const pile = new THREE.Group();
    const count = Math.max(1, Math.round(h / CUSHION.h));
    const each = h / count;
    for (let i = 0; i < count; i++) {
      const geo = new RoundedBoxGeometry(CUSHION.w, each, CUSHION.d, 3, Math.min(CUSHION.round, each / 2.1));
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: CUSHION.colors[i % CUSHION.colors.length], roughness: 0.95 }));
      m.position.y = each * (i + 0.5);
      m.rotation.y = (i % 2 ? 1 : -1) * CUSHION.twist;
      pile.add(m);
    }
    pile.position.set(Math.min(x, 0.56), FLOOR, z);
    this.main.group.add(pile);
    this.cushions.push(pile);
  }

  /** La caisse du chat, sur un coussin haut, la porte vers la fenêtre : il regarde le paysage. */
  seatCat(e, seat) {
    const c = this.crates.get(e.data.id) ?? this.addCatCrate(e);
    const side = Math.sign(seat.x);
    this.open(c.part, false, true);
    c.group.position.set(seat.x, CRATE.y, seat.z);
    c.group.rotation.y = side * CRATE.turn;
    this.addCushion(seat.x, seat.z, CRATE.y - FLOOR);
    this.cushions.at(-1).position.x = seat.x;
    this.lieInCrate(e, c);
    this.settle(e);
  }

  /** Couché dans sa caisse, la tête vers la porte. */
  lieInCrate(e, c) {
    this.hold(e, c.group, { x: 0, y: 0.045, z: -0.07, heading: 0 });
    e.catPoseOverride = 'loaf';
  }

  openWindow() {
    const glass = this.main.group.children.find((m) => m.isMesh && m.material === this.main.P.glass);
    if (!glass) return;
    const cut = cutWindow(glass.geometry, WINDOW);
    glass.geometry.dispose();
    glass.geometry = cut;
  }

  /** Les oreilles du chien à la fenêtre volent, d'autant plus que la voiture va vite. */
  windEars(speed) {
    const md = this.headOut?.model;
    if (!md?.realDog || !md.anim?.turn) return;
    const k = Math.min(1, speed / WIND.full);
    const hang = md.anim.pendant ? 0.9 : -0.45; // (tombantes : elles se soulèvent ; droites : elles se couchent)
    md.ears?.forEach((ear, i) => md.anim.turn(ear, _axisX, k * (hang + Math.sin(this.time * WIND.speed + i * 1.7) * 0.22)));
  }

  /** Pas de fiche en bas de l'écran sur cette route : un téléphone debout voit la route en haut, ses mains au volant en bas. */
  cabLook(portrait, pitchWide) {
    return portrait ? { yaw: 0, pitch: CAB_TALL_PITCH } : super.cabLook(portrait, pitchWide);
  }

  update(dt, speed = 0) {
    this.time += dt;
    super.update(dt);
    if (this.headOut) this.windEars(speed);
  }

  /** Les animaux redeviennent ceux de la cour (la voiture ne les emporte pas en partant). */
  release() {
    for (const { entity: e } of this.passengers.values()) {
      e.root.removeFromParent();
      e.posing = null;
      e.catPoseOverride = null;
      e.panting = 0;
      e.happyFor = 0;
      e.isAboard = false;
      showShadow(e, true);
      this.game.scene.add(e.root);
    }
    this.passengers.clear();
    this.headOut = null;
  }

  dispose() {
    this.release();
    for (const c of this.crates.values()) disposeVehicle(c.group);
    super.dispose();
  }
}

const _axisX = new THREE.Vector3(1, 0, 0);
