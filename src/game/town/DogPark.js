// 🐕 Au petit parc, on lâche les chiens : ils entrent, se courent après, sautent la barre, s'invitent à jouer, jusqu'à ce
// qu'on les rappelle (ou qu'on s'éloigne). Un seul chien ? Un copain l'attend dedans. Leur course suit un ovale : jamais
// dans la clôture, jamais perdus. Règles du décor : townPlaces.js ; modèle : townPark.js.

import * as THREE from 'three';

import { createAnimal } from '../../sim/animal.js';
import { pleasePet } from '../../sim/town.js';
import { AnimalEntity } from '../AnimalEntity.js';
import { realDogPose } from '../models/dogReal.js';
import { parkGate } from './townPark.js';
import { PetScript } from './petScript.js';
import { DOG_PARK, PARK_JUMP } from './townPlaces.js';
import { plainMaterials, TownBatch } from './townBatch.js';

const LAP = { x: 12.7, z: 39.55, a: 3.1, b: 1.35 }; // (m) : l'ovale où ils courent
const RUN = { top: 4.3, chase: 1.5, entry: 3 }; // (m/s ; m entre deux chiens ; m/s)
const PLAY = { run: 7.5, rest: 2.4 }; // (s) : ils courent, puis soufflent et s'invitent
const FAR = 9; // (m) : elle s'en va, ils reviennent
const ROOM = 0.8; // (m) : ils la contournent, si elle entre
const BACK = { speed: 4.8, near: 1.25, body: 0.25 }; // (m/s, m) : le retour jusqu'à elle
const GATE = { near: 1.7, open: 1.25, speed: 3.4 }; // (m, rad, par seconde)
const FRIEND = { breed: 'labrador', sex: 'm', colorIndex: 0, name: '' };
const ADULT_DAYS = 1100;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const outside = () => ({ x: DOG_PARK.gate, z: DOG_PARK.z0 - 0.9 });
const inside = () => ({ x: DOG_PARK.gate + 0.1, z: DOG_PARK.z0 + 0.9 });

export class DogPark {
  /** dogs : ses chiens venus en ville. */
  constructor(game, dogs) {
    this.game = game;
    this.dogs = dogs;
    this.friend = dogs.length === 1 ? this.addFriend() : null;
    this.players = []; // { e, script, at (rad), gap }
    this.isPlaying = false;
    this.lead = -Math.PI * 0.75;
    this.beat = 0;
    this.addGate();
  }

  /** Le copain qui attend : couché dans l'herbe tant que personne ne joue. */
  addFriend() {
    const { game } = this;
    const data = createAnimal({ species: 'dog', ageDays: ADULT_DAYS, ...FRIEND });
    data.gear = { neck: { item: 'collar', color: 'navy', own: true } };
    const e = new AnimalEntity(data, game.world, game.scene);
    e.scripted = true;
    e.posing = 'down';
    e.heading = Math.PI;
    e.position.set(LAP.x, game.world.heightAt(LAP.x, LAP.z), LAP.z);
    return e;
  }

  addGate() {
    const b = new TownBatch(plainMaterials());
    parkGate(b);
    this.gate = new THREE.Group();
    b.finish(this.gate);
    this.gate.position.set(DOG_PARK.gate - DOG_PARK.gateW / 2 + 0.06, 0, DOG_PARK.z0);
    this.game.scene.add(this.gate);
    this.swing = 0;
  }

  toggle() {
    if (this.isPlaying) this.recall();
    else this.release();
  }

  /** « Lâcher les chiens » : l'un après l'autre par le portillon, puis ils courent. */
  release() {
    this.isPlaying = true;
    this.beat = 0;
    const g = this.game;
    const isOut = g.player.position.z < DOG_PARK.z0;
    this.players = [...this.dogs, this.friend].filter(Boolean).map((e, i) => {
      const s = new PetScript(e, (x, z) => g.world.heightAt(x, z)).wait(0.1 + i * 0.45);
      if (e !== this.friend) {
        Object.assign(e.data, { following: false, leashed: false });
        if (isOut) s.walk(outside(), RUN.entry).walk(inside(), RUN.entry);
        s.run(() => this.welcome(e));
      }
      e.scripted = true;
      e.posing = null;
      return { e, script: s, gap: (i * RUN.chase) / LAP.a, wave: i * 1.9 };
    });
  }

  welcome(e) {
    pleasePet(e.data);
    e.happyFor = 6;
    e.emit('💕', 2);
    e.speak('happy', 2);
  }

  /** « On repart » : ils ressortent en courant jusqu'à elle, et reprennent leur laisse. */
  recall() {
    this.isPlaying = false;
    const g = this.game;
    const isOut = g.player.position.z < DOG_PARK.z0;
    this.players.forEach((p, i) => {
      const { e } = p;
      p.script = new PetScript(e, (x, z) => g.world.heightAt(x, z)).wait(i * 0.3);
      if (e === this.friend) {
        p.script.walk({ x: LAP.x, z: LAP.z }, 1.4).run(() => { e.posing = 'down'; });
        return;
      }
      if (isOut) p.script.walk(inside(), RUN.entry).walk(outside(), RUN.entry);
      p.script.add((dt) => this.runBack(e, dt)).run(() => this.handBack(e));
    });
  }

