// 🤰 La maman dans son nid (la naissance, birth3d.js) : couchée, elle respire fort (son ventre monte et descend), de plus
// en plus calmement quand on la caresse ; il est un peu moins rond à chaque petit né. La jument et la vache se lèvent
// ensuite, pour la première tétée.

import { Ray, Vector3 } from 'three';
import { realLegPose } from '../../game/models/horseReal.js';
import { buildNest } from '../../game/nest.js';
import { shapeOf, trueBox } from './castShape.js';

/** Son souffle : la durée d'une respiration (s), inquiète puis calme, et de combien son ventre se soulève. */
const BREATH = { quick: 1.25, calm: 2.7, belly: 0.14, most: 1 };
const RISE = 1.9; // (s pour se lever)
const LYING_H = 0.55; // (couchée, part de sa hauteur debout)
const BELLY_EASE = 1.4;
const NO_NUZZLE = 0;
const HALF = 0.13; // (sa demi-largeur, part de sa longueur)

const smooth = (k) => k * k * (3 - 2 * k);

/** Laisse passer quelques secondes de vie sans les montrer : l'animal est déjà couché quand la scène s'ouvre. */
export function settle(unit, seconds = 4) {
  for (let t = 0; t < seconds; t += 0.1) unit.life(0.1);
}

export class NestingMother {
  constructor(sc) {
    this.sc = sc;
    this.a = sc.a;
    this.isHorse = sc.a.species === 'horse';
    this.shape = shapeOf(sc, this.isHorse ? trueBox(sc) : sc.box);
    // (dans son décor, elle n'est pas toujours au milieu)
    this.x = sc.holder.position.x;
    this.z = sc.holder.position.z;
    this.nest = buildNest(sc.a.species, this.shape.len, { seed: ((sc.a.look?.seed ?? 3) % 97) + 1 });
    this.nest.group.position.set(this.x, 0, this.z);
    sc.scene.add(this.nest.group);
    // (la mangeoire du box est juste devant sa tête : couchée, elle serait dedans)
    const rack = sc.decor?.props?.rack?.group;
    if (rack) rack.visible = false;
    Object.assign(this, { lie: 1, isUp: false, phase: 0, calm: 0, round: 1, belly: 1 });
    if (this.isHorse) sc.mood.square = true;
    else sc.mood.posture = 'lie';
    settle(sc);
    this.step = (dt) => this.tick(dt);
    sc.afterLife = [...(sc.afterLife ?? []), this.step];
    this.tick(0);
    sc.holder.updateMatrixWorld(true);
  }

  /** Où en est son souffle : 0 (vidée) à 1 (pleine). */
  get breath() {
    return 0.5 - 0.5 * Math.cos(this.phase * Math.PI * 2);
  }

  /** Elle souffle : le bon moment pour une caresse. */
  get isExhaling() {
    return this.phase > 0.5;
  }

  tick(dt) {
    const { sc } = this;
    this.phase = (this.phase + dt / (BREATH.quick + (BREATH.calm - BREATH.quick) * this.calm)) % 1;
    this.lie = Math.max(0, Math.min(1, this.lie + (this.isUp ? -dt : dt) / RISE));
    const lying = smooth(this.lie);
    if (this.isHorse) {
      realLegPose(sc.model, 'down', lying, sc.holder);
      if (lying > 0) sc.model.steps?.release?.();
    } else sc.holder.position.y = 0;
    sc.holder.position.y += this.nest.floor * lying;
    this.belly += (this.round - this.belly) * Math.min(1, dt * BELLY_EASE);
    sc.model.setBelly?.(this.belly * (1 - BREATH.belly / 2) + BREATH.belly * this.breath, lying > 0.5);
  }

  /** Encore tant de petits à naître (part de la portée) : son ventre. */
  setRound(part) {
    this.round = part;
  }

  getUp() {
    this.isUp = true;
    this.sc.mood.posture = null;
  }

  /** Elle regarde là (monde), et y tend le nez. */
  look(at, { amount = 0.85, nuzzle = NO_NUZZLE } = {}) {
    Object.assign(this.sc.mood, { look: at?.clone() ?? null, lookAmt: at ? amount : 0, nuzzle });
  }

  /** La hauteur du nid en ce point (monde). */
  ground(x, z) {
    return this.nest.heightAt(x - this.x, z - this.z);
  }

  /** Le bord de son flanc de notre côté (z, monde), à cette abscisse (monde) : là où un petit pose le nez. */
  flank(x) {
    const y = this.nest.floor + this.shape.h * LYING_H * 0.3;
    const ray = new Ray(new Vector3(x, y, this.shape.len * 2), new Vector3(0, 0, -1));
    return this.sc.proxy.hit(ray, this.sc.time, 0)?.point.z ?? this.z + this.shape.len * HALF;
  }

  /** Les points à garder dans l'image : elle, couchée, et le bord du nid devant elle. */
  points(front = 0.55) {
    const { front: nose, tail, h, len } = this.shape;
    const top = h * (this.isUp ? 1.05 : LYING_H * 1.25);
    const at = (x, y, z) => new Vector3(this.x + x, y, this.z + z);
    return [
      at(nose, top, 0), at(-tail, top * 0.8, 0), at(nose, 0, len * 0.2), at(-tail, 0, len * 0.2),
      at(nose * 0.6, 0, len * front), at(-tail * 0.6, 0, len * front),
    ];
  }

  dispose() {
    this.sc.afterLife = (this.sc.afterLife ?? []).filter((f) => f !== this.step);
    this.nest.group.removeFromParent();
    this.nest.dispose();
  }
}
