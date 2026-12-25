// L'étoffe des personnages (bouts de shader) : à cinq mètres, on doit reconnaître un sweat en coton et un jean, même foncés.
// - Plis : les photos de Rocketbox en sont pleines (couleur et relief), mais ils se perdaient, surtout sur une couleur
//   foncée. Chaque pixel est comparé à son voisinage (la même texture, lue floue) : le creux s'assombrit, l'arête s'éclaire.
// - Fil : chiné du coton, fils verticaux du jean, qui s'effacent de loin.
// - Une étoffe noire renvoie encore 4 % de la lumière ; en dessous, le réglage des couleurs de la ferme l'écrasait à zéro.
// - Bord : les fibres prennent la lumière du ciel en silhouette (gfx.skyRim), plus vers le haut que vers le bas.
import { gfx } from '../gfx.js';
import { WEAR_HEAD, wearUniforms } from './avatarWear.js';

const LUMA = 'vec3(0.2126, 0.7152, 0.0722)';
/** Plus sombre que ça (luminance), une étoffe est éclaircie d'une part de l'écart. */
const DARK = 0.062;
const DARK_LIFT = 0.8;
/** Relief des plis (× celui de la texture). */
const RELIEF = 2.1;
/** Flou de la texture qui sert de voisinage (niveaux de mipmap). */
const AROUND = 3.4;

export const CLOTH_HEAD = /* glsl */ `
uniform vec3 clothSky;
uniform float uFine;
float clothK = 0.0; // part d'étoffe du pixel
/** Lumière du ciel, à peine bleue (hue : part de sa teinte) : tout à fait bleue, elle salissait le vert et le brun. */
vec3 softSky(float hue) { return mix(vec3(dot(clothSky, vec3(0.3333))), clothSky, hue); }
/** Bord tourné vers un soleil bas que l'on a en face (n : sans les plis, qui en faisaient du cuir mouillé). */
float backRim(vec3 n, vec3 v, vec3 l) {
  float edge = 1.0 - saturate(dot(n, v));
  float back = saturate(-dot(l, v));
  return edge * edge * edge * back * back * saturate(dot(n, l) * 0.5 + 0.5);
}
float clothHash(vec2 p) { return fract(sin(dot(p, vec2(27.17, 113.5))) * 43758.5453); }
float clothNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(clothHash(i), clothHash(i + vec2(1.0, 0.0)), f.x), mix(clothHash(i + vec2(0.0, 1.0)), clothHash(i + vec2(1.0, 1.0)), f.x), f.y) - 0.5;
}
/** Grain qui s'efface quand il devient plus fin qu'un pixel. */
float clothGrain(vec2 p) {
  vec2 w = fwidth(p);
  return clothNoise(p) * (1.0 - smoothstep(0.35, 1.1, max(w.x, w.y)));
}
/** Ce qu'une étoffe de couleur c (dans son ensemble) renvoie en plus si elle est presque noire : de sa propre teinte. */
vec3 clothLift(vec3 c, float k) {
  float l = dot(c, ${LUMA});
  vec3 hue = mix(vec3(0.95, 1.0, 1.08), c / max(l, 0.002), smoothstep(0.0, 0.012, l) * 0.75);
  return hue * (${DARK_LIFT.toFixed(2)} * k * max(0.0, ${DARK.toFixed(3)} - l));
}
/** Plis et fil. d : détail du pixel (moyenne 1) ; around : son voisinage ; dark : étoffe foncée ; denim : jean. */
vec3 clothDetail(vec3 d, float around, vec2 uv, float dark, float denim) {
  float l = dot(d, ${LUMA});
  float fold = clamp(l / max(around, 0.08), 0.5, 1.55);
  float shade = pow(fold, mix(0.3, 0.9, dark)) * pow(clamp(around, 0.35, 1.7), 0.3 * dark);
  // (les ombres peintes d'un tissu foncé, reteint en clair, faisaient des taches : les écarts se tassent)
  d *= (1.0 + (l - 1.0) / (1.0 + abs(l - 1.0) * mix(1.8, 0.4, dark))) / max(l, 0.04);
  l = dot(d, ${LUMA});
  float thread = mix(clothGrain(uv * vec2(150.0, 150.0)) * 0.2 + clothGrain(uv * 420.0) * 0.22, clothGrain(uv * vec2(340.0, 46.0)) * 0.34 + clothGrain(uv * vec2(700.0, 160.0)) * 0.22, denim);
  return mix(d, vec3(l), 0.9 * denim) * shade * (1.0 + thread * mix(0.6, 1.0, dark));
}
`;

