// Les bâtiments des animaux où l'on entre, à la maison : animalerie, refuge, clinique vétérinaire et maison des
// animaux. Ils prennent la place des anciens bâtiments fermés, au même endroit et avec la même porte : le bouton
// d'action, le tutoriel, les clients et les visites s'en servent toujours depuis dehors (World.js et farmLayout.js
// gardent ces portes). Dedans, on agit au comptoir, au bureau ou à la table (coins : src/game/Interiors.js).

import { petshopModel, petHouseModel, PETSHOP, PETSHOP_HALL, PETHOUSE_ROOM, PETHOUSE_HALL } from './models/shopInteriors.js';
import { refugeModel, vetModel, refugeRooms, vetRooms, REFUGE_HALL, VET_HALL, CARE_SIZE } from './models/careInteriors.js';
import { PETHOUSE } from './farmLayout.js';
import { t, L } from '../i18n.js';

// Place dans le monde (rot -π/2 : la porte regarde vers -x, la cour) ; extDoor: false : la porte du dehors est
// posée par World.js ou farmLayout.js, comme avant ; doorOut : distance de cette porte au mur (m).
// view : en entrant, la caméra regarde dans cette direction (repère du bâtiment), d'assez haut pour voir la pièce.
export const PLACE_DEFS = {
  petshop: { kind: 'petshop', x: 18, z: -20, rot: -Math.PI / 2, ...dims(PETSHOP), top: 6, door: 1.6, extDoor: false },
  refuge: { kind: 'refuge', x: 18, z: -6, rot: -Math.PI / 2, ...dims(CARE_SIZE), top: 6, door: 1.6, extDoor: false },
  vet: { kind: 'vet', x: 18, z: 9, rot: -Math.PI / 2, ...dims(CARE_SIZE), top: 6, door: 1.6, extDoor: false },
  pethouse: { kind: 'pethouse', x: PETHOUSE.x, z: PETHOUSE.z, rot: 0, ...dims(PETHOUSE_ROOM), top: 4.6, door: 1.4, extDoor: false },
};

function dims({ w, d }) {
  return { w, d };
}

export const PLACE_MODELS = {
  petshop: () => petshopModel(t('bld_petshop')),
  refuge: () => refugeModel(t('refuge')),
  vet: () => vetModel(L({ fr: 'Vétérinaire', en: 'Vet' })),
  pethouse: () => petHouseModel(t('bld_pethouse')),
};
export const PLACE_ROOMS = { petshop: () => [], refuge: refugeRooms, vet: vetRooms, pethouse: () => [] };
export const PLACE_HALLS = { petshop: () => PETSHOP_HALL, refuge: () => REFUGE_HALL, vet: () => VET_HALL, pethouse: () => PETHOUSE_HALL };

/** La maison des animaux suit la sellerie quand on rallonge l'écurie (farmLayout.setStableExt). */
export function followPetHouse() {
  Object.assign(PLACE_DEFS.pethouse, { x: PETHOUSE.x, z: PETHOUSE.z });
}

/**
 * Coins où l'on agit dedans : [bâtiment, coin du modèle, icône, clé du texte, bâtiment dont on ouvre le menu, rayon].
 * Ils ouvrent le même menu que la porte : acheter, adopter, soigner, ranger les animaux.
 */
export const PLACE_SPOTS = [
  ['petshop', 'counter', '🛒', 'int_spot_shop', 'petshop', 0.8],
  ['refuge', 'desk', '🐾', 'int_spot_adopt', 'refuge', 0.8],
  ['refuge', 'kennels', '🐾', 'int_spot_kennels', 'refuge', 0.9],
  ['vet', 'desk', '🩺', 'int_spot_vetDesk', 'vet', 0.8],
  ['vet', 'table', '🩺', 'int_spot_vetTable', 'vet', 0.8],
  ['pethouse', 'baskets', '🐾', 'int_spot_baskets', 'pethouse', 1],
];

/**
 * Vue en entrant : direction du regard (repère du bâtiment), distance et hauteur de la caméra. Sur un écran en
 * hauteur, on recule et on regarde plus d'en haut (la pièce est étroite à l'écran : on la voit en plan), parfois vers un autre côté (tall.dir). La maison
 * en profite aussi.
 */
export const PLACE_VIEWS = {
  petshop: { dir: [0.25, -1], dist: 5.2, pitch: 0.46, tall: { dir: [-0.3, -1], dist: 6.2, pitch: 0.58 } },
  refuge: { dir: [0, -1], dist: 4.6, pitch: 0.44, tall: { dist: 4.8, pitch: 0.46 } },
  vet: { dir: [-0.5, -1], dist: 5, pitch: 0.46, tall: { dist: 6.4, pitch: 0.56 } },
  pethouse: { dir: [0, -1], dist: 4.6, pitch: 0.46, tall: { dist: 5.8, pitch: 0.58 } },
  house: { dir: [0.15, -1], dist: 5.6, pitch: 0.54, tall: { dist: 6.8, pitch: 0.64 } },
};
/** Lumière de la pièce : où (repère du bâtiment), hauteur, et intensité le jour (la nuit : celle de la maison). */
export const PLACE_LIGHTS = {
  petshop: { at: [0, 0], y: 2.7, day: 3.2 },
  refuge: { at: [0, -1.5], y: 2.5, day: 5.5 },
  vet: { at: [-0.6, -0.6], y: 2.7, day: 3.6 },
  pethouse: { at: [0, 0], y: 2.4, day: 2.6 },
};

/**
 * Animaux rangés pour la nuit (AnimalEntity.inside) : chacun dans un panier de la maison des animaux, visibles
 * seulement quand on est dedans (de dehors, les murs et le toit les cachent : on ne les dessine pas).
 * place(lx, lz) : point du monde ; floorY : hauteur du sol du bâtiment.
 */
export function placeHousedPets(entities, b, place, floorY, visible) {
  let k = 0;
  for (const e of entities) {
    if (!e.inside) continue;
    const bed = b.model.beds[k % b.model.beds.length];
    k++;
    const p = place(bed.lx, bed.lz);
    e.root.position.set(p.x, floorY + bed.y, p.z);
    e.heading = b.rot + Math.PI + (k % 2 ? 0.5 : -0.4);
    e.root.rotation.y = e.heading;
    e.root.visible = visible;
  }
}
