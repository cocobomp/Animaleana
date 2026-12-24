// 🎒 Ses chats en ville : dans un sac à dos à hublot, sur son dos. Les deux premiers ont la tête dehors, les autres
// regardent par le hublot. Dans une boutique, ils sautent par terre et la suivent ; dehors, ils remontent dans le sac.

import * as THREE from 'three';

import { disposeModel } from '../models/animalModel.js';
import { catBackpack, PACK } from './catBackpack.js';
import { PetScript } from './petScript.js';
import { showShadow } from './petShadow.js';

// Leurs places dans le sac (m, repère du sac ; il s'ouvre vers le haut, le hublot est derrière elle).
const ROOM = { side: 0.165, most: 0.1 }; // têtes dehors, à deux : du milieu au bord arrondi, moins ses épaules
const SHOULDERS = 1.1; // (poil compris)
const NECK_OUT = 0.05; // (m) : le cou au-dessus du bord du sac
const WINDOW_SEATS = [-0.075, 0.075];
const FLOOR_Y = -PACK.h / 2 + 0.02; // (m) : le fond du sac
const HOP = { seconds: 0.4, high: 0.25 };
const DOWN = { left: 0.8, step: 0.45 }; // (m) : où ils atterrissent, à côté d'elle

/** Sa queue, roulée au fond du sac (elle traverserait la toile). */
function tuckTail(e, isTucked) {
  e.model.root.traverse((o) => {
    if (o.isBone && o.name === 'tail1') o.scale.setScalar(isTucked ? 0.05 : 1);
  });
}

const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _v = new THREE.Vector3();

export class CatPack {
  /** cats : les entités des chats venus en ville. */
  constructor(game, cats) {
    this.game = game;
    this.cats = cats;
    this.bag = catBackpack(cats.length);
    this.seats = new Map();
    this.curled = new Set(); // ceux du hublot : couchés en boule
    this.scripts = [];
    this.isIn = true;
    this.wear();
    cats.forEach((e, i) => this.settle(e, i));
  }

  /** Le sac, sur le dos de l'avatar (de nouveau si elle a changé de tenue). */
  wear() {
    const { torso } = this.game.player.avatar;
    if (this.torso === torso) return;
    this.torso = torso;
    this.bag.position.set(0, PACK.y, -PACK.back);
    torso.add(this.bag);
  }

  /** Sa place : assis dans le sac, tourné vers l'arrière ; on règle la hauteur d'après son cou. */
  settle(e, i) {
    const isTop = i < 2;
    const x = isTop ? this.topSpot(e, i) : WINDOW_SEATS[i - 2];
    if (!isTop) this.curled.add(e);
    this.board(e);
    const neck = this.neckHeight(e);
    const y = isTop ? PACK.h / 2 + NECK_OUT - neck.y : Math.max(FLOOR_Y, PACK.porthole.y - neck.y - 0.02);
    const z = isTop ? -PACK.d / 2 + neck.z : -PACK.d + 0.075 + neck.z + 0.045;
    this.seats.set(e, new THREE.Vector3(x, y, z));
  }

  /** Seul : au milieu. À deux : côte à côte, un grand chat plus près du milieu (ses épaules perceraient la toile). */
  topSpot(e, i) {
    if (this.cats.length < 2) return 0;
    const x = Math.min(ROOM.most, ROOM.side - e.data.look.bodyR * e.scale * SHOULDERS);
    return i ? -x : x;
  }

  board(e) {
    e.scripted = true;
    e.bagged = true;
    e.speed = 0;
    e.sleeping = false;
    e.posing = 'sit';
    e.catPoseOverride = this.curled.has(e) ? 'loaf' : null;
    e.data.following = false;
    showShadow(e, false);
    tuckTail(e, true);
  }

  /** Son cou au-dessus et en avant de ses pattes (m), assis. */
  neckHeight(e) {
    const ctx = { playerPos: this.game.player.position, night: false, entities: [], game: this.game };
    for (let i = 0; i < 40; i++) e.update(1 / 30, ctx);
    e.root.updateMatrixWorld(true);
    const node = e.model.leashPoint ?? e.model.head ?? e.model.root;
    return e.root.worldToLocal(node.getWorldPosition(new THREE.Vector3())).multiply(e.root.scale);
  }

  update(dt) {
    this.wear();
    const inShop = !!this.game.interiors.inside;
    if (inShop === this.isIn) this.move(!inShop);
    this.scripts = this.scripts.filter((s) => { s.update(dt); return !s.isDone; });
    if (this.isIn) this.carry();
  }

  /** Le sac suit son dos : chaque chat à sa place dedans. */
  carry() {
    const { player } = this.game;
    this.bag.updateWorldMatrix(true, false);
    for (const [e, seat] of this.seats) {
      if (!e.bagged) continue;
      _m.copy(this.bag.matrixWorld);
      _v.copy(seat).applyMatrix4(_m);
      e.root.position.copy(_v);
      _m.decompose(_v, e.root.quaternion, _s);
      e.root.quaternion.multiply(BACKWARD);
      e.heading = player.heading + Math.PI;
      e.root.visible = this.bag.visible;
    }
  }

  /** isIn : ils remontent dans le sac ; sinon ils sautent par terre, à côté d'elle. */
  move(isIn) {
    this.isIn = isIn;
    let i = 0;
    for (const e of this.seats.keys()) {
      if (isIn) this.board(e);
      else this.hopOut(e, i++);
    }
  }

  hopOut(e, i) {
    const { player, world } = this.game;
    const h = player.heading + Math.PI / 2;
    const out = DOWN.left + i * DOWN.step;
    const to = new THREE.Vector3(player.position.x + Math.sin(h) * out, 0, player.position.z + Math.cos(h) * out);
    world.resolveCollisions(to, 0.2, { from: player.position });
    to.y = world.heightAt(to.x, to.z);
    e.root.rotation.set(0, e.heading, 0);
    e.bagged = false;
    e.posing = null;
    e.catPoseOverride = null;
    tuckTail(e, false);
    this.scripts.push(new PetScript(e, (x, z) => world.heightAt(x, z)).wait(0.15 + i * 0.25).jump(to, HOP).run(() => {
      e.scripted = false;
      e.data.following = true;
      showShadow(e, true);
      e.happyFor = 3;
    }));
  }

  dispose() {
    this.bag.removeFromParent();
    disposeModel(this.bag);
    for (const e of this.seats.keys()) {
      e.bagged = false;
      e.scripted = false;
      e.catPoseOverride = null;
      showShadow(e, true);
      tuckTail(e, false);
    }
    this.seats.clear();
  }
}

const BACKWARD = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
