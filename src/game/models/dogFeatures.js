// Détails de robe propres à chaque chien (voir coatTrim.js) : le shader (dogCoat.js) sait peindre toutes les robes —
// bouclettes du lagotto, taches du dalmatien, merle, bringé, truffe peinte, rides… — mais une race n'en a que quelques-unes.

import { coatTrimmer } from './coatTrim.js';

/** Clé des détails portés par un chien, et source GLSL sans ceux qu'il n'a pas. */
export const { keyOf: coatFeatures, trim: trimCoat } = coatTrimmer([
  ['frisure', 'cCurl.x'],
  ['soie', 'cCurl.y'],
  ['bouclettes', 'cCurl.z'],
  ['truffe', 'cNose.w'],
  ['plaques', 'cPatch.y'],
  ['tete', 'cPatch.x'],
  ['rides', 'cWrinkle'],
  ['taches', 'cSpots'],
  ['merle', 'cMerle'],
  ['bringe', 'cBrindle'],
  ['charbonne', 'cSable'],
  ['mouchetures', 'cTick'],
  ['griffes', 'cFeetK'],
  ['dessous', 'cUnder.x'],
  ['face', 'cUnder.w'],
  ['liste', 'cUnder2.x'],
  ['bout', 'cUnder2.y'],
  ['collier', 'cUnder2.z'],
  ['joues', 'cUnder2.w'],
  ['pointes', 'cPoints', 'cPointsHead'],
  ['selle', 'cSaddle.x'],
  ['masque', 'cMask.x', 'cMask.y'],
  ['clair', 'cLight.x', 'cLight.y'],
  ['lustre', 'cSheen'],
  ['marques', 'mMarks'],
  // (texels du modèle gardés sous la robe : noirs, langue, lèvres, coussinets)
  ['noirs', 'cKeepOpt.x'],
  ['langue', 'cKeepOpt.y'],
  ['levres', 'cKeepOpt.z'],
  ['coussinets', 'cKeepOpt.w'],
], [
  ['role', 'cRole'],
  ['grain', 'cTexMode'],
  ['spheres', 'cKeepN.x'],
  ['rectangles', 'cKeepN.y'],
]);
