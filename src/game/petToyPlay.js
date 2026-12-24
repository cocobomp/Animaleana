// 🎾 Il joue avec un jouet, une fois, pour de vrai : il court après la balle et la rapporte, secoue la corde, mâche son
// os… (les huit façons de jouer : petToyGames.js). Sert à l'essai de l'animalerie et au jeu tout seul (PetToys.js).

import * as THREE from 'three';

import { PET_TOYS } from '../sim/petToys.js';
import { audio } from './audio.js';
import { TOY_SIZE } from './models/petToyModels.js';
import { PetActor, Steps, during, once } from './petActor.js';
import { TOY_GAMES } from './petToyGames.js';
import { toySound } from './petToySounds.js';

const _v = new THREE.Vector3();

const WATCHED = 0.2; // (m : plus haut, ce n'est pas un jouet qui bouge)
const FEATHERS = 0.24; // (m, du milieu de la baguette aux plumes)
const VOICE = { squeakyBall: 'squeak', plushDuck: 'squeak', bellBall: 'bell', treatToy: 'crunch', chewBone: 'crunch' };

export class ToyPlay {
  /**
   * o : { entity, toy (son maillage, déjà dans la scène), id, stage: { x, z, turn (vers la caméra) }, heightAt,
   * isClumsy (un petit), isSolo (tout seul : personne ne lance), holder (qui tient le plumeau), shadow (softShadow.js),
   * onDone }.
   */
  constructor(o) {
    Object.assign(this, o);
    this.actor = new PetActor(o.entity);
    this.size = TOY_SIZE[this.id];
    this.spin = 0;
    this.voice = toySound[VOICE[this.id] ?? 'soft'];
    this.steps = new Steps([...TOY_GAMES[PET_TOYS[this.id].play](this), once(() => this.cheer()), during(1.1), once(() => this.onDone?.()), () => false]);
  }

  /** Un point du sol : d vers la caméra, side à droite. */
  at(d, side = 0) {
    const s = Math.sin(this.stage.turn);
    const c = Math.cos(this.stage.turn);
    return { x: this.stage.x + s * d + c * side, y: 0, z: this.stage.z + c * d - s * side };
  }

  /** Pose le jouet en (x, z), à y m du sol. */
  put({ x, z }, y = 0) {
    _v.set(x, this.heightAt(x, z) + y, z);
    this.toy.position.copy(this.toy.parent.worldToLocal(_v));
  }

  /** Le plumeau, tenu par la joueuse : ses plumes vont au-dessus de (x, z), à y m du sol. Renvoie où elles sont. */
  dangle({ x, z }, y) {
    this.aim = new THREE.Vector3(x, this.heightAt(x, z) + y, z);
    this.holder.aim(this.toy, this.aim);
    return this.toy.localToWorld(new THREE.Vector3(FEATHERS, 0, 0));
  }

  get toyAt() {
    const p = this.toy.getWorldPosition(new THREE.Vector3());
    return { x: p.x, y: 0, z: p.z };
  }

  /** Le jouet va de from à to en rebondissant (bounces) ; h : la hauteur du lancer. */
  fly(from, to, sec, { y0 = 0, h = 0.5, bounces = 2, roll = 1 } = {}) {
    let hits = 0;
    return during(sec, (k, dt) => {
      const flight = 0.62; // (part du temps en l'air ; le reste : les rebonds)
      const s = 1 - (1 - k) ** 1.6;
      const p = { x: from.x + (to.x - from.x) * s, z: from.z + (to.z - from.z) * s };
      let y;
      if (k < flight) {
        const u = k / flight;
        y = y0 * (1 - u) + Math.sin(Math.PI * u) * h * (1 - u * 0.35);
      } else {
        const u = ((k - flight) / (1 - flight)) * bounces;
        const n = Math.min(bounces - 1, Math.floor(u));
        y = Math.sin(Math.PI * (u - n)) * h * 0.32 * 0.4 ** n;
        if (n + 1 > hits) {
          hits = n + 1;
          this.voice();
        }
      }
      this.put(p, Math.max(0, y));
      this.toy.rotation.x += dt * 9 * roll * (1 - k);
      if (this.id === 'frisbee') this.toy.rotation.set(0.12 * (1 - k), this.toy.rotation.y + dt * 14 * (1 - k), 0);
    });
  }

