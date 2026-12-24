// 🎾 Les jouets achetés vivent à la maison : les derniers traînent dans la cour, devant la maison des animaux, les autres
// sont dedans, sur le tapis ; la gamelle à son nom attend à côté de son panier. De temps en temps, un chien, un chat ou
// un lapin libre va jouer tout seul avec un jouet de la cour (petToyPlay.js), puis reprend sa vie.

import { bedRoom } from '../sim/petBedRoom.js';
import { bowlOf } from '../sim/petBowls.js';
import { PET_TOYS, ownedToys, playedAlone } from '../sim/petToys.js';
import { contactShadows } from './contactShadows.js';
import { INSIDE_LAYER } from './insideView.js';
import { disposeBowl, petBowlModel } from './models/petBowlModels.js';
import { PaintedSet } from './models/paintedSet.js';
import { addToy, disposeToy, petToyModel, toyFoot } from './models/petToyModels.js';
import { ToyPlay } from './petToyPlay.js';
import { LOW, SPREAD, SoftShadow } from './softShadow.js';

const CHECK_EVERY = 0.6; // (s)
const YARD_SPOTS = [[-2.3, 1.9], [2.5, 2.5], [0.4, 4], [-3.6, 3.6]]; // (depuis la porte de la maison des animaux)
const IN_YARD = 3;
const ONLY_INSIDE = ['catTree', 'featherWand'];
const RUG_SPOTS = [[0.42, 0.62], [-0.62, 0.92], [1.02, 0.12], [-0.12, 1.5], [1.55, 1.15], [-1.35, 0.35]];
const TREE_PLACES = [[2.15, -1.75], [2.35, 1.05], [-3.2, 0.4]];
const FLOOR = 0.14;
const RUG_TOP = FLOOR + 0.012;
const SEE = 42; // (m) : plus loin, les jouets de la cour ne se dessinent pas
const INVITE = { reach: 16, chance: 0.22, energy: 40, rest: 25 }; // (rest : s entre deux jeux dans la cour)
const BOWL = { gap: 0.27, side: 0.24, next: 0.3 }; // (m devant le panier ; décalée ; la suivante à côté)

/** Libre à (x, z) sur r mètres ? */
const isFree = (colliders, x, z, r) => !colliders.some((c) => Math.abs(x - c.x) < (c.hw ?? c.r ?? 0) + r && Math.abs(z - c.z) < (c.hd ?? c.r ?? 0) + r);

export class PetToys {
  constructor(game) {
    this.game = game;
    this.yard = []; // { id, mesh, spot, shadow }
    this.inside = null;
    this.insideShadows = null;
    this.bowls = [];
    this.play = null;
    this.wait = 0;
    this.rest = 8;
    this.key = '';
  }

  get house() {
    return this.game.world.interiors?.pethouse ?? null;
  }

  /** Ce qu'il y a à montrer : les jouets, les gamelles, et qui dort où (les paniers bougent, les jouets s'écartent). */
  stateKey(house) {
    const { profile, interiors } = this.game;
    const toys = ownedToys(profile).map((x) => `${x.id}:${x.color}`).join('|');
    const bowls = this.bowlOwners().map((a) => `${a.id}:${a.bowl.model}:${a.bowl.color}:${a.name}`).join('|');
    return `${house.x},${house.z}/${toys}/${bowls}/${interiors.petRoom?.key ?? ''}`;
  }

  bowlOwners() {
    return this.game.animalsHere().filter((a) => bowlOf(a) && this.game.interiors.petRoom?.spots.has(a.id));
  }

  update(dt) {
    const { house } = this;
    if (!house) {
      if (this.key) this.clear();
      return;
    }
    this.wait -= dt;
    this.rest -= dt;
    if (this.wait <= 0 && !this.play) {
      this.wait = CHECK_EVERY;
      const key = this.stateKey(house);
      if (key !== this.key) this.rebuild(house, key);
      this.cull(house);
    }
    if (!this.play) return;
    if (this.isInterrupted()) this.endPlay();
    else this.play.update(dt);
  }

  cull(house) {
    const p = this.game.player.position;
    const isNear = Math.hypot(p.x - house.x, p.z - house.z) < SEE;
    for (const { mesh, shadow } of this.yard) mesh.visible = shadow.mesh.visible = isNear;
  }

  // ------------------------------------------------------------------ les poser

  rebuild(house, key) {
    this.clear();
    this.key = key;
    const toys = ownedToys(this.game.profile).reverse(); // (le dernier acheté d'abord)
    const outside = toys.filter((x) => !ONLY_INSIDE.includes(x.id)).slice(0, IN_YARD);
    this.fillYard(house, outside);
    this.fillRoom(house, toys.filter((x) => !outside.includes(x)));
    this.setBowls(house);
  }

  fillYard(house, toys) {
    const { world } = this.game;
    const door = { x: house.x, z: house.z + house.d / 2 };
    const spots = YARD_SPOTS.map(([x, z]) => ({ x: door.x + x, z: door.z + z })).filter((s) => isFree(world.colliders, s.x, s.z, 0.35));
    toys.slice(0, spots.length).forEach(({ id, color }, i) => {
      const mesh = petToyModel(id, color);
      const spot = { ...spots[i], turn: i * 2.1 + 0.4 };
      mesh.position.set(spot.x, world.heightAt(spot.x, spot.z), spot.z);
      mesh.rotation.y = spot.turn;
      world.group.add(mesh);
      const shadow = new SoftShadow(world.group, { size: toyFoot(id) });
      shadow.follow(mesh.position, { turn: spot.turn });
      this.yard.push({ id, mesh, spot, shadow });
    });
  }

