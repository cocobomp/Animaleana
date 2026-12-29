// Bâtiments où l'on entre (écurie, maison et sellerie) : construction dans le monde, murs et navigation
// par les portes, toit qui disparaît quand on est dedans, coins où l'on fait les corvées,
// box des chevaux, et lien avec la propreté / l'usure (src/sim/facilities.js).

import * as THREE from 'three';
import { stableModel, stableRooms, stableHall, stableWidth, STABLE_D } from './models/stableInterior.js';
import { stableRect } from '../sim/facilities.js'; // l'écurie se rallonge (vue construction)
import { setStableExt as placeTackRoom, TACKROOM } from './farmLayout.js';
import { houseModel, houseRooms, HOUSE_HALL, HOUSE_W, HOUSE_D } from './models/houseInterior.js';
import { plateTexture } from './models/interiorKit.js';
// Sellerie où l'on entre : objets exposés, étiquettes de prix, comptoir (src/game/models/tackRoomInterior.js).
import { tackRoomModel, TACK_HALL, TACK_W, TACK_D } from './models/tackRoomInterior.js';
import { GEAR, gearPrice, ownedVariant, wornBy, defaultSize } from '../sim/gear.js';
import { isSandbox } from '../sim/profile.js';
import { emojiTexture } from './textures.js';
import { ENCLOSURES, NAV_HOOKS, pathBlocked } from './nav.js';
import { corePresent } from './coreLayout.js'; // écurie et maison des animaux : seulement avec leur élevage
import { HOME } from './AnimalEntity.js'; // paddock (déplaçable en vue d'ensemble)
import {
  ensureFacilities, boxCount, boxOccupants, assignBox, canChore, doChore, tickFacilities, applyStallEffects,
  stallDirt, houseDirt, penDirt, hasUpgrade,
} from '../sim/facilities.js';
import { droppingsAt } from '../sim/droppings.js';
import { choreKey } from '../sim/wellDone.js'; // ⭐ la prime du travail bien fait (une par corvée et par box)
import { addStat } from '../sim/profile.js';
import { SPECIES } from '../sim/species.js';
import { isNight } from '../sim/time.js';
import { rosettesOf } from '../sim/competitions.js'; // 🎖️ les flots gagnés, sur la porte du box
import { t, L } from '../i18n.js';
import { reducedMotion } from '../ui/dom.js';
// Animalerie, refuge, clinique et maison des animaux où l'on entre (src/game/interiorPlaces.js) ; meubles tout faits.
import {
  PLACE_DEFS, PLACE_MODELS, PLACE_ROOMS, PLACE_HALLS, PLACE_SPOTS, PLACE_VIEWS, PLACE_LIGHTS, followPetHouse,
} from './interiorPlaces.js';
import { TOWN_DEFS, TOWN_MODELS, TOWN_ROOMS, TOWN_HALLS, TOWN_SPOTS, TOWN_VIEWS, TOWN_LIGHTS } from './town/townPlaces.js'; // 🏘️ ceux de la ville
import { requestFurniture } from './models/furnitureKit.js';
import { tackMount } from './models/tackModels.js';
import { keepShop } from './models/avatarSeller.js'; // le vendeur attend, et te regarde entrer
import { InteriorWarmup } from './interiorWarmup.js';
import { InsideView } from './insideView.js';
import { RoomVeil } from './roomVeil.js';
import { ownedGear, wallItems } from '../sim/tackWall.js'; // 🏇 le mur de la sellerie montre ce qu'on possède
import { PetBedRoom, homeBasket } from './PetBedRoom.js'; // 🧺 un panier par chien et par chat

// ---------------------------------------------------------------- repères

const toLocal = (b, x, z) => {
  const dx = x - b.x;
  const dz = z - b.z;
  return { lx: dx * b.c - dz * b.s, lz: dx * b.s + dz * b.c };
};
const toWorld = (b, lx, lz) => ({ x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c });
const inRect = (r, p, m = 0) => p.lx > r.x0 + m && p.lx < r.x1 - m && p.lz > r.z0 + m && p.lz < r.z1 - m;

// Bâtiments du lieu actuel (pour la navigation).
let active = [];

// ---------------------------------------------------------------- navigation intérieure

const roomOf = (b, p) => b.rooms.find((r) => inRect(r, p)) ?? null;

function doorPoint(room, inner) {
  const d = room.door;
  const center = d.axis === 'z' ? (room.z0 + room.z1) / 2 : (room.x0 + room.x1) / 2;
  const side = Math.sign(center - d.wall) * (inner ? 1 : -1);
  return d.axis === 'z' ? { lx: d.at, lz: d.wall + side * 0.9 } : { lx: d.wall + side * 0.9, lz: d.at };
}

function inCorridor(p, room) {
  const d = room.door;
  const along = d.axis === 'z' ? p.lx : p.lz;
  const across = d.axis === 'z' ? p.lz : p.lx;
  return Math.abs(along - d.at) < d.gap / 2 && Math.abs(across - d.wall) < 0.95;
}

const navOut = new THREE.Vector3();
const DOOR_INNER = 0.8; // (m) point de passage juste avant la porte d'entrée, côté intérieur

