// Les photos rondes des alentours d'un bassin, vues dans son eau (stillWater.js) : prises une fois du milieu de l'eau
// (tools/decor/eaux.mjs), sans bêtes, ni personne, ni herbe, ni ciel (transparent : le vrai se voit à sa place). L'hiver, les
// arbres sont nus : une seconde photo, là où l'on en voit.

import { lateTexture } from './textureAssets.js';

/** up : hauteur de l'œil au-dessus de l'eau (m) ; box : les murs autour, depuis le milieu de l'eau (coin bas, coin haut). */
export const WATER_PHOTOS = {
  cour: { up: 0.3, box: [[-8.8, -0.6, -11.6], [13.2, 8.5, 14.4]], hasWinter: true },
  paddock: { up: 0.3, box: [[-14.5, -0.6, -15], [19.5, 9.4, 29]], hasWinter: true },
  lavoir: { up: 0.2, box: [[-3.4, -0.6, -2.4], [3.4, 2.4, 2.4]], hasWinter: false },
  fontaine: { up: 0.3, box: [[-15, -0.6, -15], [15, 9, 15]], hasWinter: true },
  rizieres: { up: 0.9, box: [[-230, -40, -280], [250, 220, 280]], hasWinter: true },
};

const shown = new Map(); // (nom → { value } : l'image de la saison, partagée par les bassins qui la montrent)

/** L'image d'une photo ({ value }, vide tant que le monde ne l'a pas demandée) ; name : null pour le ciel seul. */
export function waterPhoto(name) {
  if (!name) return { value: null };
  if (!shown.has(name)) shown.set(name, { value: null });
  return shown.get(name);
}

/** Le nom du fichier d'une photo en cette saison. */
export const photoFile = (name, season) => `eau-${name}${season === 'winter' && WATER_PHOTOS[name].hasWinter ? '-hiver' : ''}.webp`;

/** Charge les photos des bassins du lieu, à la saison du monde (World.envDress). */
export function showWaterPhotos(world) {
  for (const [name, map] of shown) map.value = lateTexture(photoFile(name, world.season));
}
