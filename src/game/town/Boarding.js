// 🚗 L'embarquement (8 à 12 s, un toucher le passe) : le hayon s'ouvre, chaque chat saute et entre dans sa caisse, chaque
// chien prend son élan et bondit dans le coffre, on referme, on s'installe au volant.

import * as THREE from 'three';

import { clearest } from './clearView.js';
import { FLOOR } from './TownCar.js';
import { PetScript } from './petScript.js';
import { doorThunk, latch } from './townSounds.js';

// Autour de la voiture (m) : x à sa gauche, z vers l'avant.
const ROWS = [{ x: 0.38, z: -0.95 }, { x: -0.38, z: -0.95 }, { x: 0.38, z: -1.55 }, { x: -0.38, z: -1.55 }];
const LIP_Z = -1.95; // le bord du coffre
const HER = { x: 1.36, z: -2.8 };
const WHEEL_DOOR = [{ x: 1.75, z: -1.6 }, { x: 1.62, z: 0.35 }];
const CAT_WAIT = { x: -0.95, z: -3.7, gap: 0.55 };
const DOG_WAIT = { x: 0.55, z: -6.3, gap: 0.85 };
const TIMES = { open: 0.35, cat: 1.0, catGap: 1.25, dog: 1.35, dogGap: 1.05 }; // (s)
const RUN = { dog: 4.6, cat: 2.2, inside: 1.5, her: 1.5 }; // (m/s)
const LEAP = { dog: { from: -3.35, seconds: 0.46, high: 0.42 }, cat: { from: -2.75, seconds: 0.42, high: 0.34 } };
const LANDING = { dip: 0.045, back: 0.16 }; // la voiture s'enfonce un peu quand un chien atterrit
const VIEW = { tall: { pos: [3.2, 1.95, -8.5], look: [0.12, 0.8, -2.2], fov: 46 }, wide: { pos: [3.6, 1.9, -7.2], look: [0, 0.85, -2.0], fov: 44 } };
// Un mur dans le champ ? L'autre côté, puis plus droit derrière, puis de plus près (parts de x et de z de VIEW).
const ASIDE = [[1, 1], [-1, 1], [0.45, 1.06], [-0.45, 1.06], [1, 0.76], [-1, 0.76], [0.2, 0.8]];
const EDGES = [-1.5, 0, 1.5]; // (m) : ce que l'image montre de part et d'autre du hayon
const TOWARDS_HER = 0.38; // (m) : vue de l'autre côté, elle est plus loin du milieu

export class Boarding {
  /** car : TownCar garée ; pets : les entités qui viennent. */
  constructor(game, car, pets) {
    this.game = game;
    this.car = car;
    this.pets = pets;
    this.time = 0;
    this.dip = 0;
    this.isShut = false;
    this.ground = (x, z) => game.world.heightAt(x, z);
    car.root.updateMatrixWorld(true);
    const cats = pets.filter((e) => e.data.species === 'cat');
    const dogs = pets.filter((e) => e.data.species === 'dog');
    this.scripts = [...cats.map((e, i) => this.catScript(e, i, ROWS[i])), ...dogs.map((e, i) => this.dogScript(e, i, ROWS[cats.length + i], cats.length))];
    this.setHer();
    this.shot = null; // le cadrage en cours (il change si l'on tourne le téléphone)
  }

  get isDone() {
    return this.isShut && this.her.isDone;
  }

  /** Un point autour de la voiture → le monde ; y : au-dessus de son sol. */
  at(x, z, y = null) {
    const p = this.car.root.localToWorld(new THREE.Vector3(x, y ?? 0, z));
    if (y === null) p.y = this.ground(p.x, p.z);
    return p;
  }

  setHer() {
    const { player } = this.game;
    player.scripted = true;
    player.auto = null;
    const p = this.at(HER.x, HER.z);
    player.position.copy(p);
    const tail = this.at(0, LIP_Z);
    player.heading = Math.atan2(tail.x - p.x, tail.z - p.z);
    player.speed = 0;
    this.her = new PetScript(player, this.ground);
  }

  /** Prêt à partir : posé là, tourné vers la voiture. */
  stand(e, x, z) {
    e.scripted = true;
    e.posing = null;
    e.perch = null;
    e.sleeping = false;
    e.position.copy(this.at(x, z));
    e.heading = this.car.heading;
    e.speed = 0;
    return new PetScript(e, this.ground);
  }

