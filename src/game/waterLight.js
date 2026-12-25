// Ce que les eaux du monde demandent à la lumière : le tour d'horizon qu'elles reflètent, le soleil de leurs lignes de
// lumière, les photos de leurs alentours. À appeler une fois, à la création du monde (World.js).

import { sunOnWater } from './caustics.js';
import { addHorizon } from './envHorizon.js';
import { showWaterPhotos } from './waterPhotos.js';

export function lightWaters(world) {
  world.envDress.push(sunOnWater, showWaterPhotos);
  addHorizon(world);
}