/** Étape suivante pour aller de pos à goal en passant par les portes des pièces (ou null : tout droit). */
export function interiorNav(pos, goal) {
  const way = (b, w) => {
    const o = toWorld(b, w.lx, w.lz);
    return navOut.set(o.x, 0, o.z);
  };
  // Dedans : de pièce en pièce, puis la porte d'entrée.
  for (const b of active) {
    const p = toLocal(b, pos.x, pos.z);
    if (!inRect(b.box, p)) continue;
    const q = toLocal(b, goal.x, goal.z);
    const goalIn = inRect(b.box, q);
    const rp = roomOf(b, p);
    // Pour sortir, on va d'abord dans la pièce de l'entrée.
    const rg = goalIn ? roomOf(b, q) : b.entry;
    if (rp === rg) {
      if (goalIn) return null;
      const front = { axis: 'z', wall: b.d / 2, at: 0, gap: b.door - 0.4 };
      // (le point d'avant la porte est dans son couloir : arrivé là, on sort, au lieu de s'arrêter devant)
      return way(b, inCorridor(p, { door: front }) ? { lx: 0, lz: b.d / 2 + 1.3 } : { lx: 0, lz: b.d / 2 - DOOR_INNER });
    }
    if (rp) return way(b, doorPoint(rp, !inCorridor(p, rp)));
    return way(b, doorPoint(rg, inCorridor(p, rg)));
  }
  // Dehors, vers l'intérieur : on fait le tour du bâtiment jusqu'à sa façade (sauf depuis un enclos).
  if (ENCLOSURES.some((e) => !e.interior && !e.absent && Math.abs(pos.x - e.x) < e.hw && Math.abs(pos.z - e.z) < e.hd)) return null;
  for (const b of active) {
    const q = toLocal(b, goal.x, goal.z);
    if (!inRect(b.box, q)) continue;
    const p = toLocal(b, pos.x, pos.z);
    const W = b.w / 2;
    const D = b.d / 2;
    // Devant l'écurie en venant du paddock : on longe sa barrière avant d'aller à la porte.
    // (marge de 0,3 m : une fois arrivé à ce point, on n'y retourne pas — l'écurie rallongée a des
    // coordonnées à virgule, et sans marge le cheval pouvait rester planté là)
    // Seulement si on y va tout droit : le paddock agrandi (ou déplacé) peut cacher ce point derrière
    // sa barrière ; nav.js fait alors le tour de l'enclos par le bon coin, puis passe par la porte.
    if (b.aroundSide && p.lz > D + 3 && p.lx < -(W - 1) - 0.3 && p.lx * b.aroundSide < 0) {
      const w = toWorld(b, -(W - 1) * b.aroundSide, D + 9);
      if (!pathBlocked(pos, w)) return navOut.set(w.x, 0, w.z);
    }
    if (p.lz >= D - 0.5) return null; // devant : nav.js fait passer par la porte
    // L'écurie se contourne par le côté opposé au paddock.
    const side = b.aroundSide ?? (Math.sign(p.lx) || 1);
    const mine = Math.sign(p.lx) === side;
    if (mine && Math.abs(p.lx) > W + 1.5) return way(b, { lx: side * (W + 2.5), lz: D + 2.5 }); // le long du bon côté
    if (p.lz < -D - 1.5) return way(b, { lx: side * (W + 2.5), lz: -D - 2.5 }); // derrière
    if (Math.abs(p.lx) > W - 0.5) {
      if (mine) return way(b, { lx: side * (W + 2.5), lz: p.lz }); // on s'écarte du mur
      // Du mauvais côté : vers l'avant si on en est proche, sinon par l'arrière.
      return way(b, p.lz > 0 ? { lx: p.lx, lz: D + 2.5 } : { lx: -side * (W + 2.5), lz: -D - 2.5 });
    }
    return way(b, { lx: side * (W + 2.5), lz: Math.max(-D - 2.5, Math.min(D + 2.5, p.lz)) });
  }
  return null;
}
NAV_HOOKS.push(interiorNav);

// ---------------------------------------------------------------- construction

const DEFS = {
  // aroundSide : côté par où l'on fait le tour (l'écurie touche presque le paddock au nord).
  // (place et longueur de l'écurie : setStableExt, selon sa taille)
  stable: { kind: 'stable', x: -22, z: -2, rot: Math.PI / 2, w: stableWidth(0), d: STABLE_D, top: 5.5, door: 3.2, aroundSide: 1 },
  house: { kind: 'house', x: 0, z: -16, rot: 0, w: HOUSE_W, d: HOUSE_D, top: 5.2, door: 1.6 },
  // Sellerie : à côté de l'écurie, la porte regarde vers la cour.
  tackroom: { kind: 'tackroom', x: TACKROOM.x, z: TACKROOM.z, rot: Math.PI / 2, w: TACK_W, d: TACK_D, top: 4.8, door: 1.6 },
  ...PLACE_DEFS,
  ...TOWN_DEFS,
};
let stableExtNow = 0;
const MODELS = {
  stable: () => stableModel(L({ fr: 'Écurie', en: 'Stable' }), stableExtNow),
  house: () => houseModel(),
  tackroom: () => tackRoomModel(t('bld_tackroom'), t('tk_board')),
  ...PLACE_MODELS,
  ...TOWN_MODELS,
};
const ROOMS = { stable: () => stableRooms(stableExtNow), house: houseRooms, tackroom: () => [], ...PLACE_ROOMS, ...TOWN_ROOMS };
const HALLS = { stable: () => stableHall(stableExtNow), house: () => HOUSE_HALL, tackroom: () => TACK_HALL, ...PLACE_HALLS, ...TOWN_HALLS };

/**
 * Taille de l'écurie (0 : 8 box, 1 : 12, 2 : 16) : son bout nord reste contre le paddock, elle s'allonge
 * vers le sud et la sellerie recule d'autant. Appelé par Game.loadPlace avant World.build.
 */
export function setStableExt(ext) {
  stableExtNow = ext;
  const r = stableRect(ext);
  Object.assign(DEFS.stable, { x: r.x, z: r.z, w: stableWidth(ext) });
  placeTackRoom(ext);
  Object.assign(DEFS.tackroom, { x: TACKROOM.x, z: TACKROOM.z }); // la sellerie où l'on entre recule aussi
  followPetHouse(); // (et la maison des animaux, en face)
}

/**
 * Ajoute les bâtiments où l'on entre au monde : ceux de la ferme à la maison (à la place des anciens bâtiments
 * fermés), ceux de la petite ville quand on y est ; ailleurs, aucun. Appelé par World.build() et buildTown().
 */
export function buildInteriors(world, group, isHome) {
  for (const _ of interiorSteps(world, group, isHome));
}

/** La même chose, un bâtiment à la fois (World.buildSteps). */
export function* interiorSteps(world, group, isHome) {
  world.interiors = {};
  world.camVolumes = [];
  world.cutaway = null;
  active = [];
  for (let i = ENCLOSURES.length - 1; i >= 0; i--) if (ENCLOSURES[i].interior) ENCLOSURES.splice(i, 1);
  const isTown = !!world.place?.near;
  if (!isHome && !isTown) return;
  for (const [id, def] of Object.entries(DEFS)) {
    if (!!def.town !== isTown) continue;
    if (!corePresent(id)) continue; // (ferme sans chevaux : pas d'écurie ; sans chien, chat ni lapin : pas de maison des animaux)
    yield;
    const model = MODELS[id]();
    yield;
    const b = {
      id,
      ...def,
      c: Math.cos(def.rot),
      s: Math.sin(def.rot),
      model,
      box: { x0: -def.w / 2, x1: def.w / 2, z0: -def.d / 2, z1: def.d / 2 },
      rooms: ROOMS[id](),
      hall: HALLS[id](),
    };
    b.entry = id === 'stable' ? b.rooms.find((r) => r.id === 'passage') : null;
    const y = world.heightAt(def.x, def.z) - (def.sink ?? 0); // (sink : un magasin de plain-pied avec la rue)
    model.group.position.set(def.x, y, def.z);
    model.group.rotation.y = def.rot;
    model.group.userData.building = id;
    group.add(model.group);
    // Murs : de fins colliders (on entre par les portes).
    const swap = Math.abs(b.s) > 0.5;
    for (const r of model.rects) {
      const w = toWorld(b, r.lx, r.lz);
      world.colliders.push({ x: w.x, z: w.z, hw: swap ? r.hz : r.hx, hd: swap ? r.hx : r.hz, room: id });
    }
    // Le bâtiment devient un « enclos » avec une porte, pour que nav.js fasse passer par l'entrée.
    const side = Math.abs(b.s) > 0.5 ? (b.s > 0 ? '+x' : '-x') : (b.c > 0 ? '+z' : '-z');
    ENCLOSURES.push({
      id, interior: true, x: def.x, z: def.z, hw: (swap ? def.d : def.w) / 2, hd: (swap ? def.w : def.d) / 2,
      gate: { side, at: side.endsWith('x') ? def.z : def.x, width: def.door },
    });
    world.camVolumes.push({ id, x: def.x, z: def.z, hw: (swap ? def.d : def.w) / 2 + 0.3, hd: (swap ? def.w : def.d) / 2 + 0.3, top: y + def.top, floor: y });
    // (la porte du dehors des bâtiments des animaux est posée par World.js et farmLayout.js, à sa place d'avant)
    if (def.extDoor !== false) {
      const door = toWorld(b, 0, def.d / 2 + 1.4);
      world.interactables.push({ kind: def.kind, x: door.x, z: door.z });
    }
    // (bâtiments des animaux : ni arbre ni rocher dedans ni contre les murs, comme autour des anciens bâtiments fermés)
    if (def.extDoor === false) world.clearZones?.push({ x: def.x, z: def.z, r: Math.hypot(def.w, def.d) / 2 + 2 });
    world.interiors[id] = b;
    active.push(b);
  }
}

