// Une aide embauchée (palefrenier, pet-sitter, berger…) qui se déplace et s'occupe des animaux.

import * as THREE from 'three';
import { HELPERS, helperTask } from '../sim/farm.js';
import { helperLevel, helperSpeed, onBreak } from '../sim/helpers.js';
import { tagSprite } from './tagSprite.js';
import { nameTagTexture } from './textures.js';
import { buildAvatar, animateAvatarWalk, stridePhase, updateAvatarLife, startAvatarGesture, stopAvatarGesture, careGestureFor, addAvatarShadow, removeAvatarShadow } from './models/avatarModel.js';
import { gestureHeight } from './models/avatarMotion.js';
import { disposeModel } from './models/animalModel.js';
import { walkHeight } from './interiorFloor.js'; // (au plancher, dans un bâtiment)
import { navTarget } from './nav.js';

const SKINS = [0xf5d3b8, 0xe8b796, 0xd09a72, 0xa9714b, 0x7a4b2e, 0x5a3a24];
const HAIRS = [0x1b1411, 0x4a2f1d, 0x8a5a2b, 0xd2a557, 0xa63a1f, 0x9a9a9a];

export class HelperEntity {
  constructor(data, world, scene) {
    this.data = data;
    this.def = HELPERS[data.type];
    this.world = world;
    this.scene = scene;
    // Apparence variée : les aides femmes et hommes ont des coiffures, peaux et tenues différentes.
    const seed = [...data.name].reduce((n, c) => n + c.charCodeAt(0), 0);
    const female = data.sex === 'f';
    const styles = female ? ['ponytail', 'long', 'curly', 'bun', 'braid'] : ['short', 'curly', 'short', 'bald'];
    this.avatar = buildAvatar({
      skin: SKINS[seed % SKINS.length],
      hair: HAIRS[(seed * 3) % HAIRS.length],
      hairStyle: styles[seed % styles.length],
      top: this.def.color,
      wear: this.def.color, // (son métier se reconnaît à la couleur de son haut)
      bottom: female && seed % 2 ? 0x5a4a6a : 0x3a3f4a,
      shoes: 0x3b2a20,
      hat: data.type !== 'vet' && seed % 3 === 0,
      body: female ? 'woman' : 'man',
    });
    this.avatar.tracks = true; // 👣 (traces dans la neige)
    this.root = new THREE.Group();
    this.root.add(this.avatar.root);
    addAvatarShadow(this.avatar, this.root);
    this.tag = tagSprite(nameTagTexture(this.tagText()));
    this.tag.position.y = 2.05;
    this.tag.scale.set(1.6, 0.4, 1);
    this.tag.renderOrder = 10;
    this.root.add(this.tag);
    const [bx, bz] = this.def.base;
    this.root.position.set(bx, world.heightAt(bx, bz), bz);
    scene.add(this.root);
    this.task = null;
    this.target = new THREE.Vector3(bx, 0, bz);
    this.heading = 0;
    this.speed = 0;
    this.phase = 0;
    this.think = 1 + Math.random() * 2;
    this.workTimer = 0;
    this.forced = null; // cible imposée (conduite du troupeau)
    this.lifeOpts = { speed: 0, busy: false }; // réutilisé à chaque image
  }

  /** Nom affiché au-dessus de la tête, avec son niveau (⭐2). */
  tagText() {
    return `${this.data.name} · ★ ${helperLevel(this.data)}`;
  }

  refreshTag() {
    this.tag.material.map.dispose();
    this.tag.material.map = nameTagTexture(this.tagText());
    this.tag.material.needsUpdate = true;
  }

  get position() {
    return this.root.position;
  }

