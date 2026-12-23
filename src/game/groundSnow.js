// ❄️ La neige au sol, la même règle pour tout ce qui la porte (terrain, sable des carrières, brins d'herbe) : des
// plaques aux bords nets qui s'étendent avec gfx.snow. À 0,3 il ne reste que de vieilles plaques ; vers 0,55 le pré est
// blanc avec l'herbe qui perce ; à 1 tout est couvert. Les passages (cour, chemins, ornières) se dégagent d'abord.

/** Blanc de la neige (linéaire), presque neutre : la lumière du ciel la bleuit déjà. */
export const SNOW_WHITE = 'vec3(0.76, 0.765, 0.785)';

/**
 * GLSL : snowField(couverture, détail 14 m, détail 53 m, place) dit de combien la neige dépasse le sol nu (négatif :
 * pas de neige). Un bruit sans répétition (3 à 80 m) fait des coins bien blancs et d'autres presque
 * dégagés : vu d'en haut, la trame des plaques ne se répète pas. snowTrail(place) : pistes qui serpentent (0 à 1), là où
 * passent les bêtes. Les deux lectures de terrainDetail sont celles du terrain (snowDetailUv).
 */
export const SNOW_FIELD = `
vec2 snowDetailUv(vec2 p) { return vec2(p.x * 0.866 - p.y * 0.5, p.x * 0.5 + p.y * 0.866) * 0.071 + 0.37; }
float snowHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float snowNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), f.x), mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float snowTrail(vec2 p) {
  float line = abs(snowNoise(p * 0.045 + 7.0) * 0.8 + snowNoise(p * 0.13) * 0.2 - 0.5);
  return 1.0 - smoothstep(0.008, 0.022, line);
}
float snowField(float cover, vec4 mid, vec4 wide, vec2 p) {
  float region = snowNoise(p * 0.031 + 3.0) * 0.6 + snowNoise(p * 0.0125 + 11.0) * 0.4 - 0.5;
  float patchy = snowNoise(p * 0.12 + 5.0) * 0.6 + snowNoise(p * 0.31) * 0.4 - 0.5;
  return cover * 1.6 - 0.86 + (mid.r - 0.5) * 0.65 + (wide.g - 0.5) * 0.45 + patchy * 0.8 + region * 0.55;
}`;
