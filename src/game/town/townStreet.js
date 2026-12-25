// 🏘️ La rue et la place, maison par maison : où elles sont, leurs couleurs, leurs enseignes. Tout est posé dans un seul
// lot (townBatch.js). Les obstacles (murs, fontaine, étals) sont donnés au monde au même endroit que les formes.

import { mulberry32 } from '../../sim/rng.js';
import { townHouse } from './townHouse.js';
import { bench, cafeTable, fountain, FOUNTAIN, planter, roundBench, streetLamp } from './townProps.js';
import { townPark } from './townPark.js';
import { townParking } from './townParking.js';
import { dressSeason } from './townSeason.js';
import { marketStall, STALL_HALF } from './townStalls.js';
import { castleGate, GATE_HALF } from './townTower.js';
import { benchTrees, CAFE, FOUNTAIN_AT, GATE_AT, LAMPS, STREET_BENCHES, STALLS } from './townPlaces.js';

const GREEN = 0x3f6b52;
const RED = 0x9c3b34;
const CREAM = 0xf1e6cf;
const BLUE = 0x47687c;

// Côté gauche de la rue (façades vers +x), du parking vers le château ; largeurs le long de la rue (m).
const LEFT = [
  { w: 7.2, floors: 2, wall: 0xf0dcb0, shutter: GREEN, ground: 'shop', shop: { frame: 0x3b5548, stripes: [CREAM, 0x4c7a5c], goods: [0xd23a3f, 0xe7a13a, 0x7fae4a] }, sign: { emblem: 'flower', color: 0x3b5548, side: 1 }, dormers: 2, seed: 3 },
  { w: 6, floors: 3, wall: 0xe8c9b2, shutter: RED, stripe: CREAM, side: 'gable', ground: 'door', rise: 3.4, door: 0x6a3a2c, seed: 1 },
  { w: 8.6, floors: 2, wall: 0xf4efe2, shutter: BLUE, ground: 'arcade', dormers: 3, rise: 3, sign: { emblem: 'book', color: 0x47687c, side: 1 }, seed: 4 },
  { w: 7.4, floors: 2, wall: 0xd8b98a, shutter: 0x5c3f2b, ground: 'tack', roofKind: 'slate', side: 'eave', rise: 2.9, sign: { emblem: 'horseshoe', color: 0x5c3426, side: 1 }, seed: 2 },
  { w: 6.4, floors: 3, wall: 0xcfd8c6, shutter: GREEN, stripe: CREAM, ground: 'shop', side: 'gable', rise: 3.2, boards: 0x7d5f44, shop: { frame: 0x51423a, stripes: [CREAM, 0xc08a45], goods: [0xc98b46, 0xb9793a] }, sign: { emblem: 'bread', color: 0x6b4630, side: 1 }, seed: 6 },
  { w: 7.8, floors: 2, wall: 0xf2d9c0, shutter: 0x7a4a3a, ground: 'door', dormers: 2, seed: 5 },
  { w: 6.2, floors: 3, wall: 0xe9e3d4, shutter: RED, stripe: CREAM, ground: 'arcade', roofKind: 'slate', rise: 3, seed: 7 },
  { w: 8.4, floors: 2, wall: 0xc9b9a4, shutter: BLUE, ground: 'shop', side: 'eave', dormers: 2, shop: { frame: 0x2f4a5a, stripes: [CREAM, BLUE], goods: [0xe2bd68, 0xd8a94a] }, sign: { emblem: 'cheese', color: 0x2f4a5a, side: -1 }, seed: 8 },
  { w: 7, floors: 2, wall: 0xf1ddb4, shutter: GREEN, ground: 'door', side: 'gable', rise: 3.3, seed: 9 },
];
// Côté droit de la rue, derrière l'animalerie (façades vers -x).
const RIGHT = [
  { w: 7.6, floors: 2, wall: 0xf3ead6, shutter: RED, stripe: CREAM, ground: 'shop', dormers: 2, shop: { door: 'left', frame: 0x7a3a33, stripes: [CREAM, RED], goods: [0xf0d68a, 0xd9b36c] }, sign: { emblem: 'cup', color: 0x7a3a33, side: 1 }, seed: 11 },
  { w: 6.2, floors: 3, wall: 0xdcc6a2, shutter: GREEN, ground: 'arcade', side: 'gable', rise: 3.2, seed: 12 },
  { w: 8, floors: 2, wall: 0xe6cdbf, shutter: 0x5f4a3c, ground: 'door', roofKind: 'slate', dormers: 3, seed: 13 },
  { w: 6.6, floors: 2, wall: 0xf4f0e4, shutter: BLUE, stripe: CREAM, ground: 'shop', shop: { door: 'left', frame: 0x3f4f5c, stripes: [CREAM, 0x7f93a0] }, sign: { emblem: 'key', color: 0x3f4f5c, side: -1 }, seed: 14 },
  { w: 7.4, floors: 3, wall: 0xe3cf9f, shutter: RED, ground: 'door', side: 'gable', rise: 3.3, boards: 0x7a5c42, seed: 15 },
];
// Le long de la place, à droite (façades vers -x) : le café d'abord.
const SQUARE = [
  { w: 8.6, floors: 2, wall: 0xf4e3bf, shutter: 0x567a66, ground: 'shop', dormers: 3, shop: { door: 'left', frame: 0x3f5f50, stripes: [CREAM, 0x567a66], goods: [0xcf5a3f, 0xe7c04a] }, sign: { emblem: 'cup', color: 0x3f5f50, side: 1 }, seed: 21 },
  { w: 7.2, floors: 3, wall: 0xdfc3ae, shutter: RED, stripe: CREAM, ground: 'arcade', side: 'gable', rise: 3.4, seed: 22 },
  { w: 7.2, floors: 2, wall: 0xe9ecdf, shutter: 0x6b5340, ground: 'door', seed: 23 },
];

