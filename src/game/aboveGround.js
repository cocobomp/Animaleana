// Le sol vu de haut (plan de la ferme) : à cinquante mètres, les brins et le relief fin s'effacent et l'herbe devient un
// nuage flou. On y dessine alors les touffes, une à une, et les mottes de la terre : claires du côté du soleil, sombres de
// l'autre et à leur pied.
// Rien ne change, et rien n'est calculé, quand la caméra suit le personnage.

/** Élévation du regard (sinus) et distance (m) où ce détail apparaît. */
const ABOVE = { sine: [0.6, 0.8], from: [14, 30] };
// Touffes, grosses touffes, mottes de terre : combien par mètre, lumière du côté du soleil, ombre à leur pied.
const TUFT = { perMetre: 1.7, sun: 0.26, foot: 0.3 };
const CLUMP = { perMetre: 0.55, sun: 0.13, foot: 0.16 };
const CLOD = { perMetre: 2.3, sun: 0.12, foot: 0.08 };
const MEAN = 1.1; // (les pieds sombres assombriraient le pré d'autant)

/** GLSL : d'où vient le soleil, à plat (sunAt). À placer dans main, où les lumières sont connues. */
export const SUN_AT = `vec2 sunAt = vec2(0.7, 0.7);
#if NUM_DIR_LIGHTS > 0
sunAt = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xz + 1e-4);
#endif`;

const shadeOf = ({ perMetre, sun, foot }) => `tuftShade(at * ${perMetre.toFixed(2)}, sun, ${sun.toFixed(2)}, ${foot.toFixed(2)}, smoothstep(0.45, 0.2, pixel * ${perMetre.toFixed(2)}))`;

/** GLSL : fromAbove(col, xz, sun, dA, grass, soil) renvoie la couleur du sol, touffes et mottes dessinées ; grass, soil : parts (0 à 1) de pré et de terre. */
export const FROM_ABOVE = `
// Lumière des touffes en p (une par case, de travers) ; kept : 0 quand elles sont plus petites qu'un pixel ou deux.
float tuftShade(vec2 p, vec2 sun, float bright, float foot, float kept) {
  vec2 corner = floor(p - 0.5);
  float body = 0.0;
  float lit = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 g = corner + vec2(mod(float(i), 2.0), floor(float(i) * 0.5));
    vec3 h = fract(sin(vec3(dot(g, vec2(127.1, 311.7)), dot(g, vec2(269.5, 183.3)), dot(g, vec2(113.5, 271.9)))) * 43758.5453);
    vec2 d = (p - g - 0.5 - (h.xy - 0.5) * 0.5) / (0.45 + 0.27 * h.z);
    float dome = 1.0 - dot(d, d);
    if (dome > body) { body = dome; lit = dot(d, sun) + (h.z - 0.5) * 0.6; }
  }
  return 1.0 + (lit * bright - foot * smoothstep(0.55, 0.0, body)) * kept;
}

vec3 fromAbove(vec3 col, vec2 xz, vec2 sun, vec4 dA, float grass, float soil) {
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  float pixel = length(fwidth(xz));
  float above = smoothstep(${ABOVE.sine[0].toFixed(2)}, ${ABOVE.sine[1].toFixed(2)}, dot(normalize(vViewPosition), up)) * smoothstep(${ABOVE.from[0].toFixed(1)}, ${ABOVE.from[1].toFixed(1)}, length(vViewPosition));
  if (above < 0.01) return col;
  vec2 at = xz + (dA.rg - 0.5) * 0.9;
  if (grass > 0.01) col *= mix(1.0, ${shadeOf(TUFT)} * ${shadeOf(CLUMP)} * ${MEAN.toFixed(2)}, above * grass);
  if (soil > 0.01) col *= mix(1.0, ${shadeOf(CLOD)}, above * soil);
  return col;
}`;