  carry() {
    this.actor.carry(this.toy, { h: this.size.h, out: this.id === 'frisbee' ? this.size.r * 0.75 : 0.012 });
  }

  goTo(point, k = 1, isCarrying = false) {
    return (dt, t) => {
      const done = this.actor.go(point, this.actor.trot * k, dt) || t > 5;
      if (isCarrying) this.carry();
      return done;
    };
  }

  /** Il se tourne vers nous (à side rad près), le jouet dans la gueule. */
  faceUs(side = 0) {
    return (dt) => {
      this.carry();
      return this.actor.face(this.stage.turn + side, dt);
    };
  }

  /** Il s'approche du jouet et le prend. */
  take(k = 1) {
    return [
      (dt, t) => {
        const p = this.toyAt;
        return this.actor.go(p, this.actor.trot * k, dt, this.actor.reach) || t > 5;
      },
      once(() => { this.actor.pose = 'sniff'; }),
      during(0.32),
      once(() => {
        this.actor.pose = 'stand';
        this.toy.rotation.set(0, 0, 0);
        this.voice();
      }),
    ];
  }

  /** Il pose le jouet devant lui. */
  drop() {
    return once(() => {
      const { e, pos, reach } = this.actor;
      const x = pos.x + Math.sin(e.heading) * (reach + 0.06);
      const z = pos.z + Math.cos(e.heading) * (reach + 0.06);
      this.toy.rotation.set(0, e.heading, 0);
      this.put({ x, z });
      this.voice();
    });
  }

  wait(sec, pose = 'stand') {
    return [once(() => {
      this.actor.speed = 0;
      this.actor.pose = pose;
    }), during(sec), once(() => { this.actor.pose = 'stand'; })];
  }

  cheer() {
    this.isCheering = true;
    const { actor } = this;
    actor.speed = 0;
    if (actor.lift === 0 && actor.pose === 'stand') actor.pose = actor.species === 'cat' ? 'sit' : 'wag';
    actor.e.happyFor = 3;
    audio.animal(actor.species, 'happy', actor.e.data.id, { gain: 0.7 });
  }

  /** Ce qu'il suit des yeux : le jouet, les plumes au bout de la baguette ; ni un tunnel, ni un arbre. À la fin : nous. */
  get lure() {
    if (this.isCheering || this.size.h > WATCHED) return null;
    return this.toy.localToWorld(_v.set(this.id === 'featherWand' ? FEATHERS : 0, this.size.h / 2, 0));
  }

  update(dt) {
    this.steps.update(dt);
    if (this.actor.isReleased) return; // (onDone a tout rangé : plus de jouet)
    if (this.aim) this.holder.aim(this.toy, this.aim); // (sa main bouge encore un peu quand le jeu est fini)
    this.shade();
    this.actor.watch(this.lure);
    this.actor.update(dt, this.heightAt);
  }

  /** Son ombre, au sol sous lui. */
  shade() {
    if (!this.shadow) return;
    this.toy.getWorldPosition(_v);
    const ground = this.heightAt(_v.x, _v.z);
    const up = Math.max(0, _v.y - ground);
    this.shadow.follow(this.toy.parent.worldToLocal(_v.setY(ground)), { up, turn: this.toy.rotation.y });
  }

  /** Fini : il redescend et reprend sa vie. */
  stop() {
    if (this.actor.lift) {
      const p = this.at(0.6, 0.2);
      this.actor.pos.set(p.x, 0, p.z);
    }
    this.actor.release();
  }
}