/** Une rangée de maisons le long de la rue, à partir de z ; x : la façade ; face : +1 vers +x, -1 vers -x. */
function terrace(b, world, list, { x, z, face }, onTack) {
  const windows = [];
  let at = z;
  for (const spec of list) {
    const d = spec.d ?? 8;
    const mid = at - spec.w / 2;
    // (d'une maison à l'autre, la façade avance ou recule de quelques centimètres)
    const out = face * (((spec.seed * 7) % 5) - 2) * 0.05;
    const isTack = spec.ground === 'tack';
    b.local([x + out, 0, mid], (face * Math.PI) / 2, () => townHouse(b, isTack ? { ...spec, ground: 'shop', shop: TACK_SHOP } : spec));
    world.colliders.push({ x: x - (face * d) / 2, z: mid, hw: d / 2 + 0.12, hd: spec.w / 2 });
    if (isTack || spec.ground === 'shop') windows.push(shopWindow(isTack ? {} : spec.shop, { x: x + out, z: mid, face }));
    if (isTack) onTack({ x: x + out, z: mid, w: spec.w, face });
    at -= spec.w;
  }
  return windows;
}

/** Une vitrine allumée (townHouse.js shopFront) : le milieu de sa vitre, et vers où elle regarde. */
function shopWindow(shop, { x, z, face }) {
  const side = shop?.door === 'left' ? -1 : 1;
  return { x, y: SHOP_PANE.y, z: z + face * side * SHOP_PANE.aside, face };
}

const SHOP_PANE = { y: 1.5, aside: 0.7 }; // (m : la vitre, à côté de la porte)
const TACK_SHOP = { frame: 0x4a2f22, stripes: [0xefe3c8, 0x6a3f2c], goods: [0x7a4a2c, 0x9c6a3e, 0x5a3522] };

/** Un obstacle posé sur le sol (la caméra passe au-dessus : small). */
const block = (world, x, z, hw, hd) => world.colliders.push({ x, z, hw, hd, equip: true });

