// La lumière qui couche au sol l'ombre des corps (castBlobs.js) : le soleil, la lune quand il est couché, ou la lampe d'une
// pièce (insideView.js). Sa force retombe à zéro avant de passer de l'un à l'autre : aucune ombre ne saute.

import * as THREE from 'three';

// Part de la lumière du sol qui vient de là (0 à 1) ; low, full : hauteur de l'astre (sinus) où l'ombre naît, puis est entière.
const SUN = { share: 0.62, low: 0.05, full: 0.12 };
const MOON = { share: 0.42, low: 0, full: 0.07 };
const LAMP_SHARE = 0.85; // (pour une ombre portée plus légère : KEY.shadow)

const { smoothstep } = THREE.MathUtils;

/**
 * { from : vers la lumière, share : sa part dans la lumière du sol, night : de 0 (le jour, ou dans une pièce) à 1 }.
 * world : son soleil suit déjà les nuages (shadow.intensity) ; toLamp : vers la lampe de la pièce, null dehors.
 */
export function castLight({ sunDir, moonDir, sun }, toLamp = null) {
  const clear = sun.shadow.intensity;
  if (toLamp) return { from: toLamp, share: LAMP_SHARE * clear, night: 0 };
  const night = smoothstep(-sunDir.y, -SUN.full, MOON.full);
  if (sunDir.y > 0) return { from: sunDir, share: SUN.share * clear * smoothstep(sunDir.y, SUN.low, SUN.full), night };
  return { from: moonDir, share: MOON.share * clear * smoothstep(-sunDir.y, MOON.low, MOON.full), night };
}