  /** Sur le tapis de la maison des animaux, là où il n'y a pas de panier : tout dans un seul maillage. */
  fillRoom(house, toys) {
    if (!toys.length) return;
    const taken = this.game.interiors.petRoom?.colliders ?? [];
    const isOpen = (r) => ([lx, lz]) => isFree(taken, house.x + lx, house.z + lz, r);
    const rug = RUG_SPOTS.filter(isOpen(0.16));
    const trees = TREE_PLACES.filter(isOpen(0.34));
    const set = new PaintedSet();
    const shadows = [];
    let n = 0;
    for (const { id, color } of toys) {
      const spot = id === 'catTree' ? trees[0] : rug.shift();
      if (!spot) continue;
      n += 1;
      const up = id === 'featherWand' ? 0.004 : 0;
      addToy(set, id, { color, at: [spot[0], RUG_TOP + up, spot[1]], turn: id === 'catTree' ? -0.5 : n * 1.9 });
      shadows.push({ x: spot[0], z: spot[1], radius: Math.min(...toyFoot(id)) * SPREAD });
    }
    if (!n) return;
    this.inside = set.build({ roughness: 0.7 });
    this.insideShadows = contactShadows(shadows, () => RUG_TOP, LOW);
    this.addTo(house, this.inside);
    this.addTo(house, this.insideShadows);
  }

  /** Dans la maison des animaux (et tout de suite visible si on y est déjà). */
  addTo(house, object) {
    if (this.game.interiors.inside === 'pethouse') object.traverse((o) => o.layers.enable(INSIDE_LAYER));
    (house.model.detail ?? house.model.group).add(object);
  }

  /** Sa gamelle à son nom, devant son panier. */
  setBowls(house) {
    const owners = this.bowlOwners();
    if (!owners.length) return;
    for (const nest of bedRoom(this.game.interiors.petRoom.sleepers())) {
      nest.group.filter((a) => owners.includes(a)).slice(0, 2).forEach((a, i) => this.setBowl(house, nest, { a, i }));
    }
  }

  setBowl(house, { lx, lz, w, d, turn }, { a, i }) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [x, z] = [w * BOWL.side - i * BOWL.next, d / 2 + BOWL.gap];
    const bowl = petBowlModel({ ...bowlOf(a), name: a.name });
    bowl.position.set(lx + x * c + z * s, FLOOR + 0.003, lz - x * s + z * c);
    bowl.rotation.y = turn;
    this.addTo(house, bowl);
    this.bowls.push(bowl);
  }

  clear() {
    this.endPlay();
    for (const { mesh, shadow } of this.yard) {
      disposeToy(mesh);
      shadow.dispose();
    }
    for (const part of [this.inside, this.insideShadows]) if (part) disposeToy(part);
    this.insideShadows?.dispose();
    for (const bowl of this.bowls) disposeBowl(bowl);
    this.yard = [];
    this.bowls = [];
    this.inside = null;
    this.insideShadows = null;
    this.key = '';
  }

  // ------------------------------------------------------------------ jouer tout seul

  /** Un animal libre cherche quoi faire (AnimalEntity.decide) : vrai s'il part jouer avec un jouet de la cour. */
  invite(e) {
    const d = e.data;
    if (this.play || this.rest > 0 || !this.yard.length || d.following || d.client || d.guest) return false;
    if (d.needs.energy < INVITE.energy || Math.random() > INVITE.chance) return false;
    const toy = this.yard.find((x) => PET_TOYS[x.id].species.includes(d.species)
      && Math.hypot(e.position.x - x.spot.x, e.position.z - x.spot.z) < INVITE.reach && x.mesh.visible);
    if (!toy) return false;
    this.start(e, toy);
    return true;
  }

  start(entity, { id, mesh, spot, shadow }) {
    const { world, player } = this.game;
    const turn = Math.atan2(player.position.x - spot.x, player.position.z - spot.z);
    this.play = new ToyPlay({
      entity, toy: mesh, id, stage: { x: spot.x, z: spot.z, turn }, heightAt: (x, z) => world.heightAt(x, z),
      isClumsy: entity.stage === 'baby', isSolo: true, shadow, onDone: () => { this.isOver = true; },
    });
    this.playing = { entity, mesh };
  }

  /** Il s'arrête de jouer dès qu'on a besoin de lui. */
  isInterrupted() {
    const { game } = this;
    const { entity } = this.playing;
    return this.isOver || !!game.ui.panel || !!game.ui.minigameOpen || entity.data.following || entity.inside || entity.ridden
      || game.entities.get(entity.data.id) !== entity;
  }

  endPlay() {
    if (!this.play) return;
    const { entity } = this.playing;
    this.play.stop();
    if (this.isOver) playedAlone(entity.data, this.game.profile.clock ?? 0);
    this.play = null;
    this.playing = null;
    this.isOver = false;
    this.rest = INVITE.rest;
  }
}