function square(b, world, season) {
  const blooms = BLOOMS[season];
  b.local([FOUNTAIN_AT.x, 0, FOUNTAIN_AT.z], 0, () => fountain(b));
  block(world, FOUNTAIN_AT.x, FOUNTAIN_AT.z, FOUNTAIN.r + 0.3, FOUNTAIN.r + 0.3);
  for (const s of STALLS) {
    b.local([s.x, 0, s.z], s.rot, () => marketStall(b, s.kind, blooms));
    const isTurned = Math.abs(Math.sin(s.rot)) > 0.7;
    block(world, s.x, s.z, isTurned ? STALL_HALF.d : STALL_HALF.w, isTurned ? STALL_HALF.w : STALL_HALF.d);
  }
  for (const t of benchTrees(season)) {
    b.local([t.x, 0, t.z], 0, () => roundBench(b));
    block(world, t.x, t.z, 1.05, 1.05);
  }
}

/** Construit la rue ; rend { lamps: [{ x, y, z }], windows: [{ x, y, z, face }] (vitrines), tack: { x, z, w, face } }. */
export function buildStreet(b, world, season) {
  const rng = mulberry32(77);
  const blooms = BLOOMS[season];
  let tack = null;
  const windows = [
    ...terrace(b, world, LEFT, { x: -8, z: 26.5, face: 1 }, (at) => { tack = at; }),
    ...terrace(b, world, RIGHT, { x: 1.5, z: -8.5, face: -1 }),
    ...terrace(b, world, SQUARE, { x: 17, z: 26.5, face: -1 }),
  ];
  b.local([GATE_AT.x, 0, GATE_AT.z], 0, () => castleGate(b, { half: 12 }));
  world.colliders.push({ x: GATE_AT.x, z: GATE_AT.z, hw: 13, hd: GATE_HALF.d });
  square(b, world, season);
  const lamps = LAMPS.map(({ x, z }) => {
    let y = 0;
    b.local([x, 0, z], Math.PI / 4, () => { y = streetLamp(b); });
    block(world, x, z, 0.16, 0.16);
    return { x, y, z };
  });
  for (const s of STREET_BENCHES) {
    b.local([s.x, 0, s.z], s.rot, () => bench(b));
    block(world, s.x, s.z, Math.abs(Math.sin(s.rot)) > 0.7 ? 0.4 : 0.9, Math.abs(Math.sin(s.rot)) > 0.7 ? 0.9 : 0.4);
  }
  CAFE.forEach((c, i) => {
    b.local([c.x, 0, c.z], 0, () => cafeTable(b, { parasol: season === 'summer' ? [CREAM, i % 2 ? 0x567a66 : 0xb4483f] : null, seed: i * 1.3 }));
    block(world, c.x, c.z, 0.45, 0.45);
  });
  for (const [x, z, rot, w] of PLANTERS) {
    b.local([x, 0, z], rot, () => planter(b, { blooms, w, seed: Math.round(x + z) }));
    const isTurned = Math.abs(Math.sin(rot)) > 0.7;
    block(world, x, z, isTurned ? 0.28 : w / 2, isTurned ? w / 2 : 0.28);
  }
  townParking(b, world);
  townPark(b, world);
  dressSeason(b, world, season, rng);
  return { lamps, windows, tack };
}

// Les fleurs des bacs et du marché, selon la saison.
const BLOOMS = {
  spring: [0xf2c53d, 0xe8607a, 0xf5efe6, 0x8f6fc2, 0xef8b4a],
  summer: [0xd4383f, 0xf0b23a, 0xe86a9a, 0xf5efe6, 0x7f6fc0],
  autumn: [0xb9502f, 0xd9912f, 0x8c3f55, 0xe8d3a0, 0xc2692f],
  winter: [0xf3f1ec, 0xb23a3a, 0xe9e4d8, 0x9c3038, 0xf3f1ec],
};
// Bacs à fleurs : [x, z, lacet, largeur]. Ceux de l'entrée laissent passer entre le parking et la place.
const PLANTERS = [[-6.2, 27.2, 0, 1.6], [9.6, 27.2, 0, 1.6], [13.4, 27.2, 0, 1.6], [-7.3, 9.2, Math.PI / 2, 1.3], [0.8, -13, Math.PI / 2, 1.3], [-7.3, -21, Math.PI / 2, 1.3], [0.8, -33.5, Math.PI / 2, 1.3]];
