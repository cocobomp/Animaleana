// La lumière que le sol renvoie vers le haut : sous les ventres, sous les avant-toits, dans les reflets. Un pré est vert
// vif vu d'en haut, mais ce qui en remonte l'est bien moins (terre, chemins, brins à l'ombre), et la neige, elle, renvoie
// un blanc bleuté. Un vert franc en toute saison verdissait les ventres clairs et les murs blancs, même sur la neige.

import * as THREE from 'three';

/** Part de sa couleur que le sol perd en renvoyant la lumière. */
const FADED = 0.6;
/** Le gris vers lequel elle va : à peine chaud, comme la terre. */
const EARTH = new THREE.Color().setRGB(1.06, 1, 0.88);
const SNOW = new THREE.Color(0xa9b3bf);

const _grey = new THREE.Color();

/** out : la couleur à remplir ; hex : le sol du lieu ; snow : 0 (rien) à 1 (tout est blanc). */
export function groundLight(out, hex, snow = 0) {
  out.setHex(hex);
  const light = out.r * 0.2126 + out.g * 0.7152 + out.b * 0.0722;
  out.lerp(_grey.copy(EARTH).multiplyScalar(light), FADED);
  return out.lerp(SNOW, Math.min(1, Math.max(0, snow)));
}