  catScript(e, i, seat) {
    const { car } = this;
    const crate = car.addCatCrate(e);
    crate.group.position.set(seat.x, FLOOR, seat.z + 0.1);
    crate.group.rotation.y = Math.PI; // (la porte vers le hayon)
    car.open(crate.part, true, true);
    const floor = this.at(0, 0, FLOOR).y;
    const hop = LEAP.cat;
    return this.stand(e, CAT_WAIT.x - i * CAT_WAIT.gap, CAT_WAIT.z - (i % 2) * 0.3)
      .wait(TIMES.cat + i * TIMES.catGap)
      .walk(this.at(seat.x, hop.from), RUN.cat)
      .wait(0.16)
      .jump(this.at(seat.x, LIP_Z + 0.12, FLOOR), hop)
      .walk(this.at(seat.x, seat.z - 0.12), RUN.inside * 0.7, { floor })
      .run(() => {
        car.lieInCrate(e, crate);
        e.heading = Math.PI;
        car.open(crate.part, false);
        latch();
        e.emit('💕', 1);
      });
  }

  dogScript(e, i, seat, cats) {
    const { car } = this;
    const hop = LEAP.dog;
    const spot = this.at(DOG_WAIT.x - i * DOG_WAIT.gap, DOG_WAIT.z - (i % 2) * 0.35);
    const floor = this.at(0, 0, FLOOR).y;
    const start = TIMES.dog + (cats ? cats * TIMES.catGap : 0) + i * TIMES.dogGap;
    e.happyFor = 20;
    return this.stand(e, DOG_WAIT.x - i * DOG_WAIT.gap, DOG_WAIT.z - (i % 2) * 0.35)
      .wait(start * 0.45)
      .run(() => e.speak('happy', 3))
      .jump(spot, { seconds: 0.34, high: 0.16 }) // (il trépigne)
      .wait(start * 0.55 - 0.34)
      .walk(this.at(seat.x, hop.from), Math.max(2.4, RUN.dog * Math.min(1, 0.55 + e.scale * 0.5)))
      .jump(this.at(seat.x, LIP_Z + 0.25, FLOOR), hop)
      .run(() => this.land(e))
      .walk(this.at(seat.x, seat.z), RUN.inside, { floor })
      .turn(car.heading + Math.PI - Math.sign(seat.x) * 0.35)
      .run(() => {
        const heading = e.heading - car.heading;
        car.hold(e, car.main.group, { x: seat.x, y: FLOOR, z: seat.z, heading });
        e.posing = 'sit';
        e.emit('💕', 2);
      });
  }

  /** Il atterrit : la voiture s'enfonce et remonte. */
  land(e) {
    this.dip = LANDING.dip * Math.min(1.3, e.scale + 0.3);
    doorThunk(0.12);
  }

  update(dt) {
    this.time += dt;
    const { car } = this;
    if (this.time > TIMES.open && !this.isOpen) {
      this.isOpen = true;
      car.setOpen('tailgate', true);
      latch();
    }
    for (const s of this.scripts) s.update(dt);
    this.dip += (0 - this.dip) * Math.min(1, dt / LANDING.back);
    car.main.group.position.y = -this.dip;
    if (this.time > TIMES.open + 0.9 && !this.isShut && this.scripts.every((s) => s.isDone)) this.shut();
    this.her.update(dt);
    car.update(dt);
  }

  /** On referme, et elle va s'asseoir au volant. */
  shut() {
    this.isShut = true;
    this.car.setOpen('tailgate', false);
    this.her.wait(0.55).run(() => doorThunk());
    for (const p of WHEEL_DOOR) this.her.walk(this.at(p.x, p.z), RUN.her);
    this.her.turn(this.car.heading - Math.PI / 2).run(() => doorThunk(0.22)).wait(0.12);
  }

  /** D'où l'on regarde : derrière la voiture, un peu de côté, du côté où aucun mur ne cache la scène. */
  pickView({ pos: [x, y, z], look }) {
    const targets = EDGES.map((side) => this.at(look[0] + side, look[2], look[1]));
    const [kx, kz] = clearest(this.game.world, ASIDE, ([ax, az]) => ({ eye: this.at(x * ax, z * az, y), targets }));
    return { eye: this.at(x * kx, z * kz, y), aim: this.at(look[0] + (kx < 0 ? TOWARDS_HER : 0), look[2], look[1]) };
  }

  viewCamera() {
    const cam = this.game.camera;
    const shot = window.innerWidth < window.innerHeight ? VIEW.tall : VIEW.wide;
    if (this.shot !== shot) this.view = this.pickView(shot);
    this.shot = shot;
    cam.position.copy(this.view.eye);
    cam.fov = shot.fov;
    cam.updateProjectionMatrix();
    cam.lookAt(this.view.aim);
  }
}
