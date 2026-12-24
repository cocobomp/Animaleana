// 🧺 La chambre de la maison des animaux : un panier pour chaque chien et chaque chat de la ferme, celui qu'on lui a
// choisi, à sa taille ; un grand pour une mère et ses petits (qui dort où : src/sim/petBedRoom.js). Les paniers sont
// refaits quand quelqu'un arrive, part, grandit ou change de panier ; ceux qui sont rentrés y dorment.

import { BED_SPECIES, bedOf } from '../sim/petBeds.js';
import { BED_RIM, bedRoom, lookingSpot, nestPlaces } from '../sim/petBedRoom.js';
import { buildPetBeds, disposePetBeds } from './models/petBedModels.js';

const CHECK_EVERY = 0.5; // (s : regarde si la chambre a changé)
const FLOOR = 0.14;
/** Où l'on se tient en entrant : tout près des paniers, ou à la porte quand il y en a jusqu'au milieu. */
const STAND_NEAR = 0.3;
const STAND_DOOR = [0, 1.4];
const MIDDLE = -0.3;
const SOFT = 0.05; // (on frôle le bord d'un panier sans s'arrêter)
const SIZE_STEP = 24; // (un petit qui grandit : un panier neuf tous les 4 cm)
/** Le milieu d'un chat en boule n'est pas le point où il se tient (repère du chat, taille 1). */
const CURLED = { x: -0.055, z: 0.06 };

const sizeKey = (v) => Math.round(v * SIZE_STEP);

export class PetBedRoom {
  constructor(game, building) {
    this.game = game;
    this.b = building;
    this.key = null;
    this.wait = 0;
    this.spots = new Map(); // animal → { lx, lz, y, turn } (repère du bâtiment)
    this.beds = []; // [{ group, model, w, d, lx, lz, turn, top }] : les paniers posés
    this.group = null;
    this.colliders = [];
  }

  /** Qui a son panier ici : les chiens et les chats de la ferme, et les autres bêtes rentrées pour la nuit. */
  sleepers() {
    const g = this.game;
    return g.animalsHere().filter((a) => (BED_SPECIES.includes(a.species) && !a.client && !a.guest) || g.entities.get(a.id)?.inside);
  }

  /** near : on voit la pièce (de loin, rien ne bouge). */
  update(dt, near) {
    this.wait -= dt;
    if (!near || this.wait > 0) return;
    this.wait = CHECK_EVERY;
    this.refresh();
  }

  /** Refait les paniers si quelque chose a changé. */
  refresh() {
    const nests = bedRoom(this.sleepers()).map((n) => ({ ...n, ...bedOf(n.group[0]) }));
    const key = nests.map((n) => `${n.group.map((a) => a.id).join('+')}:${n.model}:${n.color}:${sizeKey(n.w)}:${sizeKey(n.d)}`).join('|');
    if (key === this.key) return;
    this.clear();
    this.key = key;
    const { group, tops } = buildPetBeds(nests.map((n) => ({ ...n, at: [n.lx, FLOOR, n.lz] })));
    this.group = group;
    (this.b.model.detail ?? this.b.model.group).add(group);
    nests.forEach((n, i) => this.settle(n, tops[i], i));
    this.beds = nests.map((n, i) => ({ ...n, top: tops[i] }));
    const isFull = nests.some((n) => n.lz > MIDDLE && Math.abs(n.lx) < 2);
    if (this.b.model.stands) this.b.model.stands.hall = isFull ? STAND_DOOR : [lookingSpot(nests), STAND_NEAR];
    this.block(nests);
  }

  /** Le panier où dort cet animal. */
  bedFor(id) {
    return this.beds.find((n) => n.group.some((a) => a.id === id)) ?? null;
  }

  /** La place de chacun dans ce panier. */
  settle(nest, top, index) {
    const [c, s] = [Math.cos(nest.turn), Math.sin(nest.turn)];
    for (const p of nestPlaces(nest.group, nest, index)) {
      this.spots.set(p.id, { lx: nest.lx + p.x * c + p.z * s, lz: nest.lz - p.x * s + p.z * c, y: top, turn: nest.turn + p.turn });
    }
  }

  /** On ne marche pas dans les paniers. */
  block(nests) {
    const { b } = this;
    const sideways = Math.abs(b.s) > 0.5;
    this.colliders = nests.map((n) => {
      const across = Math.abs(Math.sin(n.turn)) > 0.5 !== sideways;
      const [hw, hd] = [n.w / 2 + BED_RIM - SOFT, n.d / 2 + BED_RIM - SOFT];
      return { x: b.x + n.lx * b.c + n.lz * b.s, z: b.z - n.lx * b.s + n.lz * b.c, hw: across ? hd : hw, hd: across ? hw : hd, room: b.id };
    });
    this.game.world.colliders.push(...this.colliders);
  }

  /** Couche ceux qui sont rentrés (visibles seulement quand on est dans la pièce : de dehors, le toit les cache). */
  place(entities, floorY, visible) {
    const { b } = this;
    for (const e of entities) {
      if (!e.inside) continue;
      const spot = this.spots.get(e.data.id);
      e.root.visible = visible && !!spot;
      if (!spot) continue;
      e.heading = b.rot + spot.turn;
      const k = e.data.species === 'cat' ? e.scale : 0;
      const [dx, dz] = [CURLED.x * k, CURLED.z * k];
      const [c, s] = [Math.cos(e.heading), Math.sin(e.heading)];
      e.root.position.set(
        b.x + spot.lx * b.c + spot.lz * b.s - (dx * c + dz * s),
        floorY + spot.y,
        b.z - spot.lx * b.s + spot.lz * b.c - (dz * c - dx * s),
      );
      e.root.rotation.y = e.heading;
    }
  }

  clear() {
    if (this.group) disposePetBeds(this.group);
    this.group = null;
    this.beds = [];
    this.spots.clear();
    const { world } = this.game;
    if (this.colliders.length) world.colliders = world.colliders.filter((c) => !this.colliders.includes(c));
    this.colliders = [];
    this.key = null;
  }
}

/** Le panier du salon : celui d'un de tes animaux (sinon l'osier d'avant), plus grand avec l'amélioration. */
export function homeBasket(game, basket, isBigger) {
  const pet = game.animalsHere().find((a) => BED_SPECIES.includes(a.species) && !a.client && !a.guest);
  const bed = pet ? bedOf(pet) : { model: 'wicker', color: 'grey' };
  const size = isBigger ? { w: 0.95, d: 0.78 } : { w: 0.8, d: 0.66 };
  const key = `${bed.model}:${bed.color}:${size.w}`;
  if (basket.userData.key === key) return;
  basket.userData.key = key;
  for (const old of [...basket.children]) disposePetBeds(old);
  basket.add(buildPetBeds([{ ...bed, ...size }]).group);
}