  /** Jusqu'à elle, en évitant les voitures ; vrai quand il y est. */
  runBack(e, dt) {
    const { player, world } = this.game;
    const p = e.position;
    const [dx, dz] = [player.position.x - p.x, player.position.z - p.z];
    const d = Math.hypot(dx, dz);
    if (d < BACK.near) return true;
    this.turn(e, Math.atan2(dx, dz), dt * 9);
    const from = { x: p.x, z: p.z };
    p.x += (dx / d) * BACK.speed * dt;
    p.z += (dz / d) * BACK.speed * dt;
    world.resolveCollisions(p, BACK.body, { from });
    p.y = world.heightAt(p.x, p.z);
    e.speed = BACK.speed;
    return false;
  }

  turn(e, heading, most) {
    const diff = wrap(heading - e.heading);
    e.heading += Math.sign(diff) * Math.min(Math.abs(diff), most);
  }

  handBack(e) {
    e.scripted = false;
    Object.assign(e.data, { following: true, leashed: true });
    e.happyFor = 3;
  }

  update(dt) {
    const p = this.game.player.position;
    this.ctx ??= { playerPos: p, night: false, entities: [], game: this.game };
    if (this.isPlaying && Math.hypot(p.x - DOG_PARK.gate, p.z - DOG_PARK.z0) > FAR) this.recall();
    if (this.isPlaying) this.play(dt);
    for (const q of this.players) q.script?.update(dt);
    if (this.players.length && !this.isPlaying && this.players.every((q) => q.script.isDone)) this.players = [];
    this.friend?.update(dt, this.ctx);
    this.swingGate(dt, p);
  }

  /** Une course, une pause où ils s'invitent, une course… */
  play(dt) {
    const running = this.players.filter((q) => q.script.isDone);
    if (!running.length) return;
    this.beat += dt;
    const t = this.beat % (PLAY.run + PLAY.rest);
    const isRest = t > PLAY.run;
    if (!isRest) this.lead = wrap(this.lead + this.paceAt(this.lead) * dt);
    for (const q of running) {
      if (isRest) this.invite(q, running, t - PLAY.run);
      else this.chase(q, dt);
    }
  }

  /** L'allure sur l'ovale (rad/s) : ils ralentissent dans les virages. */
  paceAt(a) {
    const along = Math.hypot(LAP.a * Math.sin(a), LAP.b * Math.cos(a));
    return (RUN.top * (0.62 + 0.38 * Math.min(1, along / LAP.a))) / Math.max(1.2, along);
  }

  chase({ e, gap, wave }, dt) {
    const a = this.lead - gap * (1 + 0.22 * Math.sin(this.beat * 0.9 + wave));
    const wide = 1 - 0.1 * (1 + Math.sin(this.beat * 0.6 + wave)) * 0.5;
    const goal = { x: LAP.x + Math.cos(a) * LAP.a * wide, z: LAP.z + Math.sin(a) * LAP.b * wide };
    const p = e.position;
    const [dx, dz] = [goal.x - p.x, goal.z - p.z];
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, RUN.top * 1.25 * dt);
    if (d > 1e-3) {
      this.turn(e, Math.atan2(dx, dz), dt * 9);
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
    }
    this.goAround(p);
    e.speed += (step / Math.max(dt, 1e-3) - e.speed) * Math.min(1, dt * 8);
    p.y = this.game.world.heightAt(p.x, p.z) + this.leap(e);
  }

  /** Elle est dans le parc : ils la contournent. */
  goAround(p) {
    const q = this.game.player.position;
    const [dx, dz] = [p.x - q.x, p.z - q.z];
    const d = Math.hypot(dx, dz);
    if (d >= ROOM || d < 1e-3) return;
    p.x = q.x + (dx / d) * ROOM;
    p.z = Math.min(DOG_PARK.z1 - 0.5, Math.max(DOG_PARK.z0 + 0.4, q.z + (dz / d) * ROOM));
  }

  /** La barre est sur leur chemin : hop. Rend la hauteur du saut. */
  leap(e) {
    const { x, z, h, half, reach } = PARK_JUMP;
    const p = e.position;
    const k = (p.x - (x - reach)) / (reach * 2);
    if (k <= 0 || k >= 1 || Math.abs(p.z - z) > half) return 0;
    realDogPose(e.model, 'jump', 1, null, Math.sin(e.heading) > 0 ? k : 1 - k);
    return (h + 0.12) * 4 * k * (1 - k);
  }

  /** On souffle : le premier s'aplatit devant pour inviter, les autres aboient. */
  invite({ e }, all, t) {
    e.speed *= 0.8;
    const other = all.find((q) => q.e !== e)?.e;
    if (other) this.turn(e, Math.atan2(other.position.x - e.position.x, other.position.z - e.position.z), 0.12);
    e.position.y = this.game.world.heightAt(e.position.x, e.position.z);
    if (e === all[0].e) realDogPose(e.model, 'bow', Math.min(1, t * 2.5));
    else if (t < 0.05) e.speak('happy', 2);
  }

  /** Le portillon s'ouvre pour qui passe, et se referme derrière. */
  swingGate(dt, p) {
    const at = { x: DOG_PARK.gate, z: DOG_PARK.z0 };
    const isNear = [p, ...this.players.filter((q) => !q.script.isDone).map((q) => q.e.position)].some((o) => Math.hypot(o.x - at.x, o.z - at.z) < GATE.near);
    this.swing += ((isNear ? 1 : 0) - this.swing) * Math.min(1, dt * GATE.speed);
    this.gate.rotation.y = -this.swing * GATE.open;
  }

  dispose() {
    for (const { e } of this.players) if (e !== this.friend) e.scripted = false;
    this.friend?.dispose();
    this.gate.removeFromParent();
    this.gate.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    this.players = [];
  }
}
