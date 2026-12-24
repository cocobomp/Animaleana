// 🚗 L'embarquement (8 à 12 s, un toucher le passe) : le hayon s'ouvre, chaque chat saute et entre dans sa caisse, chaque
// chien prend son élan et bondit dans le coffre, on referme, on s'installe au volant. Toute seule, elle y va tout droit.

import * as THREE from 'three';

import { clearest } from './clearView.js';
import { FLOOR } from './TownCar.js';
import { PetScript } from './petScript.js';
import { doorThunk, latch } from './townSounds.js';

// Autour de la voiture (m) : x à sa gauche, z vers l'avant.
const ROWS = [{ x: 0.38, z: -0.95 }, { x: -0.38, z: -0.95 }, { x: 0.38, z: -1.55 }, { x: -0.38, z: -1.55 }];
const LIP_Z = -1.95; // le bord du coffre
const HER = { x: 1.12, z: -2.75 };
const WHEEL_DOOR = [{ x: 1.75, z: -1.6 }, { x: 1.62, z: 0.35 }];
// Où chacun attend : z derrière la voiture, side à gauche du milieu de l'image (elle est de ce côté, eux de l'autre).
const WAIT = {
  cat: [{ z: -4.05, side: -0.35 }, { z: -4.2, side: -0.95 }, { z: -4.3, side: 0.15 }, { z: -4.7, side: -0.5 }],
  dog: [{ z: -5.1, side: -0.35 }, { z: -5.3, side: 0.25 }, { z: -5.35, side: -0.95 }, { z: -6, side: -0.45 }],
};
const WAIT_WIDE = 1; // (m) : pas plus loin du milieu de la voiture
const TIMES = { open: 0.35, cat: 1.0, catGap: 1.25, dog: 1.35, dogGap: 1.05 }; // (s)
const RUN = { dog: 4.6, cat: 2.2, inside: 1.5, her: 1.5 }; // (m/s)
const LEAP = { dog: { from: -3.35, seconds: 0.46, high: 0.42 }, cat: { from: -2.75, seconds: 0.42, high: 0.34 } };
const LANDING = { dip: 0.045, back: 0.16 }; // la voiture s'enfonce un peu quand un chien atterrit
// (en hauteur, l'image est étroite : presque dans l'axe, la voiture au fond, eux devant, elle à gauche)
const VIEW = { tall: { pos: [1.55, 2.3, -9.4], look: [0.3, 1, -3], fov: 48 }, wide: { pos: [3.4, 1.95, -7.9], look: [0.1, 0.8, -2.8], fov: 42 } };
// Un mur dans le champ ? L'autre côté, puis plus droit derrière, puis de plus près (parts de x et de z de VIEW).
const ASIDE = [[1, 1], [-1, 1], [0.45, 1.06], [-0.45, 1.06], [1, 0.76], [-1, 0.76], [0.2, 0.8]];
const EDGES = [-1.5, 0, 1.5]; // (m) : ce que l'image montre de part et d'autre du hayon

