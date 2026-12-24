// Ouvre la vue 3D de « Mon vrai animal » (petView.js) dès que le modèle de son espèce est là. Pas de modèle, pas de WebGL, ou
// le réglage care3d=off : null, et l'écran garde son image fixe.

import { loadModel } from '../assets.js';
import { care3dPossible, care3dSetting, careModelKeys } from '../care/which.js';
import { PetView } from './petView.js';

/** o : les options de PetView. */
export async function openPetView(o) {
  await Promise.all(careModelKeys(o.animal).map(loadModel));
  if (!care3dPossible(o.animal, { setting: care3dSetting() })) return null;
  try {
    return new PetView(o);
  } catch (error) {
    console.warn('[petView] pas de vue 3D, image fixe :', error?.message ?? error);
    return null;
  }
}
