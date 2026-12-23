// Les animaux à adopter, visibles dans les box du chenil du refuge : les mêmes individus que la liste du bureau
// (src/sim/shelter.js : espèce, race, robe, âge), couchés dans leur panier, assis ou debout, avec la petite vie de
// leur modèle (ils respirent, bougent la tête et la queue, changent de position). Pas des animaux du jeu : ni besoins,
// ni déplacements. On en touche un : sa fiche d'adoption s'ouvre, comme au bureau ; adopté, il quitte son box. Les
// grands attendent dehors : un panneau le dit dans l'accueil. Rien n'est construit, dessiné ni animé tant qu'on n'est
// pas dans le refuge.
// L'animalerie s'en sert aussi (ShopPets) : quelques petits vraiment à vendre, dans l'enclos au milieu du magasin ; on
// en touche un : le menu du comptoir s'ouvre, déjà réglé sur lui.

import * as THREE from 'three';

import { L, t } from '../i18n.js';
import { growthScale, stageLook } from '../sim/animal.js';
import { KENNEL_BOXES, shelterResidents, shopResidents } from '../sim/shelter.js';
import { SPECIES } from '../sim/species.js';
import { reducedMotion } from '../ui/dom.js';
import { bakeCoat } from './coatBake.js';
import { gfx } from './gfx.js';
import { buildAnimalModel, disposeModel } from './models/animalModel.js';
import { KENNEL_BED } from './models/careInteriors.js';
import { BED_TOP } from './models/petFurniture.js';
import { SHOP_PEN } from './models/shopInteriors.js';
import { signTexture } from './textures.js';

const REFUGE = 'refuge';
// Repère du refuge (src/game/models/careInteriors.js) : le chenil va de x = -4,38 à 4,38, ses box de z = -3,38 à -2.
const KENNEL = { x0: -4.38, x1: 4.38, floor: 0.14, aisle: -1.45 };
// Où se tient l'animal dans son box, à partir du milieu du box : dans le panier (place 0), près de la gamelle (place 1).
const SLOT_AT = [{ dx: KENNEL_BED.dx, y: BED_TOP * KENNEL_BED.scale, z: KENNEL_BED.z }, { dx: 0.5, y: 0, z: -2.9 }];
// Le panneau des grands : sur la cloison du chenil, côté accueil, sous la coupe des murs.
const SIGN = { x: -3.68, y: 0.98, z: -0.48, w: 1.36, h: 0.34, bg: '#2f5a46' };
const SIGN_STAND = { lx: -2.9, lz: 0.5 };
// Il change de position de temps en temps (secondes), jamais tous ensemble.
const RESTLESS = { every: 14, spread: 9 };
// Les autres postures qu'un animal prend dans son box, selon celle du départ.
const OTHER_POSE = { lie: 'sit', sit: 'lie', stand: 'sit', curl: 'sit', crouch: 'sit', sleep: 'crouch' };
const AT_DOOR = 3; // m
const ARRIVAL_GAP = 0.3; // s entre deux animaux qu'on prépare (chacun prend un moment à construire)
const LOOK_REACH = 3.2; // m : il regarde le joueur qui s'approche
const PLAYER_HEAD = 1.3; // m : la hauteur du visage qu'il regarde

const boxCenter = (box) => KENNEL.x0 + ((box + 0.5) * (KENNEL.x1 - KENNEL.x0)) / KENNEL_BOXES;

export class ShelterPets {
  constructor(game, place = REFUGE) {
    this.game = game;
    this.place = place; // le bâtiment où ils sont
    this.group = null;
    this.pets = new Map(); // adoptKey → { animal, model, holder, spot, pose, seed, state }
    this.sign = null;
    this.key = '';
    this.time = 0;
    this.arrival = 0;
    this.head = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    // (carte graphique reprise au jeu puis rendue : les robes cuites sont perdues, on les refait)
    game.renderer?.domElement?.addEventListener?.('webglcontextrestored', () => this.clear());
  }

  /** Avant de reconstruire le lieu, ou en quittant la partie : plus rien dans les box. */
  clear() {
    for (const key of [...this.pets.keys()]) this.remove(key);
    this.setSign(false);
    this.group?.removeFromParent();
    this.group = null;
    this.key = '';
  }