/** Dans le coffre : son ombre ne reste pas par terre, derrière la voiture (castBlobs.js). */
const leaveGround = (e) => { e.isAboard = true; };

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
    this.frame(); // (le cadrage d'abord : ils attendent dans l'image)
    const cats = pets.filter((e) => e.data.species === 'cat');
    const dogs = pets.filter((e) => e.data.species === 'dog');
    this.scripts = [...cats.map((e, i) => this.catScript(e, i, ROWS[i])), ...dogs.map((e, i) => this.dogScript(e, i, ROWS[cats.length + i], cats.length))];
    this.setHer();
  }

  get isDone() {
    return this.isShut && this.her.isDone;
  }

  /** Tout le monde est monté (personne à faire monter : tout de suite). */
  get isLoaded() {
    return !this.scripts.length || (this.time > TIMES.open + 0.9 && this.scripts.every((s) => s.isDone));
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

  /** La place où attend le i-ème chat ou chien, dans l'image. */
  waitSpot(species, i) {
    const { z, side } = WAIT[species][i];
    const { eye, look } = this.view.line;
    const middle = eye[0] + ((look[0] - eye[0]) * (z - eye[1])) / (look[1] - eye[1]);
    return { x: THREE.MathUtils.clamp(middle + side, -WAIT_WIDE, WAIT_WIDE), z };
  }

  /** Prêt à partir : posé là, tourné vers la voiture. */
  stand(e, { x, z }) {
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
    return this.stand(e, this.waitSpot('cat', i))
      .wait(TIMES.cat + i * TIMES.catGap)
      .walk(this.at(seat.x, hop.from), RUN.cat)
      .wait(0.16)
      .jump(this.at(seat.x, LIP_Z + 0.12, FLOOR), hop)
      .run(leaveGround)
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
    const wait = this.waitSpot('dog', i);
    const floor = this.at(0, 0, FLOOR).y;
    const start = TIMES.dog + (cats ? cats * TIMES.catGap : 0) + i * TIMES.dogGap;
    e.happyFor = 20;
    return this.stand(e, wait)
      .wait(start * 0.45)
      .run(() => e.speak('happy', 3))
      .jump(this.at(wait.x, wait.z), { seconds: 0.34, high: 0.16 }) // (il trépigne)
      .wait(start * 0.55 - 0.34)
      .walk(this.at(seat.x, hop.from), Math.max(2.4, RUN.dog * Math.min(1, 0.55 + e.scale * 0.5)))
      .jump(this.at(seat.x, LIP_Z + 0.25, FLOOR), hop)
      .run(() => this.land(e))
      .walk(this.at(seat.x, seat.z), RUN.inside, { floor })
      .turn(car.heading + Math.PI - Math.sign(seat.x) * 0.35)
      .run(() => {
        const heading = e.heading - car.heading;
        car.hold(e, car.main.group, { x: seat.x, y: FLOOR, z: seat.z, heading });
        e.posing = car.canSit(e) ? 'sit' : 'down';
        e.emit('💕', 2);
      });
  }

  /** Il atterrit : la voiture s'enfonce et remonte. */
  land(e) {
    leaveGround(e);
    this.dip = LANDING.dip * Math.min(1.3, e.scale + 0.3);
    doorThunk(0.12);
  }

  update(dt) {
    this.time += dt;
    const { car } = this;
    if (this.scripts.length && this.time > TIMES.open && !this.isOpen) {
      this.isOpen = true;
      car.setOpen('tailgate', true);
      latch();
    }
    for (const s of this.scripts) s.update(dt);
    this.dip += (0 - this.dip) * Math.min(1, dt / LANDING.back);
    car.main.group.position.y = -this.dip;
    if (this.isLoaded && !this.isShut) this.shut();
    this.her.update(dt);
    car.update(dt);
  }

  /** On referme, et elle va s'asseoir au volant. */
  shut() {
    this.isShut = true;
    if (this.isOpen) {
      this.car.setOpen('tailgate', false);
      this.her.wait(0.55).run(() => doorThunk());
    }
    for (const p of WHEEL_DOOR) this.her.walk(this.at(p.x, p.z), RUN.her);
    this.her.turn(this.car.heading - Math.PI / 2).run(() => doorThunk(0.22)).wait(0.12);
  }

  /** D'où l'on regarde : derrière la voiture, un peu de côté, du côté où aucun mur ne cache la scène. */
  pickView({ pos: [x, y, z], look }) {
    const targets = EDGES.map((side) => this.at(look[0] + side, look[2], look[1]));
    const [kx, kz] = clearest(this.game.world, ASIDE, ([ax, az]) => ({ eye: this.at(x * ax, z * az, y), targets }));
    const line = { eye: [x * kx, z * kz], look: [look[0], look[2]] };
    return { eye: this.at(x * kx, z * kz, y), aim: this.at(look[0], look[2], look[1]), line };
  }

  /** Le cadrage : il change si l'on tourne le téléphone. */
  frame() {
    const shot = window.innerWidth < window.innerHeight ? VIEW.tall : VIEW.wide;
    if (this.shot === shot) return;
    this.shot = shot;
    this.view = this.pickView(shot);
  }

  viewCamera() {
    const cam = this.game.camera;
    this.frame();
    cam.position.copy(this.view.eye);
    cam.fov = this.shot.fov;
    cam.updateProjectionMatrix();
    cam.lookAt(this.view.aim);
  }
}
