// Le ciel des beaux jours tel qu'on le voit, et l'air jusqu'aux lointains : bleu profond en haut, pâle à l'horizon, plus
// clair autour du soleil. Réglé sur de vrais ciels (Poly Haven : rosendal_plains_2, rural_asphalt_road) mesurés à 0, 6, 15,
// 25 et 60° de haut, à travers la courbe de tons de la ferme. Le ciel qui éclaire garde ses couleurs (skyShader.js : env…).
// World.updateSky l'appelle ; les mauvais jours : dullSky.js.

import * as THREE from 'three';

import { CLEAR_AIR } from './airLight.js';
import { farmTone } from './gfx.js';
import { HAZE_FALL, SKY_FALL } from './skyShader.js';

const C = (r, g, b) => new THREE.Color(r, g, b);
/** top : tout en haut ; low : plus bas ; haze : l'horizon, et la brume des lointains ; sun : autour du soleil. */
const LOOKS = {
  day: { top: C(0.004, 0.107, 0.402), low: C(0.207, 0.731, 1.046), haze: C(0.68, 0.749, 0.856), sun: C(0.9, 0.95, 0.98) },
  winter: { top: C(0.02, 0.168, 0.457), low: C(0.433, 0.823, 1.004), haze: C(0.76, 0.808, 0.902), sun: C(1.0, 0.98, 0.95) },
  gold: { top: C(0.03, 0.168, 0.382), low: C(0.622, 0.633, 0.666), haze: C(0.975, 0.749, 0.508), sun: C(1.35, 0.9, 0.5) },
};
// Part de l'heure dorée dans chaque couleur : l'horizon et le tour du soleil s'embrasent, le haut du ciel reste bleu.
const GOLD_SHARE = { top: 0.5, low: 0.7, haze: 0.85, sun: 1 };
// Entre de gros nuages, l'air est plus laiteux.
const MILKY = C(0.6, 0.66, 0.74);
/** L'air du matin est plus épais : part de sa portée en moins. */
const MORNING_AIR = 0.18;

const seen = { top: C(0, 0, 0), low: C(0, 0, 0), haze: C(0, 0, 0), sun: C(0, 0, 0) };

/**
 * Peint le ciel u (réglages de skyShader.js) et règle la brume fog de la scène. haze : la couleur de l'horizon la nuit et au
 * crépuscule, remplacée par celle de l'instant ; winter, gold (heure dorée), day, morning, overcast : de 0 à 1.
 */
export function paintFairSky(u, { fog, haze, winter, gold, day, morning, overcast }) {
  for (const [name, color] of Object.entries(seen)) color.copy(LOOKS.day[name]).lerp(LOOKS.winter[name], winter).lerp(LOOKS.gold[name], gold * GOLD_SHARE[name]);
  seen.haze.lerp(MILKY, overcast);
  haze.lerp(seen.haze, day);
  u.skyTop.value.copy(seen.top);
  u.skyLow.value.copy(seen.low);
  u.sunAir.value.copy(seen.sun);
  u.skyFall.value = SKY_FALL.fair;
  u.hazeFall.value = THREE.MathUtils.lerp(HAZE_FALL.dull, HAZE_FALL.fair, day);
  fog.near = CLEAR_AIR.near;
  fog.far = CLEAR_AIR.far * (1 - MORNING_AIR * morning);
}

const shown = C(0, 0, 0);

/** La brume, posée après la courbe de tons, prend la couleur que l'horizon (haze) a à l'écran ; la nuit, un peu plus claire. */
export function matchFog(fog, haze, day) {
  fog.color.copy(haze).lerp(farmTone(shown.copy(haze)), day);
}
