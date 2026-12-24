// Outils de carte graphique des lointains (collines, montagnes, bois) : une nappe de bruit (hillNoise), un volume
// (hillVolume : pas de traînées sur les pentes raides), et la brume qui sépare les plans.

import { airFragment } from '../airLight.js';

export const HILL_NOISE = `
float hillHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hillNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hillHash(i), hillHash(i + vec2(1.0, 0.0)), f.x), mix(hillHash(i + vec2(0.0, 1.0)), hillHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float hillVolume(vec3 p) {
  float layer = floor(p.y);
  float t = fract(p.y);
  return mix(hillNoise(p.xz + layer * 17.3), hillNoise(p.xz + (layer + 1.0) * 17.3), t * t * (3.0 - 2.0 * t));
}`;

/**
 * Remplace fog_fragment sur les lointains (airLight.js) : share (expression GLSL) est la part de brume qu'ils gardent par
 * beau temps ; sous la pluie et dans le brouillard, rien ne change.
 */
export const clearHaze = (share) => airFragment(share);
