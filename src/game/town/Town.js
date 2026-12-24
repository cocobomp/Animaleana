// 🏘️ La petite ville : ce qui se passe quand on y est (game.town). On y arrive avec ses animaux, on s'y promène comme à
// la ferme (même caméra, mêmes boutons), on entre dans les boutiques, on rentre avec la voiture. Règles : src/sim/town.js.

import * as THREE from 'three';

import { arriveInTown, chosenPets, comeHome, inTown, townState } from '../../sim/town.js';
import { t } from '../../i18n.js';
import { openTackShop } from '../../ui/tack.js';
import { CatPack } from './CatPack.js';
import { DogPark } from './DogPark.js';
import { TownFolk } from './TownFolk.js';
import { DOG_PARK, onPaving, TOWN_START } from './townPlaces.js';
import { treeCrowns } from './treeCrowns.js';

const DOOR_REACH = 1.2; // (m)
const DOOR_OUT = 1.4; // (m) : devant la porte
const PARK_DOOR = 0.8; // (m) : devant le portillon du parc à chiens
const FOCUS_REACH = 2.6; // (m) : les portes et la voiture passent avant ses animaux
const PET_GAP = 0.9; // (m) : ses animaux en rang à côté d'elle
const STROLL = 0.3; // (m/s)
const STILL = 0.7; // (s) : arrêtée, les noms de ses animaux reviennent
const HALO = 0.62; // (opacité des halos des réverbères, en pleine nuit)
const FLAG = { near: 9, height: 4.6, color: 0xffc34d }; // la flèche de la première visite
// Où l'on descend à la ferme, si la voiture n'a pas de place dans la cour.
const HOME_START = { x: 0, z: -6, look: { x: 0, z: -20 } };
// Au pied, à plusieurs : à gauche, à droite, puis derrière. calm : moins distraits que dans la cour.
const HEELS = [{ left: 0.72, fwd: 0.3 }, { left: -0.72, fwd: 0.3 }, { left: 1.15, fwd: -0.45 }, { left: -1.15, fwd: -0.45 }].map((h) => ({ ...h, calm: 0.72 }));

/** Place la joueuse en (x, z), tournée vers look, la caméra derrière elle. */
function standAt(game, { x, z, look }) {
  const heading = Math.atan2(look.x - x, look.z - z);
  game.player.spawn(x, z);
  game.player.heading = heading;
  game.player.root.rotation.y = heading;
  game.rig.yaw = heading;
  game.rig.reset();
}

export class Town {
  constructor(game) {
    this.game = game;
    this.worldGroup = null; // (le décor où les portes sont posées)
    this.isFirstVisit = false;
    this.folk = null; // les passants
    this.pack = null; // le sac à dos des chats
    this.park = null; // le petit parc à chiens
    this.crowns = null; // les arbres que la caméra évite
    this.stillFor = 0; // (s) : arrêtée depuis
  }

  /** En ville en ce moment ? */
  get active() {
    return inTown(this.game.profile);
  }

  /** Ce qui se fait à la ferme (séances, chantier) : pas en ville. Vrai si on y est (elle est prévenue). */
  refuses() {
    if (this.active) this.game.ui.toast(t('town_atFarm'), 3500);
    return this.active;
  }

  /** Le bruit des pas : la pierre des pavés, l'herbe autour. */
  surface({ x, z }) {
    return onPaving(x, z) ? 'stone' : 'grass';
  }

  /** L'arrivée en ville avec ces animaux (ids). */
  arrive(ids = chosenPets(this.game.profile)) {
    const g = this.game;
    if (!g.profile || this.active) return;
    arriveInTown(g.profile, ids);
    this.isFirstVisit = townState(g.profile).trips === 1;
    this.lineUp(ids, TOWN_START);
    g.loadPlace(g.profile.place);
    standAt(g, TOWN_START);
    this.settle();
    g.save();
  }

  /** Le retour à la ferme : tout le monde descend, à côté de la voiture. */
  leave() {
    const g = this.game;
    if (!this.active) return;
    const ids = g.animalsHere().map((a) => a.id);
    comeHome(g.profile);
    this.lineUp(ids, HOME_START);
    g.loadPlace(g.profile.place);
    this.settle();
    const start = g.farmCar.homeStart() ?? HOME_START;
    standAt(g, start);
    this.lineUp(ids, start);
    for (const id of ids) {
      const e = g.entities.get(id);
      if (e) e.position.set(e.data.pos[0], g.world.heightAt(...e.data.pos), e.data.pos[1]);
    }
    g.save();
  }

  /** Ses animaux en rang à côté d'elle (leur place à l'arrivée). */
  lineUp(ids, { x, z }) {
    ids.forEach((id, i) => {
      const a = this.game.profile.animals.find((o) => o.id === id);
      const side = i % 2 ? 1 : -1;
      if (a) a.pos = [x + side * PET_GAP * (1 + Math.floor(i / 2)), z + 0.4];
    });
  }

  // ---------------------------------------------------------------- le décor qui vit

  /** Les chiens qui ne sont pas à elle : ceux des passants, le copain du parc. */
  otherDogs() {
    return [...(this.folk?.people ?? []).map((w) => w.dog?.e), this.park?.friend].filter(Boolean);
  }

  /** Un décor tout neuf (arrivée, langue changée) : les portes, la place de chacun, les passants. */
  settle() {
    const g = this.game;
    this.clear();
    this.worldGroup = g.world.group;
    document.body.classList.toggle('in-town', this.active);
    if (!this.active) return;
    this.crowns = treeCrowns(g.season);
    const dogs = [...g.entities.values()].filter((e) => e.data.species === 'dog');
    dogs.forEach((e, i) => { e.heelSlot = HEELS[i % HEELS.length]; });
    this.park = new DogPark(g, dogs);
    this.openDoors();
    const cats = [...g.entities.values()].filter((e) => e.data.species === 'cat');
    if (cats.length) this.pack = new CatPack(g, cats);
    this.folk = new TownFolk(g);
    if (this.isFirstVisit) this.pointToMarket();
  }