// ---------------------------------------------------------------- en jeu

const STRAW_FRESH = new THREE.Color(0xffe6a8); // (teintes multipliées à la photo de paille)
const STRAW_OLD = new THREE.Color(0x9a8058);
// Lampe de chaque pièce (repère du bâtiment) ; day : intensité de la petite lampe de jour (dayAt : sa place).
// De jour, la sellerie n'était éclairée que par la lumière ambiante (le soleil ne passe pas le toit) : le visage de
// la sellière était grisâtre. Une petite lampe douce devant le comptoir, plus faible que celle du soir.
const LAMP = { power: 11, color: 0xffdcaa }; // le soir
const SHINE = { day: 0.2, night: 1.5, porch: 5 }; // l'éclat des lampes ; porch : la lanterne de la porte, vue du dehors
const LIGHTS = {
  stable: { at: [0, 0] },
  house: { at: [1.5, 0.5] },
  tackroom: { at: [0, -0.4], dayAt: [1.7, 1.1], y: 2.5, day: 3.2 },
  ...PLACE_LIGHTS,
  ...TOWN_LIGHTS,
};
// Vue en entrant (faceRoom) : la sellerie montre son mur des selles, de près.
const VIEWS = { tackroom: { dir: [-1, -0.12], dist: 4.3, pitch: 0.48, closer: true }, ...PLACE_VIEWS, ...TOWN_VIEWS };
const INDOOR_PITCH = 0.35; // (rad) : dans l'écurie, on regarde par-dessus les cloisons des box
const TALL_SCREEN = 0.8; // (largeur / hauteur) : en dessous, écran de téléphone en hauteur
const DOOR_SWING = 1.5; // ouverture des portes d'entrée (rad)
const FURNITURE_REACH = 22; // (m) : les vrais meubles se chargent quand on approche d'une porte…
const FURNITURE_DELAY = 6; // (s) …une fois la ferme ouverte et ses animaux arrivés (jamais pendant le chargement)
const DETAIL_NEAR = 3; // (m de la porte) : le mobilier se dessine juste avant d'entrer
const TACK_NEAR = 16;
const ROOM_CLOSE = 9; // (m de la porte) : la pièce se prépare, et garde sa place sur la carte graphique

// 🎖️ Un flot : une cocarde plissée de la couleur de la place, un cœur crème, deux rubans qui pendent.
const ROSETTE_COLORS = { gold: 0xd8b24a, silver: 0xc4cad1, bronze: 0xb0703c, green: 0x3f8a4a, white: 0xf2efe6, pink: 0xe07aa5 };
let rosetteKit = null;
function rosetteParts() {
  if (rosetteKit) return rosetteKit;
  const m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide });
  rosetteKit = {
    disc: new THREE.CylinderGeometry(0.058, 0.058, 0.012, 16),
    heart: new THREE.CylinderGeometry(0.028, 0.028, 0.016, 12),
    tail: new THREE.BoxGeometry(0.026, 0.1, 0.004),
    mats: Object.fromEntries(Object.entries(ROSETTE_COLORS).map(([k, c]) => [k, m(c)])),
    cream: m(0xf4e6c0),
  };
  return rosetteKit;
}
/** Une rangée de flots (repère de la plaque : plan face à +z), sous la plaque. */
function rosetteRow(list) {
  const k = rosetteParts();
  const row = new THREE.Group();
  const gap = 0.145;
  list.forEach((r, i) => {
    const x = (i - (list.length - 1) / 2) * gap;
    const disc = new THREE.Mesh(k.disc, k.mats[r.tier]);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(x, -0.25, 0.032); // (devant la traverse de la porte)
    const heart = new THREE.Mesh(k.heart, k.cream);
    heart.rotation.x = Math.PI / 2;
    heart.position.set(x, -0.25, 0.036);
    row.add(disc, heart);
    for (const s of [-1, 1]) {
      const tail = new THREE.Mesh(k.tail, k.mats[r.tier]);
      tail.position.set(x + s * 0.02, -0.33, 0.028);
      tail.rotation.z = s * 0.18;
      row.add(tail);
    }
  });
  return row;
}

/** Distance à la porte de b, et si son mobilier se dessine. (La sellerie : à 16 m, ses objets se voient par la porte ouverte.) */
function roomReach(b, inside, pp) {
  const door = toWorld(b, 0, b.d / 2);
  const toDoor = Math.hypot(pp.x - door.x, pp.z - door.z);
  const near = inside === b.id || (b.id === 'tackroom' ? Math.hypot(pp.x - b.x, pp.z - b.z) < TACK_NEAR : toDoor < DETAIL_NEAR);
  return { toDoor, near };
}

function showDetail(model, near) {
  if (model.setDetail) model.setDetail(near);
  else if (model.detail) model.detail.visible = near;
}

export class Interiors {
  constructor(game) {
    this.game = game;
    this.view = new InsideView(game); // la pièce vue en coupe, sa lumière
    this.warmup = new InteriorWarmup(game); // la pièce préparée avant qu'on y entre
    this.light = new THREE.PointLight(LAMP.color, 0, 14, 1.4);
    game.scene.add(this.light);
    this.inside = null;
    this.veil = new RoomVeil(game.renderer?.domElement);
    this.outdoorView = null; // la caméra du dehors, reprise en sortant
    this.spots = [];
    this.fx = [];
    this.visAcc = 0;
    this.sinceLoad = 0; // (s) depuis l'arrivée dans le lieu
  }

  get world() {
    return this.game.world;
  }

  get profile() {
    return this.game.profile;
  }

  get f() {
    return ensureFacilities(this.profile);
  }

  /** Des bâtiments où l'on entre, ici ? (la ferme, ou la petite ville) */
  get here() {
    return Object.keys(this.world.interiors ?? {}).length > 0;
  }

  /** Point du monde d'un point (lx, lz) du repère du bâtiment b. */
  toWorld(b, lx, lz) {
    return toWorld(b, lx, lz);
  }