  /** Le refuge de ce lieu (à la maison seulement : ailleurs, l'élevage reste fermé). */
  get building() {
    return this.game.world.interiors?.[this.place] ?? null;
  }

  /** Les animaux visibles dans les box (pour les tests et les captures). */
  shown() {
    return [...this.pets.values()].map((p) => p.animal);
  }

  /**
   * On touche un pensionnaire (à travers les barreaux de son box : ils sont devant lui) : on va devant le box et sa
   * fiche s'ouvre. Renvoie vrai si le toucher est pris.
   */
  onTap(raycaster) {
    if (!this.group?.visible || !this.pets.size) return false;
    const hit = raycaster.intersectObjects([...this.pets.values()].map((p) => p.holder), true)[0];
    const spot = hit?.object.userData.spot;
    if (!spot) return false;
    this.game.walkTo(new THREE.Vector3(spot.x, 0, spot.z), spot.radius, () => spot.run());
    return true;
  }

  /** Une image : seulement dans le refuge. inside : le bâtiment où est le joueur (Interiors.inside). */
  update(dt, inside) {
    const b = this.building;
    const isIn = !!b && inside === this.place;
    if (this.group) this.group.visible = isIn;
    if (!b || (!isIn && !this.isAtDoor(b))) return; // (devant la porte, on les prépare : ils sont là quand on entre)
    if (!this.group) {
      this.group = new THREE.Group();
      b.model.detail.add(this.group);
    }
    this.group.visible = isIn;
    this.arrival -= dt;
    if (this.arrival <= 0) this.sync(b);
    if (!isIn || reducedMotion()) return;
    this.time += dt;
    const head = this.head.copy(this.game.player.position).setY(this.game.player.position.y + PLAYER_HEAD);
    for (const pet of this.pets.values()) this.animate(pet, dt, head);
  }

  /** Le joueur est-il tout près de la porte du bâtiment ? */
  isAtDoor(b) {
    const p = this.game.player.position;
    return Math.hypot(p.x - b.x - (b.s * b.d) / 2, p.z - b.z - (b.c * b.d) / 2) < AT_DOOR;
  }

  /** Les box suivent la liste du jour : un animal adopté s'en va, un nouveau jour amène les suivants (un par image). */
  sync(b) {
    const g = this.game;
    const p = g.profile;
    const key = `${p.place}|${g.day}|${p.adoptedKeys.length}|${p.animals.length}|${p.farmKinds?.join() ?? ''}`;
    if (key === this.key) return;
    const { pets, outside } = this.residents(p);
    const wanted = new Map(pets.map((x) => [x.animal.adoptKey, x]));
    for (const k of [...this.pets.keys()]) if (!wanted.has(k)) this.remove(k);
    this.setSign(outside.length > 0, b);
    const missing = pets.find((x) => !this.pets.has(x.animal.adoptKey));
    if (missing) {
      this.add(b, missing);
      this.arrival = ARRIVAL_GAP;
    }
    else this.key = key; // (tout le monde est là)
  }

  /** Qui est là aujourd'hui : { pets, outside (les grands, qui attendent dehors) }. */
  residents(p) {
    return shelterResidents({ placeId: p.place, day: this.game.day, adoptedKeys: p.adoptedKeys, isHome: this.game.isHome });
  }

  /** Où il se tient (repère du bâtiment), d'où on le regarde, et ce qu'on fait en le touchant. */
  spotOf({ animal, box, slot }) {
    const at = SLOT_AT[slot];
    const x = boxCenter(box);
    return {
      at: [x + at.dx, KENNEL.floor + at.y, at.z], stand: [x, KENNEL.aisle], id: `shelter_${animal.adoptKey}`, icon: '🐾',
      label: () => t('sh_adopt', { name: animal.name }), run: () => this.game.ui.openAdoptionCard(animal),
    };
  }