/** Étoffe foncée (0 à 1) d'après sa couleur. */
export const CLOTH_DARK = `(1.0 - smoothstep(0.03, 0.3, dot(tint, ${LUMA})))`;

/** Après la normale de la carte : plis plus marqués. */
export const CLOTH_NORMAL = /* glsl */ `
normal = normalize(nonPerturbedNormal + (normal - nonPerturbedNormal) * mix(1.0, ${RELIEF.toFixed(2)}, clothK));`;

/** Coton et jean sont mats : un pli luisant, sur une couleur foncée, faisait du cuir. */
export const CLOTH_ROUGHNESS = `
roughnessFactor = max(roughnessFactor, 0.95 * clothK);`;

/** Après l'éclairage : le bord des étoffes, dans la lumière du ciel et face à un soleil bas. */
export const CLOTH_LIGHT = /* glsl */ `
{
  float facing = saturate(dot(normal, normalize(vViewPosition)));
  float up = 0.5 + 0.5 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  float fuzz = pow(1.0 - facing, 2.4) * (0.35 + 0.65 * up);
  reflectedLight.indirectDiffuse += clothK * fuzz * softSky(0.4) * (vec3(0.15) + diffuseColor.rgb);
#if NUM_DIR_LIGHTS > 0
  // (directLight : encore le soleil, éteint par son ombre portée)
  if (uFine * clothK > 0.0) reflectedLight.directDiffuse += directLight.color * (vec3(0.11) + 0.9 * diffuseColor.rgb) * (uFine * clothK * backRim(nonPerturbedNormal, normalize(vViewPosition), directLight.direction));
#endif
}`;

/** Lumière du ciel, partagée avec la robe des chevaux ; effets fins de l'appareil. */
export const clothUniforms = () => ({ clothSky: gfx.skyRim, uFine: gfx.fine });

const PLAIN_COLOR = /* glsl */ `
{
  clothK = 1.0;
  vec3 around = texture2D(map, vMapUv, ${AROUND.toFixed(1)}).rgb;
  float wear = wearPart(diffuseColor.rgb, vMapUv);
  diffuseColor.rgb = mix(diffuseColor.rgb, wearTint(diffuseColor.rgb), wear);
  around = mix(around, wearTint(around), wear);
  float mean = dot(around, ${LUMA});
  float dark = 1.0 - smoothstep(0.03, 0.3, mean);
  float fold = clamp(dot(diffuseColor.rgb, ${LUMA}) / max(mean, 0.004), 0.5, 1.6);
  diffuseColor.rgb = (diffuseColor.rgb + clothLift(around, 1.0) * fold) * pow(fold, mix(0.15, 0.55, dark)) * (1.0 + clothGrain(vMapUv * 260.0) * 0.16 * dark);
}`;

/** Voisinage d'un pixel dans la texture de détail (gain : sa moyenne). */
export const CLOTH_AROUND = `dot(texture2D(map, vMapUv, ${AROUND.toFixed(1)}).rgb, ${LUMA}) / tintGain`;

/**
 * Habits d'un enfant ou d'un adulte (textures d'origine, sans masque) : mêmes plis, même bord. wear : la couleur de son
 * haut { id (personnage), color }, ou rien pour celle d'origine (avatarWear.js).
 */
export function clothMaterial(material, wear = {}) {
  const wearing = wearUniforms(wear.id, wear.color);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, clothUniforms(), wearing);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${CLOTH_HEAD}${WEAR_HEAD}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${PLAIN_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${CLOTH_ROUGHNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${CLOTH_NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${CLOTH_LIGHT}`);
  };
  material.customProgramCacheKey = () => 'avatarCloth';
  return material;
}