  /**
   * Un coin de plus, posé après coup (un pensionnaire du refuge : src/game/ShelterPets.js). s : { id, building, x, z,
   * icon, label, run, radius } ; obj : ce qu'on touche pour y aller. Le bouton d'action le propose tout de suite.
   */
  addSpot(s, obj) {
    const spot = { kind: 'spot', ...s };
    obj.traverse((o) => { o.userData.spot = spot; });
    this.spots.push(spot);
    if (this.inside === spot.building) this.world.interactables.push(spot);
    return spot;
  }

  removeSpot(spot) {
    this.spots = this.spots.filter((s) => s !== spot);
    this.world.interactables = this.world.interactables.filter((i) => i !== spot);
  }

  /** L'écurie de la maison (null ailleurs, et dans une ferme sans chevaux). */
  get stable() {
    return this.world.interiors?.stable ?? null;
  }

  /** Chevaux de la maison (où qu'ils soient : un cheval en voyage garde son box). */
  homeHorses() {
    return this.profile.animals.filter((a) => a.species === 'horse' && (a.location === this.profile.home || Number.isInteger(a.box)));
  }

  /** Le lieu se recharge pendant qu'on est dans un bâtiment (retour à la ferme, langue changée) : on en sort, sinon l'écran reste noir. */
  leaveRoom() {
    this.view.show(null);
    this.view.shutFront();
    if (this.outdoorView) Object.assign(this.game.rig, this.outdoorView);
    this.outdoorView = null;
    this.camTurn = null;
    this.inside = null;
  }

  /** Après World.build() : coins où l'on fait quelque chose, état visuel. */
  onPlaceLoaded() {
    const w = this.world;
    w.stallOf = (a) => this.stallOf(a);
    this.spots = [];
    this.leaveRoom();
    this.plates = new Map();
    this.sinceLoad = 0;
    if (!this.here) return;
    const g = this.game;
    const ui = g.ui;
    const spot = (b, id, obj, lx, lz, icon, label, run, radius = 1) => {
      const p = toWorld(b, lx, lz);
      const s = { kind: 'spot', id, building: b.id, x: p.x, z: p.z, icon, label, run, radius };
      obj.traverse((o) => { o.userData.spot = s; });
      obj.userData.spot = s;
      this.spots.push(s);
      return s;
    };
    for (const [id, key, icon, label, radius, run] of TOWN_SPOTS) {
      const b = w.interiors[id];
      const sp = b?.model.spots[key];
      if (sp) spot(b, `${id}_${key}`, sp.obj, sp.lx, sp.lz, icon, () => t(label), () => run(g), radius);
    }
    const hs = w.interiors.house;
    if (!hs) return; // (🏘️ en ville : ni maison, ni écurie, ni sellerie de la ferme)
    const f = this.f;
    const st = this.stable;
    if (st) this.stableSpots(st, spot);
    const H = hs.model.spots;
    spot(hs, 'living', H.living.obj, H.living.lx, H.living.lz, '🧽', () => t('fac_spot_living'), () => this.chore('living'));
    spot(hs, 'bowls', H.bowls.obj, H.bowls.lx, H.bowls.lz, '🥣', () => t('do_feedPets'), () => ui.groupCareWithGame((a) => ['dog', 'cat', 'rabbit'].includes(a.species), 'feed'));
    spot(hs, 'basket', H.basket.obj, H.basket.lx, H.basket.lz, '🧺', () => t('fac_spot_basket'), () => this.callPets());
    spot(hs, 'kitchen', H.kitchen.obj, H.kitchen.lx, H.kitchen.lz, '🍽️', () => t('fac_spot_kitchen'), () => this.chore('kitchen'));
    spot(hs, 'bed', H.bed.obj, H.bed.lx, H.bed.lz, '🛏️', () => t('fac_spot_bed'), () => ui.openBed());
    spot(hs, 'wardrobe', H.wardrobe.obj, H.wardrobe.lx, H.wardrobe.lz, '👕', () => t('fac_spot_wardrobe'), () => ui.showAvatarEditor(g.profile, () => ui.clearScreen()));
    // Sellerie : chaque objet exposé ouvre sa fiche ; le comptoir, le coffre et le chevalet de nettoyage.
    const tk = w.interiors.tackroom;
    if (tk) {
      for (const d of tk.model.displays.values()) {
        // Le bouton d'action dit aussi le prix (ou « À toi ») : lisible même sur un petit écran.
        const label = () => (this.tackLines?.get(d.id) ? `${t(`gear_${d.id}`)} · ${this.tackLines.get(d.id)}` : t(`gear_${d.id}`));
        spot(tk, `tk_${d.slot}`, d.obj, d.stand[0], d.stand[1], GEAR[d.id].emoji, label, () => ui.openTackItem(d.id), 0.6);
      }
      const T = tk.model.spots;
      spot(tk, 'tk_counter', T.counter.obj, T.counter.lx, T.counter.lz, '🛒', () => t('tk_spot_counter'), () => ui.openTack(), 0.7);
      spot(tk, 'tk_chest', T.chest.obj, T.chest.lx, T.chest.lz, '🧰', () => t('tk_spot_chest'), () => ui.openTack({ tab: 'mine' }), 0.7);
      spot(tk, 'tk_clean', T.clean.obj, T.clean.lx, T.clean.lz, '🧽', () => t('tk_spot_clean'), () => this.cleanTack(), 0.7);
    }
    // Animalerie, refuge, clinique, maison des animaux : le comptoir, le bureau ou la table ouvrent le menu de la porte.
    for (const [id, key, icon, label, kind, radius] of PLACE_SPOTS) {
      const b = w.interiors[id];
      const sp = b?.model.spots[key];
      if (sp) spot(b, `${id}_${key}`, sp.obj, sp.lx, sp.lz, icon, () => t(label), () => ui.openBuilding(kind), radius);
    }
    // Les chevaux sans box en reçoivent un (s'il en reste).
    for (const a of this.homeHorses()) assignBox(f, this.homeHorses(), a);
    this.refreshVisuals();
  }

  /** Les coins de l'écurie : chaque box, la sellerie, le foin, l'eau et le balai. */
  stableSpots(st, spot) {
    const ui = this.game.ui;
    st.model.boxes.forEach((box) => {
      spot(st, `box${box.i}`, box.group, box.inner.lx, box.inner.lz, '🐴', () => this.boxLabel(box.i), () => ui.openBox(box.i), 0.8);
    });
    const S = st.model.spots;
    spot(st, 'tack', S.tack.obj, S.tack.lx, S.tack.lz, '🏇', () => t('fac_spot_tack'), () => ui.openTack());
    spot(st, 'hay', S.hay.obj, S.hay.lx, S.hay.lz, '🌾', () => t('fac_spot_hay'), () => ui.groupCareWithGame((a) => a.species === 'horse', 'feed'));
    spot(st, 'water', S.water.obj, S.water.lx, S.water.lz, '💧', () => t('fac_spot_water'), () => ui.groupCareWithGame((a) => a.species === 'horse', 'water'));
    spot(st, 'broom', S.broom.obj, S.broom.lx, S.broom.lz, '🧹', () => t('fac_spot_sweep'), () => this.chore('sweep'));
  }

