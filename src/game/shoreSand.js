// Le sable du bord de mer (terrainMaterial.js) : ridé par le vent et sec en haut, foncé et lisse là où les vagues
// montent ; entre les deux, la laisse de mer, un cordon de varech et de coquilles que la marée a laissé. Le pré ne finit
// pas en dégradé : l'herbe avance en touffes sur le sable (shoreEdge). Écrit pour le sol en photos.

import { SHORE_GLSL } from '../sim/shore.js';

/** GLSL (après WET_GROUND et l'uniforme gWet) : shoreEdge (bord du pré), shoreSand(xz, détails du sol) → la couleur, gShoreWet (1 détrempé), gShoreRise (rides, m). */
export const SHORE_SAND = `
float gShoreWet;
float gShoreRise;
${SHORE_GLSL}
float shoreEdge(float share, vec4 fine, vec4 mid) {
  float fray = (fine.g - 0.47) * 1.5 + (fine.r - 0.5) * 0.7 + (mid.g - 0.47) * 1.3;
  return smoothstep(0.34, 0.66, share + fray * (1.0 - abs(share * 2.0 - 1.0)));
}
vec3 shoreSand(vec2 at, vec4 fine, vec4 mid, vec4 wide) {
  float s = at.x - shoreX(at.y);
  float ragged = (mid.g - 0.47) * 3.4 + (wide.g - 0.47) * 3.0;
  // Sable sec, par grandes nuances ; le détrempé fonce, et l'humide d'hier garde une ombre.
  vec3 c = vec3(0.60, 0.475, 0.30) * (0.8 + 0.42 * mid.b) * (0.92 + 0.16 * fine.b) * (0.9 + 0.2 * wide.r);
  gShoreWet = smoothstep(-10.0, -5.0, s + ragged);
  c *= mix(vec3(1.0), vec3(0.42, 0.40, 0.40), gShoreWet);
  c *= mix(1.0, 0.84, smoothstep(-15.5, -13.0, s + ragged) * (1.0 - gShoreWet));
  // (la pluie le fonce comme la terre, les creux d'abord : wetGround.js)
  c *= mix(vec3(1.0), vec3(0.72, 0.69, 0.68), wetGround(gWet, (0.47 - mid.g) * 1.7).x * (1.0 - gShoreWet));
  // Rides du vent, parallèles au rivage ; elles s'effacent sous l'eau, et au loin.
  float wave = (s + (mid.r - 0.5) * 2.6 + (wide.b - 0.5) * 5.0) * 12.0;
  float ripple = sin(wave) * (1.0 - smoothstep(0.5, 1.7, fwidth(wave))) * (1.0 - gShoreWet * 0.85) * smoothstep(0.3, 0.6, wide.g + mid.b * 0.4 - 0.1);
  c *= 1.0 + ripple * 0.09;
  gShoreRise = ripple * 0.012 + (mid.a * 0.05 + fine.g * 0.03) * (1.0 - gShoreWet);
  // Laisse de mer : deux cordons, celui d'hier plus haut et plus maigre ; varech noir et coquilles.
  float line = 1.0 - smoothstep(0.1, 1.0, abs(s + 11.2 + ragged * 0.9));
  float old = 1.0 - smoothstep(0.0, 0.7, abs(s + 16.5 + ragged * 1.2));
  float bits = smoothstep(0.45, 0.55, fine.g * 0.55 + fine.r * 0.45 + (mid.r - 0.5) * 0.3);
  float weed = max(line * smoothstep(0.3, 0.5, mid.r), old * 0.75 * smoothstep(0.42, 0.58, mid.g)) * bits;
  c = mix(c, vec3(0.05, 0.04, 0.02), weed * 0.86);
  vec2 cell = at * 2.6;
  float pick = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
  float shell = (1.0 - smoothstep(0.06, 0.12, length(fract(cell) - 0.5 + (fract(pick * vec2(17.3, 41.7)) - 0.5) * 0.6))) * step(0.9 - 0.12 * max(line, old), pick);
  c = mix(c, vec3(0.8, 0.74, 0.66), shell * (1.0 - smoothstep(0.2, 0.6, length(fwidth(cell)))) * smoothstep(-22.0, -16.0, s) * 0.9);
  return c;
}`;
