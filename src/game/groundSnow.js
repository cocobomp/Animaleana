// ❄️ La neige au sol, la même règle pour tout ce qui la porte (terrain, sable des carrières, brins d'herbe) : des
// plaques aux bords nets qui s'étendent avec gfx.snow. À 0,3 il ne reste que de vieilles plaques ; vers 0,55 le pré est
// blanc avec l'herbe qui perce ; à 1 tout est couvert. Les passages (cour, chemins, ornières) se dégagent d'abord.

/** Blanc de la neige (linéaire), neutre : la lumière du ciel la bleuit déjà bien assez à l'ombre. */
export const SNOW_RGB = [0.79, 0.785, 0.78];
export const SNOW_WHITE = `vec3(${SNOW_RGB.join(', ')})`;

/**
 * GLSL : snowField(couverture, détail 14 m, détail 53 m) dit de combien la neige dépasse le sol nu (négatif : pas de
 * neige). Les deux lectures de terrainDetail sont celles du terrain (snowDetailUv).
 */
export const SNOW_FIELD = `
vec2 snowDetailUv(vec2 p) { return vec2(p.x * 0.866 - p.y * 0.5, p.x * 0.5 + p.y * 0.866) * 0.071 + 0.37; }
float snowField(float cover, vec4 mid, vec4 wide) {
  return cover * 1.55 - 0.74 + (mid.r - 0.5) * 1.25 + (wide.g - 0.5) * 0.8;
}`;