  add(b, resident) {
    const { animal, pose, turn } = resident;
    const model = buildAnimalModel(animal.species, stageLook(animal), animal.breed);
    model.staticPose?.(pose);
    // (sans les couches de poil des gros plans : quatre petits de près coûtaient plus cher que toute la pièce)
    model.lodHold = true;
    model.setLod?.(gfx.quality === 'high' ? 0 : 1, false);
    const holder = new THREE.Group();
    holder.add(model.root);
    holder.scale.setScalar(animal.look.scale * growthScale(animal));
    const { at, stand, ...what } = this.spotOf(resident);
    holder.position.set(...at);
    holder.rotation.y = turn; // (0 : il regarde le couloir)
    this.group.add(holder);
    const p = this.game.interiors.toWorld(b, ...stand);
    const spot = this.game.interiors.addSpot({ ...what, building: this.place, x: p.x, z: p.z, radius: 0.9 }, holder);
    const unbake = bakeCoat(this.game, model, holder);
    this.pets.set(animal.adoptKey, { animal, model, holder, spot, unbake, pose, seed: (at[0] + at[2]) * 1.7, state: {} });
  }

  remove(key) {
    const pet = this.pets.get(key);
    if (!pet) return;
    this.game.interiors.removeSpot(pet.spot);
    pet.holder.removeFromParent();
    pet.unbake();
    pet.model.dispose?.();
    disposeModel(pet.model.root);
    this.pets.delete(key);
  }

  /** Le panneau « Les grands : dehors, au pré » ; on le touche : la liste du bureau. */
  setSign(isShown, b = null) {
    if (isShown === !!this.sign) return;
    if (!isShown) {
      this.game.interiors.removeSpot(this.sign.userData.spot);
      this.sign.removeFromParent();
      this.sign.geometry.dispose();
      this.sign.material.map.dispose();
      this.sign.material.dispose();
      this.sign = null;
      return;
    }
    const material = new THREE.MeshStandardMaterial({ map: signTexture(t('sh_outside'), SIGN.bg), roughness: 0.7 });
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.w, SIGN.h), material);
    this.sign.position.set(SIGN.x, SIGN.y, SIGN.z);
    this.group.add(this.sign);
    const stand = this.game.interiors.toWorld(b, SIGN_STAND.lx, SIGN_STAND.lz);
    this.game.interiors.addSpot({
      id: 'shelter_outside', building: REFUGE, x: stand.x, z: stand.z, icon: '🐾', radius: 0.9,
      label: () => t('sh_outside'), run: () => this.game.ui.openAdoption(),
    }, this.sign);
  }

  /** La petite vie d'un pensionnaire : l'animation de repos de son modèle, une autre position par moments, un regard. */
  animate(pet, dt, head) {
    const anim = pet.model.anim;
    if (!anim?.update) return;
    const isRestless = Math.sin((this.time / RESTLESS.every) * Math.PI * 2 + pet.seed * RESTLESS.spread) > 0.6;
    const near = pet.holder.getWorldPosition(this.tmp).distanceTo(head) < LOOK_REACH;
    const st = pet.state;
    Object.assign(st, {
      v: 0, moving: false, sleeping: false, sad: false, size: pet.holder.scale.x, action: null, fat: 1,
      posture: isRestless ? OTHER_POSE[pet.pose] ?? pet.pose : pet.pose,
      happy: near ? 1 : 0.25,
      look: near ? pet.holder.worldToLocal(this.tmp.copy(head)) : null, // (dans son repère : devant lui, z > 0)
    });
    anim.update(dt, st);
  }
}

/** Les petits à vendre, dans l'enclos de l'animalerie : ceux du jour (shopResidents), avec leur race, leur robe et leur âge. */
export class ShopPets extends ShelterPets {
  constructor(game) {
    super(game, 'petshop');
  }

  residents(p) {
    return { pets: shopResidents({ placeId: p.place, day: this.game.day, owned: p.animals, isHome: this.game.isHome }), outside: [] };
  }

  spotOf({ animal, choice, place }) {
    const at = SHOP_PEN.places[place];
    return {
      at, stand: [at[0], SHOP_PEN.stand], id: `shop_${animal.adoptKey}`, icon: '🛒',
      label: () => t('int_spot_shopPet', { breed: L(SPECIES[choice.species].breeds.find((b) => b.id === choice.breed).name) }),
      run: () => this.game.ui.openShop(choice),
    };
  }
}
