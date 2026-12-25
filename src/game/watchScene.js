// Ce qui se branche sur chaque image de la ferme, d'une seule ligne dans Game.js : les os envoyés d'avance (bonesFirst.js),
// et les robes de loin des bêtes (models/farBodyOven.js).

import { sendBonesFirst } from './bonesFirst.js';
import { watchFarBodies } from './models/farBodyOven.js';

export function watchScene(renderer, scene) {
  sendBonesFirst(renderer);
  watchFarBodies(renderer, scene);
}
