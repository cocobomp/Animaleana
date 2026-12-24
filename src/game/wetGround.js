// La pluie au sol, la même règle pour la terre des chemins et le sable des carrières : tout fonce peu à peu, les creux
// d'abord ; puis l'eau y monte et s'étale. Entre la flaque et la bosse encore sèche, une large bande détrempée : jamais
// d'îlot clair à bord dur au milieu du sol mouillé.

/** Clarté gardée par un sol détrempé, puis sous l'eau (part de sa couleur sèche). */
const SOAKED = 0.54;
const UNDER_WATER = 0.6;

/**
 * GLSL : wetGround(pluie, creux) — x : détrempé (0 à 1), y : sous l'eau (0 à 1). creux : de -0,5 (une bosse) à 0,5 (une
 * ornière). wetTone(x, y) : la clarté qui reste.
 */
export const WET_GROUND = `
vec2 wetGround(float rain, float hollow) {
  float damp = smoothstep(-0.6, 0.2, hollow + rain * 1.35 - 0.85);
  float pool = smoothstep(0.0, 0.08, hollow + rain * 0.34 - 0.46);
  return vec2(damp, pool);
}
float wetTone(vec2 soaked) { return mix(1.0, ${SOAKED.toFixed(2)}, soaked.x) * mix(1.0, ${UNDER_WATER.toFixed(2)}, soaked.y); }`;