  update(dt, game) {
    const p = this.root.position;
    let targetSpeed = 0;
    if (this.forced) {
      this.target.copy(this.forced);
      targetSpeed = 4.5;
    } else if (this.workTimer > 0) {
      this.workTimer -= dt;
      // Au travail : le geste du soin (lancé quand on arrive, voir startWork) se répète.
      if (this.workTimer <= 0) {
        game.helperDone(this, this.task);
        this.task = null;
        this.think = 1.5;
        stopAvatarGesture(this.avatar);
      }
    } else if (onBreak(this.data, game.profile.clock)) {
      // En pause : on rentre à son coin et on souffle un peu.
      this.task = null;
      const [bx, bz] = this.def.base;
      this.target.set(bx, 0, bz);
      if (Math.hypot(bx - p.x, bz - p.z) > 0.8) targetSpeed = 1.2;
    } else {
      this.think -= dt;
      if (!this.task && this.think <= 0) {
        this.think = 2 + Math.random() * 2;
        this.task = helperTask(game.profile, this.data, game.animalsHere());
        if (!this.task) {
          const [bx, bz] = this.def.base;
          this.target.set(bx + (Math.random() - 0.5) * 6, 0, bz + (Math.random() - 0.5) * 6);
        }
      }
      if (this.task) {
        const goal = game.taskPosition(this.task);
        if (!goal) {
          this.task = null;
        } else {
          this.target.copy(goal);
          const d = Math.hypot(goal.x - p.x, goal.z - p.z);
          if (d < 1.6) {
            this.workTimer = 2.5 * helperSpeed(this.data); // plus d'expérience = plus rapide
            this.startWork(game, d);
          } else targetSpeed = d > 12 ? 4 : 2.4;
        }
      } else if (Math.hypot(this.target.x - p.x, this.target.z - p.z) > 0.6) {
        targetSpeed = 1.4;
      }
    }

    if (targetSpeed > 0) {
      // Passe par les portes (enclos, écurie, maison).
      const way = navTarget(p, this.target);
      const want = Math.atan2(way.x - p.x, way.z - p.z);
      let diff = want - this.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * 6);
    } else if (this.task && this.workTimer > 0) {
      const goal = game.taskPosition(this.task);
      if (goal) this.heading = Math.atan2(goal.x - p.x, goal.z - p.z);
    }
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 6);
    if (this.speed > 0.02) {
      const from = { x: p.x, z: p.z };
      p.x += Math.sin(this.heading) * this.speed * dt;
      p.z += Math.cos(this.heading) * this.speed * dt;
      this.world.resolveCollisions(p, 0.35, { from });
    }
    p.y = walkHeight(this, this.world, p, dt);
    this.root.rotation.y = this.heading;
    this.tag.visible = p.distanceTo(game.player.position) < 14;

    // Marche, puis la vie par-dessus (respiration, regard, gestes d'attente ou geste du travail).
    this.phase += stridePhase(this.speed, dt);
    animateAvatarWalk(this.avatar, this.phase, this.speed);
    const o = this.lifeOpts;
    o.speed = this.speed;
    o.busy = this.workTimer > 0 || !!this.forced;
    updateAvatarLife(this.avatar, dt, o);
  }

  /** Arrivé au travail : le geste qui va avec (brosser, verser, frotter…), vers l'animal ou l'objet. */
  startWork(game, dist) {
    const task = this.task;
    const kind = careGestureFor(task.kind === 'care' || task.kind === 'product' ? task.action : task.kind);
    const e = task.animalId && game.entities?.get(task.animalId);
    let y = task.kind === 'scoop' ? 0.3 : 0.55; // crottin au sol, abreuvoir / mangeoire
    if (e) {
      const back = (e.model?.saddleY ?? 0.5) * (e.scale ?? 1);
      y = gestureHeight(kind, back);
    }
    startAvatarGesture(this.avatar, kind, { duration: this.workTimer, loop: true, y, z: Math.max(0.3, Math.min(0.48, dist - 0.9)) });
  }

  dispose() {
    this.scene.remove(this.root);
    disposeModel(this.avatar.root);
    removeAvatarShadow(this.avatar);
    this.tag.material.map.dispose();
    this.tag.material.dispose();
  }
}
