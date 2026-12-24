// 📷 Son vrai animal arrive : il est là, à côté du joueur, tourné vers lui, et la caméra le montre un instant. (Avant, il
// apparaissait devant la porte de l'animalerie, souvent dans le dos du joueur : on ne le voyait pas venir.)
import * as THREE from 'three';

import { crosses } from './nav.js';

const SHOW_S = 3.4; // le temps du plan
const LOAD_S = 6; // on attend son modèle ce temps au plus
const MOVED = 0.25; // le pouce part : la caméra revient tout de suite derrière le joueur
const NEAR = 1.1; // m entre le joueur et son museau
const BODY = { clear: 0.75, least: 0.45 }; // la place qu'il lui faut autour de lui (part de sa longueur, m au moins)
const SIDES = [0.55, -0.55, 0.95, -0.95, 0.2, -0.2, 1.4, -1.4, 2, -2, 2.6, -2.6]; // rad depuis ce que regarde la caméra
const AHEAD = [0, 0.3, -0.3, 0.7, -0.7]; // (en vue « par ses yeux » : droit devant)
const SHOT = { yaws: [0.6, 0.9, 0.35], pitch: 0.16, least: 0.9, width: 0.78, height: 0.42 }; // (least : m, un lapereau se voit bien)
const BESIDE = 0.7; // m entre le joueur et l'axe du plan : il ne le cache pas
const LENS = 0.3; // m libres autour de la caméra

const _box = new THREE.Box3();
const _size = new THREE.Vector3();

/** Rien de bâti à moins de room mètres de ce point (clôtures comprises), et pas d'eau. */
function isClear(world, x, z, room) {
  if (world.isWater?.(x, z)) return false;
  return !(world.colliders ?? []).some((c) => Math.abs(x - c.x) < c.hw + room && Math.abs(z - c.z) < c.hd + room);
}

/** Aucun mur ni clôture entre deux points : on peut aller, ou voir, de l'un à l'autre. */
const isOpen = (world, from, to) => !(world.colliders ?? []).some((c) => crosses(from, to, c, 0));

/** La distance (m) d'un point au segment from-to. */
function awayFrom(point, from, to) {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const k = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.z - from.z) * dz) / Math.max(1e-6, dx * dx + dz * dz)));
  return Math.hypot(from.x + dx * k - point.x, from.z + dz * k - point.z);
}

/** Sa taille dans le monde : { length, height } en mètres. */
export function sizeOf(entity) {
  _box.setFromObject(entity.model.root).getSize(_size);
  return { length: Math.max(_size.x, _size.z), height: _size.y };
}

/**
 * Où le poser : près de player, d'abord là où la caméra regarde (yaw), un peu de côté, sans mur, sans clôture et sans autre
 * animal. Rend { x, z, heading }, tourné vers le joueur ; null : aucune place.
 */
export function placeBeside({ world, player, yaw, length, others = [], isFirstPerson = false }) {
  const room = Math.max(BODY.least, (length / 2) * BODY.clear);
  const away = NEAR + length / 2;
  for (const side of isFirstPerson ? AHEAD : SIDES) {
    const x = player.x + Math.sin(yaw + side) * away;
    const z = player.z + Math.cos(yaw + side) * away;
    const isTaken = others.some((o) => Math.hypot(o.position.x - x, o.position.z - z) < room + (o.radius ?? 0));
    if (!isTaken && isClear(world, x, z, room) && isOpen(world, player, { x, z })) return { x, z, heading: Math.atan2(player.x - x, player.z - z) };
  }
  return null;
}

/**
 * Le plan (rig.focus.shot, Player.js) : lui tout entier, de trois quarts, d'un côté où ni un mur ni le joueur ne le cache. Le
 * plus près d'où est la caméra : elle n'a pas à traverser le joueur pour y aller.
 */
export function petShot({ world, player, spot, size, camera }) {
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const dist = Math.max(SHOT.least, size.length / (2 * half * camera.aspect * SHOT.width), size.height / (2 * half * SHOT.height));
  const cameraAt = (yaw) => ({ x: spot.x + Math.sin(spot.heading + yaw) * dist, z: spot.z + Math.cos(spot.heading + yaw) * dist });
  const isSeen = (yaw) => {
    const lens = cameraAt(yaw);
    return isClear(world, lens.x, lens.z, LENS) && isOpen(world, spot, lens) && awayFrom(player, spot, lens) > BESIDE;
  };
  const farOf = (yaw) => Math.hypot(cameraAt(yaw).x - camera.position.x, cameraAt(yaw).z - camera.position.z);
  const yaw = SHOT.yaws.flatMap((one) => [one, -one].sort((a, b) => farOf(a) - farOf(b))).find(isSeen);
  if (yaw === undefined) return null;
  const at = new THREE.Vector3(spot.x, world.heightAt(spot.x, spot.z) + size.height * 0.5, spot.z);
  return { at, heading: spot.heading, dist, yaw, pitch: SHOT.pitch };
}

export class PetWelcome {
  constructor(game) {
    this.game = game;
    this.stop();
  }

  start(animal) {
    this.entity = this.game.entities.get(animal.id) ?? null;
    this.shot = undefined;
    this.waited = 0;
    this.shown = 0;
  }

  stop() {
    this.entity = null;
  }

  /** move : le pouce (Input). À appeler à chaque image, avant la caméra. */
  update(dt, move) {
    const { entity, game } = this;
    if (!entity) return;
    if (game.entities.get(entity.data.id) !== entity) {
      this.stop();
      return;
    }
    if (this.shot === undefined) {
      this.waited += dt;
      if (game.ui.isBlocking() || (entity.isComing && this.waited < LOAD_S)) return;
      this.present();
    }
    this.shown += dt;
    if (!this.shot || this.shown > SHOW_S || Math.hypot(move.x, move.y) > MOVED) this.stop();
    else game.rig.focus = { shot: this.shot };
  }

  /** Il est à sa place, tourné vers le joueur, qui le regarde aussi. */
  present() {
    const { entity, game } = this;
    const { player, rig, world, camera } = game;
    this.shot = null;
    const size = sizeOf(entity);
    const isFirstPerson = rig.mode === 'first';
    const others = [...game.entities.values()].filter((e) => e !== entity);
    const spot = placeBeside({ world, player: player.position, yaw: rig.yaw, length: size.length, others, isFirstPerson });
    if (!spot) return;
    entity.position.set(spot.x, 0, spot.z);
    entity.heading = spot.heading;
    entity.snap();
    entity.state = 'idle';
    entity.timer = SHOW_S + 1;
    entity.greetT = SHOW_S + 1; // (AnimalEntity : il reste là, à te regarder)
    entity.speak('happy');
    entity.emit('💕', 4);
    if (player.mount || game.activities.active || isFirstPerson) return;
    player.heading = spot.heading + Math.PI;
    this.shot = petShot({ world, player: player.position, spot, size, camera });
  }
}