  boxLabel(i) {
    if (i >= boxCount(this.f)) return t('fac_boxLocked');
    const a = this.boxOccupant(i);
    return a ? t('fac_boxOf', { name: a.name }) : t('fac_boxEmpty', { n: i + 1 });
  }

  /** Le cheval qui habite ce box (null s'il est vide). */
  boxOccupant(i) {
    return boxOccupants(this.f, this.homeHorses())[i] ?? null;
  }

  /** Zone de vie d'un cheval rentré : son box (null s'il n'est pas rentré). */
  stallOf(a) {
    const st = this.stable;
    if (!a.stalled || !Number.isInteger(a.box) || a.location !== this.profile?.home || !st) return null;
    const box = st.model.boxes[a.box];
    if (!box) return null;
    const p = toWorld(st, box.center.lx, box.center.lz);
    return { x: p.x, z: p.z, r: 0.5 };
  }

  /** Le point (x, z) est-il dans ce bâtiment ? Renvoie la pièce ('hall' pour l'allée ou le salon). */
  roomAt(id, x, z) {
    const b = this.world.interiors?.[id];
    if (!b) return null;
    const p = toLocal(b, x, z);
    if (!inRect(b.box, p)) return null;
    return roomOf(b, p)?.id ?? 'hall';
  }

  /** Le joueur est-il dans ce bâtiment, ou assez près de sa porte pour y entrer dans un instant ? */
  isClose(b) {
    if (this.inside === b.id) return true;
    const p = this.game.player.position;
    const door = toWorld(b, 0, b.d / 2);
    return Math.hypot(p.x - door.x, p.z - door.z) < ROOM_CLOSE;
  }

  // ------------------------------------------------------------ chevaux au box

  /** Rentre un cheval dans son box. wanted : un box précis (sinon le sien ou le premier libre). */
  stall(a, wanted = null, quiet = false) {
    const box = assignBox(this.f, this.homeHorses(), a, wanted);
    if (box === null) {
      if (!quiet) this.game.ui.toast(t('fac_noBox', { name: a.name, g: a.sex }), 5000);
      return false;
    }
    a.stalled = true;
    a.following = false;
    delete a.zone;
    const e = this.game.entities.get(a.id);
    if (!e?.ridden) this.game.unbridle(a, 'box'); // (au box, jamais de filet : src/sim/gear.js, unbridle)
    const home = this.stallOf(a);
    if (e && home && !e.ridden) {
      e.state = 'walk';
      e.target.set(home.x, 0, home.z);
      e.timer = 90;
      e.partner = null;
    }
    if (!quiet) this.game.ui.toast(t('fac_toBox', { name: a.name, g: a.sex, n: box + 1 }));
    this.refreshVisuals();
    return true;
  }

  /** « Rentrer les chevaux » : chacun va dans son box. */
  stallAll() {
    const horses = this.game.animalsHere().filter((a) => a.species === 'horse');
    if (!this.stable || !horses.length) return this.game.ui.toast(t('nobody'));
    const full = [];
    let n = 0;
    for (const a of horses) {
      if (this.game.entities.get(a.id)?.ridden) continue;
      if (this.stall(a, null, true)) n++;
      else full.push(a.name);
    }
    this.game.ui.toast(n ? t('fac_toBoxes', { n }) : t('nobody'));
    if (full.length) this.game.ui.toast(t('fac_noBoxFor', { names: full.join(', ') }), 6000);
    return n;
  }

  /** Sort un cheval de son box (il garde son box pour la prochaine fois). */
  unstall(a, where = 'paddock') {
    a.stalled = false;
    const e = this.game.entities.get(a.id);
    if (!e?.ridden) this.game.unbridle(a, 'paddock'); // (au pré non plus)
    if (e && !e.ridden) {
      e.state = 'walk';
      e.target.set(HOME.horse.x + (Math.random() - 0.5) * 6, 0, HOME.horse.z + (Math.random() - 0.5) * 6);
      e.timer = 60;
    }
    if (where) this.game.ui.toast(t('fac_toPaddock', { name: a.name, g: a.sex }));
    this.refreshVisuals();
  }

  /** Le cheval est-il vraiment dans son box (et pas en chemin) ? */
  inBox(a) {
    const home = this.stallOf(a);
    const e = this.game.entities.get(a.id);
    return !!(home && e && Math.hypot(e.position.x - home.x, e.position.z - home.z) < 1.5);
  }

  // ------------------------------------------------------------ corvées

  /** Une corvée (curer, balayer, ranger…). Son mini-jeu passe par ui.choreWithGame. */
  async chore(kind, target = null) {
    const g = this.game;
    // Déjà propre, box fermé, pas assez d'argent : on le dit tout de suite, sans faire jouer pour rien.
    const pre = canChore(g.profile, kind, target);
    if (!pre.ok) {
      g.ui.toast(t(`fac_r_${pre.reason}`));
      return pre;
    }
    // ⭐ La prime du travail bien fait (src/sim/wellDone.js) : une par corvée et par box chaque jour, payée après.
    const wd = g.wellDoneFor?.(choreKey(kind, target, g.profile.place)) ?? null;
    const quality = await g.ui.choreWithGame(kind, target, wd);
    if (quality === null || quality === false || !g.profile) return null;
    const r = doChore(g.profile, kind, target);
    if (!r.ok) {
      g.ui.toast(t(`fac_r_${r.reason}`));
      return r;
    }
    // On enlève aussi les crottins qui traînent là où on nettoie.
    const st = this.stable;
    if (st && (kind === 'muck' || kind === 'sweep')) {
      const rects = kind === 'muck' ? [st.rooms[target]] : [st.hall, st.rooms.find((x) => x.id === 'passage')];
      const ids = droppingsAt(g.profile, g.profile.place).filter((d) => {
        const p = toLocal(st, d.x, d.z);
        return rects.some((rc) => inRect(rc, p, -0.2));
      }).map((d) => d.id);
      if (ids.length) g.scoop(ids);
    }
    addStat(g.profile, 'chores');
    g.xp('care');
    const s = this.spots.find((x) => x.id === (kind === 'muck' || kind === 'straw' ? `box${target}` : { sweep: 'broom', fold: null }[kind] ?? kind));
    if (s) this.sparkle(s.x, s.z, kind === 'straw' ? '🌾' : '✨');
    g.ui.toast(t(`fac_done_${kind}`), 3500);
    this.refreshVisuals();
    g.ui.refresh();
    g.wellDone?.(wd); // ⭐ après la corvée réussie (les étoiles de sa carte de fin ; sans mini-jeu : rien)
    return r;
  }

  /** Les chiens et les chats viennent au panier. */
  callPets() {
    const pets = this.game.animalsHere().filter((a) => a.species === 'dog' || a.species === 'cat');
    if (!pets.length) return this.game.ui.toast(t('nobody'));
    const s = this.spots.find((x) => x.id === 'basket');
    for (const a of pets) {
      const e = this.game.entities.get(a.id);
      if (!e || e.ridden) continue;
      e.state = 'walk';
      e.target.set(s.x + (Math.random() - 0.5), 0, s.z + (Math.random() - 0.5));
      e.timer = 20;
      e.emit('💕', 1);
    }
    this.game.ui.toast(t('fac_petsCome'));
  }

