// 🚗 Sa voiture, garée : dans la cour de la ferme (carSpot.js trouve la place), ou au parking de la ville. On s'en
// approche ou on la touche : « En ville », ou « Rentrer à la ferme ». game.farmCar.

import * as THREE from 'three';

import { inTown } from '../../sim/town.js';
import { t } from '../../i18n.js';
import { openTownInvite } from '../../ui/town.js';
import { parkedCar } from './bakedCar.js';
import { carRect, findCarSpot, isFreeSpot, yardOf } from './carSpot.js';
import { clearest } from './clearView.js';
import { isCovered } from './inFront.js';
import { TOWN_CAR } from './townPlaces.js';

const CHECK_S = 1; // (s) : une construction posée sur la voiture ? elle se gare ailleurs
const RETRY_S = 12; // (s) : la cour est pleine : elle cherche de nouveau un peu plus tard
const SIDE = 1.75; // (m) : du milieu de la voiture à celle qui est à côté
const BACK = 3.1; // (m) : … derrière le hayon
const FRONT = 2.9; // (m) : … ou devant le capot
// Où elle descend en rentrant (x à gauche de la voiture, z devant) ; la caméra est derrière elle, face à la voiture.
const HOME_SPOTS = [[1.7, -4.3], [-1.7, -4.3], [0, -4.8], [2.9, -2], [-2.9, -2], [2.9, 1.5], [-2.9, 1.5]];
const HOME_VIEW = { back: 6.5, high: 3, eyes: 1.4 }; // (m)
const HER_ROOM = 0.45; // (m)

export class FarmCar {
  constructor(game) {
    this.game = game;
    this.group = null;
    this.spot = null;
    this.placeGroup = null; // (le décor où elle est garée : refait, elle se gare de nouveau)
    this.items = [];
    this.collider = null;
    this.acc = 0;
    this.isHidden = false;
  }

  update(dt) {
    const g = this.game;
    if (g.world.group !== this.placeGroup) this.park();
    this.acc += dt;
    if (this.acc < (this.spot ? CHECK_S : RETRY_S)) return;
    this.acc = 0;
    if (!g.isHome) return;
    if (!this.spot || !isFreeSpot(this.spot, yardOf(g.world, g.profile))) this.park();
  }

  /** Se gare : à la ferme, en ville ; ailleurs, elle n'est pas là. */
  park() {
    const g = this.game;
    this.leave();
    this.placeGroup = g.world.group;
    if (inTown(g.profile)) this.spot = TOWN_CAR;
    else this.spot = g.isHome ? findCarSpot(yardOf(g.world, g.profile)) : null;
    if (!this.spot) return;
    const { x, z, heading } = this.spot;
    this.group ??= parkedCar();
    this.group.position.set(x, g.world.heightAt(x, z), z);
    this.group.rotation.y = heading;
    this.group.visible = !this.isHidden;
    g.scene.add(this.group);
    this.collider = { ...carRect(this.spot), equip: true, vehicle: true };
    g.world.colliders.push(this.collider);
    this.items = this.sides().map((p) => ({ kind: 'act', id: inTown(g.profile) ? 'car-home' : 'car', ...p, icon: '🚗', label: () => t(inTown(g.profile) ? 'town_home' : 'town_go'), run: () => this.use() }));
    g.world.interactables.push(...this.items);
  }

  /** Où l'on se tient à côté d'elle : à gauche, à droite, derrière, devant. */
  sides() {
    return [this.at(SIDE, 0.3), this.at(-SIDE, 0.3), this.at(0, -BACK), this.at(0, FRONT)];
  }

  /** Un point autour d'elle : x à sa gauche, z devant (m). */
  at(x, z) {
    const { spot } = this;
    const [s, c] = [Math.sin(spot.heading), Math.cos(spot.heading)];
    return { x: spot.x + x * c + z * s, z: spot.z - x * s + z * c };
  }

  /** Où elle descend en rentrant : face à la voiture, là où rien ne la cache ; null si la voiture n'a pas de place. */
  homeStart() {
    if (!this.spot) return null;
    const w = this.game.world;
    const look = { x: this.spot.x, z: this.spot.z };
    const isFree = (p) => !w.colliders.some((c) => c.hw && Math.abs(p.x - c.x) < c.hw + HER_ROOM && Math.abs(p.z - c.z) < c.hd + HER_ROOM);
    const spots = HOME_SPOTS.map(([x, z]) => this.at(x, z));
    const free = spots.filter(isFree);
    const p = clearest(w, free.length ? free : spots, (o) => this.homeView(o, look));
    return { ...p, look };
  }

  /** La caméra du jeu, derrière elle, quand elle regarde look depuis p. */
  homeView(p, look) {
    const { world } = this.game;
    const d = Math.hypot(look.x - p.x, look.z - p.z);
    const { back, high, eyes } = HOME_VIEW;
    const [x, z] = [p.x - ((look.x - p.x) / d) * back, p.z - ((look.z - p.z) / d) * back];
    return { eye: { x, y: world.heightAt(p.x, p.z) + high, z }, targets: [{ x: p.x, y: world.heightAt(p.x, p.z) + eyes, z: p.z }] };
  }

  /** Elle n'est plus là (voyage, ou un autre lieu). */
  leave() {
    const w = this.game.world;
    this.group?.removeFromParent();
    w.interactables = w.interactables.filter((i) => !this.items.includes(i));
    w.colliders = w.colliders.filter((c) => c !== this.collider);
    this.items = [];
    this.collider = null;
  }

  /** Cachée pendant l'embarquement (le vrai modèle prend sa place). */
  hide(on) {
    this.isHidden = on;
    if (this.group) this.group.visible = !on;
  }

  /** En pleine séance (une activité, un cheval en longe) : la voiture attend. */
  get isBusy() {
    const { activities, groundwork } = this.game;
    return !!(activities?.active || groundwork?.active);
  }

  use() {
    const g = this.game;
    if (this.isBusy) return;
    if (inTown(g.profile)) g.townTrip.goHome();
    else openTownInvite(g.ui);
  }

  /** Touchée du doigt : on va à côté, puis comme avec le bouton. */
  onTap(raycaster) {
    const g = this.game;
    if (this.isBusy || g.interiors.inside || !this.group?.parent || !this.group.visible) return false;
    const hit = raycaster.intersectObject(this.group, true)[0];
    if (!hit || isCovered(g, raycaster, hit.distance)) return false;
    const p = g.player.position;
    const near = this.sides().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    g.walkTo(new THREE.Vector3(near.x, 0, near.z), 0.8, () => this.use());
    return true;
  }
}