  /** Les passants et le sac à dos s'en vont. */
  clear() {
    this.hideNames(false);
    this.folk?.dispose();
    this.pack?.dispose();
    this.park?.dispose();
    this.folk = null;
    this.pack = null;
    this.park = null;
    this.crowns = null;
    if (this.game.rig) this.game.rig.occluders = null;
  }

  /** Les portes : le bouton d'action quand on est devant. */
  openDoors() {
    const w = this.game.world;
    const door = this.doorOf('petmarket');
    w.interactables.push({ kind: 'act', id: 'petmarket', x: door.x, z: door.z, icon: '🛍️', label: () => t('town_enterMarket'), run: () => this.enter('petmarket') });
    const { tack } = w.town;
    if (this.park.dogs.length) w.interactables.push(this.parkButton());
    if (tack) w.interactables.push({ kind: 'act', id: 'tack', x: tack.x + tack.face * DOOR_OUT, z: tack.z, icon: '🏇', label: () => t('town_enterTack'), run: () => openTackShop(this.game.ui) });
  }

  /** Lâcher les chiens au parc, puis les rappeler : un autre id, le bouton change de mots. */
  parkButton() {
    const { park } = this;
    return {
      kind: 'act', x: DOG_PARK.gate, z: DOG_PARK.z0 - PARK_DOOR, icon: '🎾',
      get id() { return park.isPlaying ? 'park-back' : 'park-go'; },
      label: () => t(park.isPlaying ? 'town_parkBack' : 'town_parkGo'),
      run: () => park.toggle(),
    };
  }

  doorOf(id) {
    const b = this.game.world.interiors[id];
    return this.game.interiors.toWorld(b, 0, b.d / 2 + DOOR_OUT);
  }

  /** La première fois : une flèche douce au-dessus de l'animalerie. */
  pointToMarket() {
    this.game.marker.show(this.doorOf('petmarket'), { hideNear: FLAG.near, height: FLAG.height, color: FLAG.color, isRingBehind: true });
  }

  update(dt) {
    const g = this.game;
    if (g.world.group !== this.worldGroup) this.settle();
    if (!this.active) return;
    const { water, halos } = g.world.town;
    water.update(dt);
    const night = 1 - (g.dayLight ?? 1);
    halos.visible = night > 0.03;
    halos.material.uniforms.uOpacity.value = night * HALO;
    if (this.isFirstVisit && g.interiors.inside) this.foundShop();
    this.pack?.update(dt);
    this.park.update(dt);
    g.rig.occluders = g.interiors.inside ? null : this.crowns;
    this.stillFor = g.player.speed > STROLL ? 0 : this.stillFor + dt;
    const isBusy = this.stillFor < STILL || g.interiors.inside === 'petmarket' || !!this.focusNear(g.player.position);
    this.hideNames(isBusy);
    this.folk.show(!g.interiors.inside);
    this.folk.update(dt);
  }

  // ---------------------------------------------------------------- portes et boutons

  /**
   * Quand elle marche, au magasin, devant la voiture ou une porte, les noms de ses animaux s'effacent, et le bouton
   * « S'occuper de… » avec eux (Game.updateFocus) : on voit la ville, le doigt touche ce qu'elle regarde.
   */
  hideNames(on) {
    for (const e of this.game.entities.values()) e.isNameless = on;
  }

  /** Le bouton d'action : une porte ou la voiture, avant ses animaux (ils sont toujours à côté d'elle). */
  focusNear({ x, z }) {
    if (!this.active || this.game.interiors.inside) return null;
    let best = null;
    let bestD = FOCUS_REACH;
    for (const it of this.game.world.interactables) {
      const d = Math.hypot(it.x - x, it.z - z);
      if (it.kind === 'act' && d < bestD) [best, bestD] = [it, d];
    }
    return best;
  }

  /** Entre dans un bâtiment de la ville (son bouton, ou un toucher sur sa façade). */
  enter(id) {
    this.foundShop();
    this.game.interiors.enter(id);
  }

  /** Elle a trouvé une boutique : la flèche de la première visite s'en va. */
  foundShop() {
    this.isFirstVisit = false;
    this.game.marker.hide();
  }

  /** Touche la façade d'un bâtiment : on va à sa porte et on entre. */
  onTapBuilding(id) {
    const door = this.doorOf(id);
    this.game.walkTo(new THREE.Vector3(door.x, 0, door.z), DOOR_REACH, () => this.enter(id));
  }

  /** Touche la sellerie, un passant… Vrai si le toucher est pris. */
  onTap(raycaster) {
    if (!this.active || this.game.interiors.inside) return false;
    return this.folk.onTap(raycaster) || this.tapTack(raycaster);
  }

  /** La sellerie : sa façade est dans le maillage de la rue, on regarde où tombe le doigt. */
  tapTack(raycaster) {
    const { tack } = this.game.world.town;
    if (!tack) return false;
    const box = new THREE.Box3(new THREE.Vector3(tack.x - 0.6, 0, tack.z - tack.w / 2), new THREE.Vector3(tack.x + 0.6, 4.2, tack.z + tack.w / 2));
    if (!raycaster.ray.intersectsBox(box)) return false;
    this.game.walkTo(new THREE.Vector3(tack.x + tack.face * DOOR_OUT, 0, tack.z), DOOR_REACH, () => openTackShop(this.game.ui));
    return true;
  }
}
