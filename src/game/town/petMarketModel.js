// 🛍️ La grande animalerie de la petite ville : claire, chaleureuse, des allées larges et des rayons pleins. On y entre
// à pied avec ses chiens et ses chats. Même format que les autres bâtiments (roomShell.js) ; tout le mobilier tient en
// quelques maillages : le peint, les images, les niches, le verre, les paniers, l'aquarium.

import * as THREE from 'three';

import { buildAvatar, poseAvatar } from '../models/avatarModel.js';
import { furnish } from '../models/furnitureKit.js';
import { glassOptions } from '../models/petBowlModels.js';
import { PaintedSet } from '../models/paintedSet.js';
import { bakeShell, roomShell } from '../models/roomShell.js';
import { bedPodium, catCorner, checkout, entrance } from './petMarketDecor.js';
import { DESK, FLOOR, PET_MARKET, PODIUM, SELLER, SHELF_PLAN, TANK } from './petMarketPlan.js';
import { wallShelf } from './petMarketShelves.js';
import { SignSet } from './petMarketSigns.js';
import { bigTank } from './petMarketTank.js';

export { PET_MARKET, PET_MARKET_HALL, PET_MARKET_LIGHT, PET_MARKET_VIEW } from './petMarketPlan.js';

const WALL_SHELVES = ['toys', 'bowls', 'treats', 'wear'];

/** Les murs, le toit, les fenêtres. */
function shell(label) {
  const { w, d } = PET_MARKET;
  const front = [-5.4, -3.7, -2.1, 2.1, 3.7, 5.4].map((x) => [x, d / 2, true]);
  const sides = [-1, 1].flatMap((s) => [[(s * w) / 2, 3.6, false]]);
  return roomShell({
    ...PET_MARKET, wall: 0xefe3cd, roof: 0x9a5a3e, roofKind: 'tiles', roofH: 2.4, shutters: 0x4f8f8a, door: 0x3f7a74, doorW: 1.8,
    sign: [label, '#3f7a74', '🐾'], paint: 0xfaf3e6, lambrisTint: 0xc9d8c6,
    inside: {
      sconces: { left: [[0, 3.05]], right: [[0, -1.95], [0, 3.05]], back: [[-1.25, 0], [2.05, 0]] },
      pictures: { back: [{ x: 0.35, y: 2.3, size: 0.8, kind: 'paw' }], right: [{ z: 4.3, y: 1.95, size: 0.5, kind: 'dog' }], left: [{ z: 4.3, y: 1.95, size: 0.5, kind: 'heart' }] },
    },
    windows: [...front, ...sides],
    floors: [{ name: 'parquet', x0: -w / 2 + 0.12, x1: w / 2 - 0.12, z0: -d / 2 + 0.12, z1: d / 2 - 0.12, tile: 1.9, tint: 0xf3e4cc }],
  });
}

/** La vendeuse, derrière sa caisse. */
function sellerModel() {
  const seller = buildAvatar({ skin: 0xe3b08c, hair: 0x5a3520, hairStyle: 'long', top: 0x3f7a74, bottom: 0x3a4152, shoes: 0x4a372a, hat: false, body: 'woman' });
  poseAvatar(seller, 'stand');
  seller.root.position.set(SELLER.at[0], FLOOR, SELLER.at[1]);
  seller.root.rotation.y = SELLER.turn;
  seller.arms.forEach((arm) => arm.rotation.set(-0.3, 0, 0));
  return seller;
}

/** Ce qui arrête les pas. */
const RECTS = [
  { lx: PODIUM.at[0], lz: PODIUM.at[1], hx: PODIUM.w / 2, hz: (PODIUM.low.d + PODIUM.high.d) / 2 },
  { lx: -6.65, lz: SHELF_PLAN.toys.wall[1], hx: 0.25, hz: SHELF_PLAN.toys.w / 2 },
  { lx: -4.1, lz: -4.65, hx: 2.7, hz: 0.25 },
  { lx: 6.65, lz: SHELF_PLAN.wear.wall[1], hx: 0.25, hz: SHELF_PLAN.wear.w / 2 },
  { lx: TANK.at[0], lz: TANK.at[1], hx: TANK.w / 2, hz: TANK.d / 2 },
  { lx: DESK.at[0], lz: DESK.at[1], hx: 0.36, hz: DESK.len / 2 },
  { lx: SELLER.at[0], lz: SELLER.at[1], hx: 0.3, hz: 0.3 },
  { lx: 6.2, lz: -4.15, hx: 0.4, hz: 0.4 },
  { lx: 6.25, lz: -2.75, hx: 0.36, hz: 0.36 },
  { lx: -4.6, lz: 4.05, hx: 0.75, hz: 0.45 },
  { lx: -2.35, lz: 4.15, hx: 0.34, hz: 0.34 },
];

/** La grande animalerie, au format des bâtiments où l'on entre. label : son enseigne. */
export function petMarketModel(label) {
  const s = shell(label);
  const sets = { still: new PaintedSet(), glow: new PaintedSet(), glass: new PaintedSet(), signs: new SignSet() };
  for (const id of WALL_SHELVES) wallShelf(id, sets);
  bedPodium(s.detail, sets);
  catCorner(sets.still, sets.signs);
  checkout(sets.still);
  entrance(sets.still, sets.signs);
  const tank = bigTank(sets.still);
  const still = sets.still.build({ roughness: 0.62 });
  const glow = sets.glow.build({ emissive: 0xffdfae, emissiveIntensity: 0.32, roughness: 1 });
  const glass = sets.glass.build(glassOptions);
  glow.castShadow = false;
  glass.castShadow = false;
  const furniture = furnish(new THREE.Group(), [
    { key: 'register', at: [DESK.at[0], FLOOR + 0.97, DESK.at[1] - 0.45], rot: Math.PI / 2, scale: 0.72 },
    { key: 'plant', at: [-1.35, FLOOR, 4.45], scale: 3 },
    { key: 'plant', at: [1.35, FLOOR, 4.45], scale: 3.2, rot: 1 },
    { key: 'plant', at: [6.4, FLOOR, 4.4], scale: 4, rot: 2 },
    { key: 'plant', at: [2.2, FLOOR, -4.45], scale: 3, rot: 0.6 },
  ]);
  const seller = sellerModel();
  s.detail.add(still, glow, glass, sets.signs.build(), tank.group, furniture, seller.root);
  s.rects.push(...RECTS);
  bakeShell(s);
  return {
    ...s,
    seller,
    stands: { hall: [0, 2.9] },
    spots: {},
    update: (t) => tank.update(t),
  };
}