  sparkle(x, z, emoji = '✨') {
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), transparent: true, depthWrite: false }));
      s.position.set(x + (Math.random() - 0.5) * 1.2, 0.4, z + (Math.random() - 0.5) * 1.2);
      s.scale.setScalar(0.45);
      s.userData = { life: 1.3 + i * 0.2 };
      this.game.scene.add(s);
      this.fx.push(s);
    }
  }

  /** Quand on cure l'enclos de la bergerie, l'abri est propre aussi. */
  zoneCleaned(id) {
    if (id === 'pen') {
      this.f.pen.rooms.fold = 100;
    }
  }

  // ------------------------------------------------------------ simulation

  /** Le temps passe pour les bâtiments (appelé par Game.farmTick, en direct ou quand on saute du temps). */
  farmTick(here, hours) {
    if (!this.profile || this.profile.place !== this.profile.home || !this.here) return;
    const f = this.f;
    const p = this.profile;
    const helper = (type) => p.helpers.some((h) => h.type === type && h.place === p.place);
    const stalledHorses = here.filter((a) => a.species === 'horse' && a.stalled && Number.isInteger(a.box));
    tickFacilities(f, hours, {
      stalled: stalledHorses.map((a) => a.box),
      horses: here.filter((a) => a.species === 'horse').length,
      pets: here.filter((a) => a.species === 'dog' || a.species === 'cat').length,
      livestock: here.filter((a) => SPECIES[a.species].livestock).length,
      helpers: { stable: helper('groom'), house: helper('petsitter'), pen: helper('shepherd') },
      present: { stable: corePresent('stable'), pen: corePresent('pen') }, // (pas d'usure pour un bâtiment absent)
    });
    const cold = this.game.temperature < 5;
    for (const a of stalledHorses) applyStallEffects(f, a, hours, { cold });
  }

  /** Saleté ressentie par l'animal à cause de son bâtiment (s'ajoute aux crottins autour de lui). */
  dirtFor(a) {
    if (!this.profile || a.location !== this.profile.home || !this.here) return 0;
    const f = this.f;
    if (a.species === 'horse') return stallDirt(f, a);
    if (a.species === 'dog' || a.species === 'cat') return houseDirt(f) * 0.5;
    if (SPECIES[a.species].livestock && (a.zone ?? 'pen') === 'pen') return penDirt(f);
    return 0;
  }

  /** À l'abri dans son box, un cheval ne sent ni la pluie, ni la neige, ni les mouches. */
  feltWeather(a, weather) {
    if (a.species !== 'horse' || !this.inBox(a)) return weather;
    return ['rain', 'storm', 'snow', 'flies'].includes(weather) ? 'clear' : weather;
  }

  // ------------------------------------------------------------ rendu

  update(dt) {
    this.updateFx(dt);
    if (!this.here || !this.profile) {
      this.light.intensity = 0;
      this.view.show(null);
      return;
    }
    const w = this.world;
    const pp = this.game.player.position;
    let inside = null;
    for (const b of active) {
      if (inRect(b.box, toLocal(b, pp.x, pp.z), 0.05)) inside = b.id;
    }
    if (inside !== this.inside) {
      // Le bouton d'action ne propose que les coins du bâtiment où l'on est.
      w.interactables = w.interactables.filter((i) => i.kind !== 'spot').concat(this.spots.filter((s) => s.building === inside));
      this.crossDoor(inside);
      this.game.gpuTidy?.ask(); // (téléphone : la pièce qu'on quitte rend sa mémoire)
    }
    this.inside = inside;
    this.turnCamera(dt);
    // Vue en coupe : la pièce seule quand on est dedans (insideView.js ; à la première personne, avec son plafond).
    const cut = inside;
    if (cut !== w.cutaway) {
      this.view.show(cut ? w.interiors[cut] : null);
      w.cutaway = cut;
    }
    w.passing = this.view.front?.id ?? null; // (elle vient de sortir : la caméra traverse encore ce bâtiment)
    this.updateDoors(dt, pp);
    this.updateRooms(inside, pp, dt);
    // Robot aspirateur.
    const hs = w.interiors.house;
    if (hs?.model.robot.visible) {
      const tt = performance.now() / 4000;
      hs.model.robot.position.set(1.8 + Math.cos(tt) * 1.6, 0.18, 1.5 + Math.sin(tt * 1.3) * 1.2);
    }
    this.game.shopPets.update(dt, inside); // les petits à vendre, dans l'enclos de l'animalerie
    this.game.shelterPets.update(dt, inside); // les animaux à adopter, dans les box du refuge
    this.updateLights(inside);
    this.visAcc += dt;
    if (this.visAcc > 1) {
      this.visAcc = 0;
      this.refreshVisuals();
    }
  }

  /** Les petites étincelles d'une corvée finie montent et s'effacent. */
  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const s = this.fx[i];
      s.userData.life -= dt;
      s.position.y += dt * 0.8;
      s.material.opacity = Math.min(1, s.userData.life);
      if (s.userData.life <= 0) {
        this.game.scene.remove(s);
        s.material.dispose();
        this.fx.splice(i, 1);
      }
    }
  }

  /**
   * Portes : elles ne s'ouvrent que si quelqu'un essaie vraiment de passer (il avance vers la porte, ou il est en
   * train de la franchir), puis se referment. Portes des box de l'écurie, et porte d'entrée de chaque bâtiment.
   */
  updateDoors(dt, pp) {
    const pl = this.game.player;
    const movers = [{ p: pp, heading: pl.heading, speed: pl.speed },
      ...[...this.game.entities.values()].filter((e) => !e.sleeping && !e.inside).map((e) => ({ p: e.position, heading: e.heading, speed: e.speed }))];
    const wants = (b, lx, lz, r) => {
      const d = toWorld(b, lx, lz);
      return movers.some((m) => {
        const dx = d.x - m.p.x;
        const dz = d.z - m.p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.9) return true; // en train de passer
        if (dist > r || m.speed < 0.2) return false;
        return (Math.sin(m.heading) * dx + Math.cos(m.heading) * dz) / dist > 0.6; // va vers la porte
      });
    };
    this.doorHold = this.doorHold ?? new Map();
    const hold = (key, now) => {
      const left = now ? 1.2 : Math.max(0, (this.doorHold.get(key) ?? 0) - dt);
      this.doorHold.set(key, left);
      return left > 0;
    };
    const st = this.stable;
    for (const box of st?.model.boxes ?? []) {
      const open = box.i < boxCount(this.f) && hold(`box${box.i}`, wants(st, box.door.lx, box.door.lz, 1.9));
      const want = open ? -box.sign * 1.75 : 0;
      box.hinge.rotation.y += (want - box.hinge.rotation.y) * Math.min(1, dt * 5);
    }
    for (const b of active) {
      const hinge = b.model.doorHinge;
      if (!hinge) continue;
      const want = hold(b.id, wants(b, 0, b.d / 2, 2.2)) ? DOOR_SWING : 0;
      hinge.rotation.y += (want - hinge.rotation.y) * Math.min(1, dt * 5);
    }
  }

  /** Avant la première image de la ferme : le mobilier que pp ne peut pas voir est déjà caché (openingPlan.js). */
  hideFarRooms(pp) {
    for (const b of Object.values(this.world.interiors ?? {})) showDetail(b.model, roomReach(b, null, pp).near);
  }

  /**
   * Mobilier : dessiné seulement dedans ou tout près de la porte (de dehors, murs et toit le cachent). Les vrais
   * meubles se chargent quand on approche d'une porte ; les vendeurs regardent le joueur qui entre ; les poissons
   * nagent ; les animaux rangés dorment dans leur panier.
   */
  updateRooms(inside, pp, dt) {
    const now = performance.now() / 1000;
    this.sinceLoad += dt;
    for (const b of active) {
      const { toDoor, near } = roomReach(b, inside, pp);
      if (inside === b.id || (toDoor < FURNITURE_REACH && this.sinceLoad > FURNITURE_DELAY)) requestFurniture(); // (dedans : tout de suite)
      const m = b.model;
      if (near) this.view.prepare(b);
      showDetail(m, near);
      if (near && m.update) m.update(reducedMotion() ? 0 : now);
      if (near && m.seller) keepShop(m.seller, dt, inside === b.id ? pp : null, m.hello);
    }
    this.warmup.update(active, inside);
    const ph = this.world.interiors.pethouse;
    if (ph) {
      const floorY = this.world.heightAt(ph.x, ph.z) + ph.model.floorY;
      if (this.petRoom?.b !== ph) {
        this.petRoom?.clear();
        this.petRoom = new PetBedRoom(this.game, ph);
      }
      this.petRoom.update(dt, !!ph.model.detail.visible);
      this.petRoom.place(this.game.entities.values(), floorY, inside === 'pethouse');
    }
  }

  /**
   * Lumières la nuit : maison, sellerie et bâtiments des animaux toujours éclairés, l'écurie seulement avec
   * l'éclairage acheté. De jour, une petite lampe douce dans les boutiques (le soleil ne passe pas le toit).
   */
  updateLights(inside) {
    const w = this.world;
    const night = isNight(this.profile.clock, this.game.sun); // (🌅 selon la saison)
    const stableLit = night && hasUpgrade(this.f, 'stable', 'lights');
    const st = this.stable;
    if (st) {
      st.model.lampMat.emissiveIntensity = stableLit ? 1.5 : 0;
      st.model.glass.emissiveIntensity = stableLit ? 1.2 : 0;
    }
    const dark = 1 - (this.game.dayLight ?? 0); // (au crépuscule, la lanterne n'est pas encore éblouissante)
    for (const b of active) {
      if (b.id === 'stable') continue;
      const shine = b.model.porch && b.id !== inside ? THREE.MathUtils.lerp(SHINE.night, SHINE.porch, dark) : SHINE.night;
      b.model.lampMat.emissiveIntensity = night ? shine : SHINE.day;
    }
    this.view.isLit = inside !== 'stable' || stableLit || !night;
    const lamp = inside ? LIGHTS[inside] : null;
    const lit = !!lamp && night && (inside !== 'stable' || stableLit);
    const day = !!lamp && !night ? lamp.day ?? 0 : 0;
    const { power, color } = (lit && lamp.night) || LAMP; // (night : un magasin, plus blanc)
    this.light.intensity = lit ? power : day;
    this.light.color.setHex(color);
    if (lit || day) {
      const b = w.interiors[inside];
      const [lx, lz] = lit ? lamp.at : lamp.dayAt ?? lamp.at;
      const p = toWorld(b, lx, lz);
      this.light.position.set(p.x, w.heightAt(p.x, p.z) + (lit ? 2.6 : lamp.y), p.z);
    }
  }

  /** L'écurie : paille, saleté, plaques et flots des box, allée. */
  refreshStable(st, f) {
    const n = boxCount(f);
    const occ = boxOccupants(f, this.homeHorses());
    const waterers = hasUpgrade(f, 'stable', 'waterers');
    for (const box of st.model.boxes) {
      const locked = box.i >= n;
      const s = f.boxes[box.i];
      const sp = this.spots.find((x) => x.id === `box${box.i}`);
      if (sp) sp.icon = locked ? '🔒' : '🐴';
      box.storage.visible = locked;
      box.straw.visible = !locked;
      box.hay.parent.visible = !locked;
      box.waterer.visible = !locked && waterers;
      box.strawMat.color.copy(STRAW_OLD).lerp(STRAW_FRESH, s.straw / 100);
      box.stains.forEach((m, k) => { m.visible = !locked && 100 - s.clean > 15 + k * 20; });
      const text = locked ? '🔒' : occ[box.i]?.name ?? '—';
      if (text !== box.plateText) {
        box.plateText = text;
        box.plate.material.map?.dispose();
        box.plate.material.map = plateTexture(text);
        box.plate.material.needsUpdate = true;
      }
      // 🎖️ Ses flots de concours, sous la plaque (les meilleurs d'abord)
      const ros = !locked && occ[box.i] ? rosettesOf(this.profile, occ[box.i].id) : [];
      const rosKey = ros.map((r) => r.tier).join(',');
      if (rosKey !== (box.rosKey ?? '')) {
        box.rosKey = rosKey;
        box.rosettes?.removeFromParent();
        box.rosettes = ros.length ? rosetteRow(ros) : null;
        if (box.rosettes) box.plate.add(box.rosettes);
      }
    }
    const aisle = f.stable.rooms.aisle;
    for (const m of st.model.spots.aisle.obj.children) m.visible = 100 - aisle > m.userData.threshold;
  }

  /** Met à jour ce qu'on voit : paille, saleté, plaques des box, améliorations. */
  refreshVisuals() {
    if (!this.world.interiors?.house || !this.profile) return;
    const f = this.f;
    if (this.stable) this.refreshStable(this.stable, f);

    const hs = this.world.interiors.house.model;
    for (const [room, grp] of Object.entries(hs.dirt)) {
      const dirt = 100 - f.house.rooms[room];
      for (const m of grp.children) m.visible = dirt > m.userData.threshold;
    }
    this.refreshTack();
    const messy = f.house.rooms.bedroom < 55;
    hs.blanket.rotation.y = messy ? 0.35 : 0;
    hs.blanket.position.x = messy ? -3.2 : -3.4;
    hs.blanket.scale.y = messy ? 2.2 : 1;
    hs.heaters.visible = hasUpgrade(f, 'house', 'heater');
    hs.fire.visible = this.world.season !== 'summer'; // (l'été, le poêle est éteint)
    hs.robot.visible = hasUpgrade(f, 'house', 'vacuum');
    homeBasket(this.game, hs.basket, hasUpgrade(f, 'house', 'basket'));
  }

  /**
   * Sellerie : chaque objet exposé montre son prix, ou « À toi » s'il est rangé là,
   * ou le nom de l'animal qui le porte (le support est alors vide).
   */
  refreshTack() {
    const tk = this.world.interiors?.tackroom;
    if (!tk || !this.profile) return;
    const p = this.profile;
    const sandbox = isSandbox(p);
    const list = [];
    const shown = wallItems([...tk.model.displays.values()].map((d) => ({ id: d.slot, mount: d.mount })), ownedGear(p), tackMount);
    for (const [slot, id] of shown) {
      const def = GEAR[id];
      const own = ownedVariant(p, id);
      const wearers = def.sizes ? def.sizes.flatMap((sz) => wornBy(p, id, sz)) : wornBy(p, id, defaultSize(id));
      const onHead = def.type === 'helmet' && p.rider?.helmet?.item === id ? 1 : 0;
      const free = own - wearers.length - onHead;
      const pref = p.tackColors?.[id];
      const st = { slot, id, name: t(`gear_${id}`), color: def.colors?.includes(pref) ? pref : def.colors?.[0], visible: true };
      if (own <= 0) {
        st.line = sandbox ? `🎁 ${t('tk_free')}` : `${gearPrice(id)} 🪙`;
        st.tone = 'price';
      } else if (free > 0) {
        st.line = free > 1 ? `${t('tk_tagMine')} ×${free}` : t('tk_tagMine');
        st.tone = 'mine';
      } else {
        // Tout est porté : le support reste vide, l'étiquette dit qui l'a.
        const who = wearers[0];
        st.line = onHead ? t('tk_tagHead') : t('tk_tagOn', { name: who?.name ?? '', emoji: SPECIES[who?.species]?.emoji ?? '🐴' });
        st.tone = 'worn';
        st.visible = false;
      }
      list.push(st);
    }
    tk.model.applyDisplays(list);
    this.tackLines = new Map(list.map((x) => [x.id, x.line]));
  }

  /**
   * En entrant : la caméra se tourne doucement vers ce qu'il faut voir (VIEWS : le mur des selles dans la sellerie,
   * le fond de la pièce ailleurs), d'assez haut, plus haut sur un écran en hauteur. snap : tout de suite (« Entrer »).
   */
  faceRoom(id, snap = false) {
    const b = this.world.interiors?.[id];
    const v = VIEWS[id];
    const rig = this.game.rig;
    if (!b || !v || rig.mode !== 'third') return;
    const fit = this.game.camera.aspect < TALL_SCREEN && v.tall ? v.tall : v;
    const [lx, lz] = fit.dir ?? v.dir;
    const yaw = Math.atan2(lx * b.c + lz * b.s, -lx * b.s + lz * b.c); // direction (lx, lz) du bâtiment, dans le monde
    this.camTurn = { yaw, dist: v.closer ? Math.min(rig.dist, fit.dist) : fit.dist, pitch: fit.pitch, t: snap ? 0 : 1.2 };
    if (snap) {
      this.game.player.heading = yaw; // le personnage regarde par là, lui aussi
      this.turnCamera(1);
    }
  }

  /** On passe la porte : un voile court cache le changement de décor, et la caméra se cale aussitôt sur la pièce. */
  crossDoor(inside) {
    const { rig } = this.game;
    if (rig?.mode !== 'third') return;
    const { model } = this.world.interiors[inside] ?? {};
    this.veil.drop(() => !!model && !!this.game.later?.isWaiting(model.group));
    if (inside) {
      if (!this.inside) this.outdoorView = { dist: rig.dist, pitch: rig.pitch };
      if (!this.game.player.mount) rig.pitch = Math.max(rig.pitch, INDOOR_PITCH);
      this.faceRoom(inside); // comme dans un magasin : on voit tout de suite la pièce
      if (this.camTurn) this.camTurn.t = 0;
    } else if (this.outdoorView) {
      Object.assign(rig, this.outdoorView);
      this.outdoorView = null;
      this.camTurn = null;
    }
    if (!inside) rig.cut?.();
  }

  turnCamera(dt) {
    const c = this.camTurn;
    if (!c) return;
    const rig = this.game.rig;
    const k = c.t <= 0 ? 1 : Math.min(1, dt * 3);
    rig.yaw += Math.atan2(Math.sin(c.yaw - rig.yaw), Math.cos(c.yaw - rig.yaw)) * k;
    rig.dist += (c.dist - rig.dist) * k;
    rig.pitch += (c.pitch - rig.pitch) * k;
    c.t -= dt;
    if (c.t <= 0) this.camTurn = null;
  }

  /** Nettoyer et graisser le cuir (chevalet de la sellerie) : tous les 2 jours. */
  async cleanTack() {
    const g = this.game;
    if (g.day - (g.profile.tackCleanedDay ?? -99) < 2) return g.ui.toast(t('why_tackClean'));
    const q = await g.ui.choreWithGame('tack');
    if (q === null || q === false || !g.profile) return;
    g.cleanTack();
    const s = this.spots.find((x) => x.id === 'tk_clean');
    if (s) this.sparkle(s.x, s.z, '✨');
  }

  // ------------------------------------------------------------ toucher l'écran

  /**
   * Toucher dans un bâtiment : un coin de corvée → on y va et on le fait ;
   * le sol quand on est dedans → on y marche ; le bâtiment vu du dehors → sa porte et son menu.
   * Renvoie vrai si le toucher est pris en charge.
   */
  onTap(hit) {
    if (!this.here || !hit) return false;
    let o = hit.object;
    let spotObj = null;
    while (o) {
      if (!spotObj && o.userData.spot) spotObj = o.userData.spot;
      if (o.userData.building) break;
      o = o.parent;
    }
    if (!o) return false;
    const id = o.userData.building;
    const g = this.game;
    if (spotObj) {
      g.walkTo(new THREE.Vector3(spotObj.x, 0, spotObj.z), spotObj.radius, () => spotObj.run());
      return true;
    }
    if (this.inside === id) {
      g.walkTo(hit.point, 0.5);
      return true;
    }
    if (DEFS[id].town) {
      g.town.onTapBuilding(id); // 🏘️
      return true;
    }
    const door = this.world.interactables.find((i) => i.kind === DEFS[id].kind);
    g.walkTo(new THREE.Vector3(door.x, 0, door.z), 1.2, () => g.ui.openBuilding(DEFS[id].kind));
    return true;
  }

  /** « Entrer » : le joueur va au milieu de l'allée ou du salon. */
  enter(kind) {
    const b = this.world.interiors?.[kind];
    if (!b) return;
    // (bâtiments des animaux : un coin libre de l'accueil ; ailleurs, le milieu de l'allée ou du salon)
    const [lx, lz] = b.model.stands?.hall ?? [(b.hall.x0 + b.hall.x1) / 2, (b.hall.z0 + b.hall.z1) / 2];
    // (sellerie : on s'arrête au milieu, face au mur des selles ; écurie : au milieu de l'allée)
    const p = toWorld(b, kind === 'stable' ? 0 : kind === 'tackroom' ? -0.5 : lx, kind === 'tackroom' ? -0.3 : lz);
    this.game.walkTo(new THREE.Vector3(p.x, 0, p.z), 0.6, VIEWS[kind] ? () => this.faceRoom(kind, true) : undefined);
  }
}
