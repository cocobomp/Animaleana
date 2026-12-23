// 🏘️ La petite ville : ce qui se passe quand on y est (game.town). On y arrive avec ses animaux, on s'y promène comme à
// la ferme (même caméra, mêmes boutons), on entre dans les boutiques, on rentre avec la voiture. Règles : src/sim/town.js.

import * as THREE from 'three';

import { arriveInTown, chosenPets, comeHome, inTown } from '../../sim/town.js';
import { t } from '../../i18n.js';
import { onPaving, TOWN_CAR, TOWN_START } from './townPlaces.js';

const DOOR_REACH = 1.2; // (m)
const CAR_REACH = 2.6; // (m) : à côté de la voiture
const PET_GAP = 0.9; // (m) : ses animaux en rang à côté d'elle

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
  }

  /** En ville en ce moment ? */
  get active() {
    return inTown(this.game.profile);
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
    this.lineUp(ids, TOWN_START);
    g.loadPlace(g.profile.place);
    standAt(g, TOWN_START);
    this.openDoors();
    g.save();
  }

  /** Le retour à la ferme : tout le monde descend. */
  leave() {
    const g = this.game;
    if (!this.active) return;
    const ids = g.animalsHere().map((a) => a.id);
    comeHome(g.profile);
    this.lineUp(ids, HOME_START);
    g.loadPlace(g.profile.place);
    standAt(g, HOME_START);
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

  /** Les portes et la voiture : le bouton d'action quand on est à côté. */
  openDoors() {
    const w = this.game.world;
    const market = w.interiors.petmarket;
    const door = this.game.interiors.toWorld(market, 0, market.d / 2 + 1.4);
    w.interactables.push(
      { kind: 'act', id: 'petmarket', x: door.x, z: door.z, icon: '🛍️', label: () => t('town_enterMarket'), run: () => this.enter('petmarket') },
      { kind: 'act', id: 'car', x: TOWN_CAR.x - CAR_REACH, z: TOWN_CAR.z, icon: '🚗', label: () => t('town_home'), run: () => this.leave() },
    );
  }

  /** Entre dans un bâtiment de la ville (son bouton, ou un toucher sur sa façade). */
  enter(id) {
    this.game.interiors.enter(id);
  }

  /** Touche la façade d'un bâtiment : on va à sa porte et on entre. */
  onTapBuilding(id) {
    const g = this.game;
    const b = g.world.interiors[id];
    const door = g.interiors.toWorld(b, 0, b.d / 2 + 1.4);
    g.walkTo(new THREE.Vector3(door.x, 0, door.z), DOOR_REACH, () => this.enter(id));
  }
}

// Où l'on descend de voiture à la ferme.
const HOME_START = { x: 0, z: -6, look: { x: 0, z: -20 } };
