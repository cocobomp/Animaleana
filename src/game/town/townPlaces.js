// 🏘️ Le plan de la petite ville, et ses bâtiments où l'on entre. Repère : on arrive au parking (+z), la place et sa
// fontaine sont devant, l'animalerie au fond de la place regarde ceux qui arrivent, et la rue file à sa gauche vers la
// tour du château (-z).
//
// TOWN_DEFS a la même forme que PLACE_DEFS (src/game/interiorPlaces.js) : Interiors.js construit ces bâtiments-là quand
// le lieu est la ville. rot 0 : la porte regarde vers +z.

import { t } from '../../i18n.js';
import { PET_MARKET, PET_MARKET_HALL, PET_MARKET_LIGHT, PET_MARKET_VIEW, petMarketModel } from './petMarketModel.js';
import { SINK } from './petMarketPlan.js';

/** Où la voiture se gare, où la joueuse descend, et ce qu'elle regarde en arrivant. */
export const TOWN_CAR = { x: 4.6, z: 33.5, heading: Math.PI };
/** On descend de voiture : l'animalerie droit devant, la fontaine à gauche, le grand sapin à droite. */
export const TOWN_START = { x: 2.8, z: 27.6, look: { x: 9.1, z: 3.4 } };

export const TOWN_DEFS = {
  petmarket: { kind: 'petmarket', town: true, x: 8.2, z: -3, rot: 0, w: PET_MARKET.w, d: PET_MARKET.d, top: 6.4, sink: SINK, door: 1.8, extDoor: false },
};
export const TOWN_MODELS = { petmarket: () => petMarketModel(t('town_petmarket')) };
export const TOWN_ROOMS = { petmarket: () => [] };
export const TOWN_HALLS = { petmarket: () => PET_MARKET_HALL };
/** Coins où l'on agit dedans : [bâtiment, coin du modèle, icône, clé du texte, rayon, run(game)]. */
export const TOWN_SPOTS = []; // (les rayons de l'animalerie : PetMarket.js)
export const TOWN_VIEWS = { petmarket: PET_MARKET_VIEW };
export const TOWN_LIGHTS = { petmarket: PET_MARKET_LIGHT };

/** Les pavés, en rectangles { x0, x1, z0, z1 } : la place, le tour de l'animalerie, la rue ; et le parking avant eux. */
export const PAVED = [
  { x0: -8, x1: 17, z0: 3, z1: 27 },
  { x0: 1.5, x1: 17, z0: -8.6, z1: 3 },
  { x0: -8, x1: 1.5, z0: -47, z1: 3 },
];
export const PARKING_LOT = { x0: -10, x1: 17, z0: 27, z1: 42 };
/** La route par où l'on arrive au parking (townRoadIn.js) : droite, puis elle tourne et s'en va jusqu'au bout du terrain. */
export const ROAD_IN = { x0: -2.6, x1: 3, z0: 42, z1: 206 };
const BEND = { from: 58, k: 0.0034 };
/** Dans son virage, à z : shift (m), de combien elle s'est décalée ; lean, sa pente. */
export function roadBend(z) {
  const far = Math.max(0, z - BEND.from);
  return { shift: BEND.k * far * far, lean: 2 * BEND.k * far };
}
/** Les voitures des autres. */
export const PARKED = [
  { x: 12.4, z: 33.7, heading: Math.PI, color: 0xb23b34 },
  { x: -5.5, z: 33.4, heading: Math.PI, color: 0xe9e7e1 },
  { x: -8.1, z: 33.8, heading: 0, color: 0x3d5b86 },
];

// Ce qui meuble la place et la rue (townStreet.js) : les lieux où l'on s'arrête et où l'on s'assoit sont ici aussi pour
// les passants (townFolk.js).
export const FOUNTAIN_AT = { x: 2.6, z: 16.5 };
export const GATE_AT = { x: -3.2, z: -50.5 };
export const STALLS = [
  { kind: 'flowers', x: -5.6, z: 21.4, rot: Math.PI / 2 },
  { kind: 'cheese', x: -5.6, z: 17.4, rot: Math.PI / 2 },
  { kind: 'bread', x: -5.6, z: 13.4, rot: Math.PI / 2 },
];
/** Les arbres de la place, chacun dans son banc rond (s : sa taille) ; en hiver, le grand sapin prend la place de l'un d'eux. */
export const BENCH_TREES = [{ x: 10.2, z: 21.6, s: 0.62 }, { x: 11.4, z: 10.6, s: 0.67 }, { x: -3.2, z: 5.4, s: 0.72 }];
export const FIR_AT = BENCH_TREES[1];
export const benchTrees = (season) => (season === 'winter' ? BENCH_TREES.filter((tree) => tree !== FIR_AT) : BENCH_TREES);
export const LAMPS = [{ x: -2.6, z: 25.6 }, { x: 7, z: 25.6 }, { x: 14.6, z: 15.6 }, { x: -7.2, z: 2.4 }, { x: 0.9, z: -9.6 }, { x: -7.2, z: -15.4 }, { x: 0.9, z: -22.6 }, { x: -7.2, z: -30 }, { x: 0.9, z: -38.4 }];
export const STREET_BENCHES = [{ x: 0.8, z: -17.6, rot: -Math.PI / 2 }, { x: -7.3, z: -25.4, rot: Math.PI / 2 }, { x: 6.6, z: 22.8, rot: Math.PI }];
/** Les tables du café, sur la place. */
export const CAFE = [{ x: 14.4, z: 24.4 }, { x: 14.6, z: 21.4 }, { x: 14.3, z: 18.6 }];

/** Le petit parc à chiens, au fond du parking (la haie le ferme derrière) : son portillon regarde la place. */
export const DOG_PARK = { x0: 8.4, x1: 17, z0: 37.2, z1: 42, gate: 10.2, gateW: 1.3 };
/** Sa barre à sauter, en travers de la course : reach, la longueur du saut avant et après. */
export const PARK_JUMP = { x: 13, z: 38.35, h: 0.34, half: 0.62, reach: 0.95 };

/** Les bords de la ville (murets et haies du parking, fond de la place) : on n'en sort pas à pied. */
export const EDGES = [
  { x: 3.5, z: 42.4, hw: 14.5, hd: 0.4 },
  { x: -10.4, z: 34.7, hw: 0.4, hd: 8 },
  { x: 17.4, z: 34.7, hw: 0.4, hd: 8 },
  { x: -9.2, z: 27, hw: 1.6, hd: 0.4 },
  { x: 16.4, z: 2.6, hw: 1.6, hd: 0.4 },
];

const within = (r, x, z, m) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
/** Sur la route d'arrivée ? (Dans le virage, sa largeur se mesure en travers.) */
function onRoadIn(x, z, m) {
  const { shift, lean } = roadBend(z);
  const side = (x - shift - (ROAD_IN.x0 + ROAD_IN.x1) / 2) / Math.hypot(1, lean);
  return z > ROAD_IN.z0 - m && z < ROAD_IN.z1 + m && Math.abs(side) < (ROAD_IN.x1 - ROAD_IN.x0) / 2 + m;
}
/** Le sol est-il pavé (ou en gravier) ici ? m : marge autour (m). */
export const onPaving = (x, z, m = 0) => [...PAVED, PARKING_LOT].some((r) => within(r, x, z, m)) || onRoadIn(x, z, m);
