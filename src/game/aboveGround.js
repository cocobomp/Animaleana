// Le sol vu de haut (plan de la ferme) : à cinquante mètres, les brins et le relief fin des photos s'effacent et le pré
// devient un nuage flou. On y dessine alors le grain de l'herbe et de la terre à plusieurs tailles, éclairé comme un
// relief : clair du côté du soleil, sombre de l'autre et dans les creux.
// Rien ne change, et rien n'est calculé, quand la caméra suit le personnage.

/** Élévation du regard (sinus) et distance (m) où ce détail apparaît. */
const ABOVE = { sine: [0.6, 0.8], from: [14, 30] };
// Grains du plus fin au plus large : combien par mètre, lumière sur la pente, ombre des creux.
const TURF = [
  { perMetre: 7.3, slope: 0.24, hollow: 0.32 },
  { perMetre: 3.1, slope: 0.22, hollow: 0.32 },
  { perMetre: 1.3, slope: 0.12, hollow: 0.24 },
  { perMetre: 0.47, slope: 0.09, hollow: 0.14 },
];
const SOIL = [
  { perMetre: 6.1, slope: 0.09, hollow: 0.1 },
  { perMetre: 2.3, slope: 0.07, hollow: 0.07 },
  { perMetre: 0.7, slope: 0.06, hollow: 0.08 },
];
// Un grain s'efface entre ces deux tailles de pixel (en grains) : plus petit, il scintillerait.
const VANISH = [0.35, 0.8];

/** GLSL : d'où vient le soleil, à plat (sunAt). À placer dans main, où les lumières sont connues. */
export const SUN_AT = `vec2 sunAt = vec2(0.7, 0.7);
#if NUM_DIR_LIGHTS > 0
sunAt = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xz + 1e-4);
#endif`;

/** Un grain (GLSL), tourné de travers pour que son quadrillage ne se voie pas ; k : son rang. */
function grain({ perMetre, slope, hollow }, k) {
  const [c, s] = [Math.cos(0.6 + k * 1.1), Math.sin(0.6 + k * 1.1)].map((v) => v.toFixed(3));
  const turned = (v) => `vec2(dot(${v}, vec2(${c}, -(${s}))), dot(${v}, vec2(${s}, ${c})))`;
  const kept = `(1.0 - smoothstep(${VANISH[0].toFixed(2)}, ${VANISH[1].toFixed(2)}, pixel * ${perMetre.toFixed(2)}))`;
  return `grainLight(${turned('at')} * ${perMetre.toFixed(2)} + ${(k * 17).toFixed(1)}, ${turned('sun')}, ${slope.toFixed(2)}, ${hollow.toFixed(2)}) * ${kept}`;
}
const relief = (grains) => `1.0 + ${grains.map(grain).join(' + ')}`;

/**
 * GLSL : seenFromAbove() dit si l'on regarde d'en haut (0 à 1) ; fromAbove(col, xz, sun, dA, parts, above) renvoie la
 * couleur du sol, grain dessiné ; parts : pré et terre (0 à 1).
 */
export const FROM_ABOVE = `
// Lumière d'un grain en p : un bruit lissé, sa pente face au soleil, l'ombre de ses creux.
float grainLight(vec2 p, vec2 sun, float slope, float hollow) {
  vec2 cell = floor(p);
  vec2 f = p - cell;
  vec4 across = mod(cell.x + vec4(0.0, 1.0, 0.0, 1.0), 289.0);
  vec4 along = mod(cell.y + vec4(0.0, 0.0, 1.0, 1.0), 289.0);
  vec4 h = fract(sin(across * 127.1 + along * 311.7) * 43758.5453);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 rise = vec2(h.y - h.x, h.z - h.x);
  float twist = h.x - h.y - h.z + h.w;
  float level = h.x + dot(rise, u) + twist * u.x * u.y;
  vec2 tilt = 6.0 * f * (1.0 - f) * (rise + twist * u.yx);
  return (level - 0.5) * hollow - dot(tilt, sun) * slope;
}

float seenFromAbove() {
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  return smoothstep(${ABOVE.sine[0].toFixed(2)}, ${ABOVE.sine[1].toFixed(2)}, dot(normalize(vViewPosition), up)) * smoothstep(${ABOVE.from[0].toFixed(1)}, ${ABOVE.from[1].toFixed(1)}, length(vViewPosition));
}

vec3 fromAbove(vec3 col, vec2 xz, vec2 sun, vec4 dA, vec2 parts, float above) {
  float pixel = length(fwidth(xz));
  if (above < 0.01) return col;
  vec2 at = xz + (dA.rg - 0.5) * 0.3;
  if (parts.x > 0.01) col *= mix(1.0, ${relief(TURF)}, above * parts.x);
  if (parts.y > 0.01) col *= mix(1.0, ${relief(SOIL)}, above * parts.y);
  return col;
}`;
