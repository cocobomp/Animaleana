// Le ciel des mauvais jours : gris de haut en bas, plus sombre sous la pluie, presque noir à l'orage, pâle quand il neige.
// Les mêmes vrais nuages (cloudSprites.js) s'y entassent, gris sur gris, devant le plafond peint de skyShader.js.
// World.updateSky l'appelle après avoir réglé les couleurs du beau temps.

import * as THREE from 'three';

import { mistReady } from './groundMist.js';
import { HAZE_FALL, SKY_FALL } from './skyShader.js';

const C = (r, g, b) => new THREE.Color(r, g, b);

/**
 * top, low : le ciel en haut et à l'horizon ; lit, shade : dessus et dessous des nuages ; crowd : combien (0 à 1) ; haze :
 * la brume des lointains, near et far : où elle commence et où elle cache tout (m : sous la pluie, on devine encore les
 * collines) ; veil : ce qu'elle prend du ciel (0 à 1) ; light : ce qui reste de la lumière du jour.
 */
const LOOKS = {
  rain: { top: C(0.27, 0.31, 0.37), low: C(0.5, 0.55, 0.61), lit: C(0.56, 0.59, 0.64), shade: C(0.24, 0.27, 0.33), haze: C(0.46, 0.51, 0.57), crowd: 1, veil: 0.24, near: 24, far: 430, light: 0.88 },
  storm: { top: C(0.1, 0.12, 0.16), low: C(0.36, 0.4, 0.45), lit: C(0.38, 0.41, 0.46), shade: C(0.085, 0.1, 0.14), haze: C(0.28, 0.32, 0.37), crowd: 1, veil: 0.24, near: 28, far: 440, light: 0.62 },
  snow: { top: C(0.55, 0.59, 0.65), low: C(0.72, 0.76, 0.81), lit: C(0.8, 0.82, 0.86), shade: C(0.5, 0.54, 0.6), haze: C(0.65, 0.69, 0.74), crowd: 0.7, veil: 0.5, near: 16, far: 330, light: 1 },
  fog: { top: C(0.5, 0.55, 0.62), low: C(0.6, 0.66, 0.74), lit: C(0.7, 0.73, 0.78), shade: C(0.52, 0.56, 0.62), haze: C(0.6, 0.66, 0.74), crowd: 0, veil: 1, near: 8, far: 80, light: 1 },
};
const FAIR = { haze: null, veil: 0, light: 1 };
/** Le brouillard, quand la nappe couchée au ras du sol (groundMist.js) en fait le bas : on devine le haut des arbres et des collines. */
const LAYERED_FOG = { near: 12, far: 170 };

/** Ce que la météo change au loin et à la lumière : { haze (couleur, ou null par beau temps), veil, light }. */
export const dullWeather = (weather) => LOOKS[weather] ?? FAIR;

/**
 * Peint le ciel u (les réglages de skyShader.js) et règle la brume fog de la scène pour cette météo ; day : 0 la nuit, 1 le
 * jour ; night : { lit, shade }.
 */
export function paintDullSky(u, weather, { fog, day, night }) {
  const look = LOOKS[weather];
  if (!look) return;
  const layered = weather === 'fog' ? mistReady() : 0;
  for (const end of ['near', 'far']) fog[end] = THREE.MathUtils.lerp(look[end], LAYERED_FOG[end], layered);
  u.skyFall.value = SKY_FALL.dull;
  u.hazeFall.value = HAZE_FALL.dull;
  for (const top of [u.skyTop, u.envTop]) top.value.copy(look.top);
  for (const low of [u.skyLow, u.envLow]) low.value.copy(look.low);
  u.cloudLit.value.copy(night.lit).lerp(look.lit, day);
  u.cloudShade.value.copy(night.shade).lerp(look.shade, day);
  u.cloudCrowd.value = look.crowd;
}
