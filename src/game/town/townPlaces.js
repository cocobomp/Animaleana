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
export const TOWN_START = { x: 1.4, z: 29.5, look: { x: 4.4, z: 0 } };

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

/** Les pavés, en rectangles { x0, x1, z0, z1 } : la place, la rue, et le parking (gravier) avant elle. */
export const PAVED = [
  { x0: -8, x1: 17, z0: 3, z1: 27 },
  { x0: -8, x1: 1.5, z0: -47, z1: 3 },
];
export const PARKING_LOT = { x0: -10, x1: 17, z0: 27, z1: 42 };

const within = (r, x, z, m) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
/** Le sol est-il pavé (ou en gravier) ici ? m : marge autour (m). */
export const onPaving = (x, z, m = 0) => PAVED.some((r) => within(r, x, z, m)) || within(PARKING_LOT, x, z, m);
