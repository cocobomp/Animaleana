// Peau, yeux et cheveux des ados (bouts de shader greffés par avatarTint.js).
// - la lumière entre un peu dans la peau : le passage à l'ombre est doux et tire vers le rouge, au lieu d'un bord gris ;
// - brillance lue sur la carte de Rocketbox : nez, front et lèvres brillent un peu, les joues non ; grain des pores ;
// - yeux mouillés : surface lisse, reflet de fenêtre, haut du globe dans l'ombre de la paupière.
import * as THREE from 'three';

import { HAIR_LIGHT_PARS, HAIR_TANGENT } from './avatarHairCards.js';

/** Jusqu'où la lumière contourne la peau, par couleur (rouge, vert, bleu). */
const SCATTER = 'vec3(0.26, 0.15, 0.11)';
const PORES = 620; // grains par largeur de texture

export const SKIN_HEAD = /* glsl */ `
uniform float skinHead, skinHair; // matière de la tête, des mèches
float skinAmount = 0.0; // part de peau du pixel
float skinGloss = 0.0;
float skinWet = 0.0; // globe de l'œil
float skinHairK = 0.0;
#define HAIR_BLUR 4.0
${HAIR_LIGHT_PARS}float skinHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float skinNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(skinHash(i), skinHash(i + vec2(1.0, 0.0)), f.x), mix(skinHash(i + vec2(0.0, 1.0)), skinHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/** Après la teinture (m, s, r, keep : avatarTint.js). */
export const SKIN_FINISH = /* glsl */ `
  skinAmount = s * (1.0 - max(max(boot, sleeve), max(glove, collar)));
  skinGloss = m.g * skinHead;
  skinWet = keep * skinHead * step(0.2, vMapUv.x) * step(vMapUv.x, 0.35) * step(0.83, vMapUv.y);
  skinHairK = max(skinHair * r, skinHead * r);
  hairStrand = 0.35 + 1.1 * dot(detail, vec3(0.333));
  // Naissance des cheveux : la peau est un peu à leur ombre (le masque lu flou dit s'ils sont tout près).
  float hairNear = texture2D(tintMask, vMapUv, HAIR_BLUR).r - texture2D(tintMask, vMapUv, HAIR_BLUR).b;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.62, 0.56), skinHead * s * smoothstep(0.12, 0.7, hairNear));
  // (et leur bord peint, mêlé de peau claire dans la photo, faisait un liseré pâle : racines plus sombres)
  diffuseColor.rgb *= mix(1.0, mix(0.5, 1.0, smoothstep(0.55, 0.97, hairNear)), skinHead * r);
  // Le blanc de l'œil n'est jamais tout blanc.
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.78, 0.77), skinWet);`;

export const SKIN_ROUGHNESS = /* glsl */ `
roughnessFactor = mix(roughnessFactor, mix(0.62, 0.74 - 0.62 * skinGloss, skinHead), skinAmount);
roughnessFactor = mix(roughnessFactor, 0.85, skinHairK);
roughnessFactor = mix(roughnessFactor, 0.12, skinWet);`;

export const SKIN_NORMAL = /* glsl */ `${HAIR_TANGENT}
if (skinAmount * skinHead > 0.01) {
  vec2 sp = vMapUv * ${PORES.toFixed(1)};
  float seen = 1.0 - smoothstep(0.25, 0.8, max(fwidth(sp.x), fwidth(sp.y)));
  if (seen > 0.0) {
    float h0 = skinNoise(sp);
    vec2 slope = vec2(skinNoise(sp + vec2(0.35, 0.0)) - h0, skinNoise(sp + vec2(0.0, 0.35)) - h0);
    normal = normalize(normal + vec3(slope, 0.0) * 0.3 * seen * skinAmount);
  }
}`;

// Reflet rasant de three.js : sur des mèches vues par la tranche, une bande beige de plastique au bord du crâne et un trait
// clair dans la queue de cheval ; sur l'étoffe, un bord ciré.
const GRAZING = '( material.specularF90 * ( 1.0 - max( 0.92 * skinHairK, 0.6 * clothK ) ) )';

const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}';

/** Éclairage direct de three.js, où la peau reçoit aussi un peu de la lumière qui la contourne. */
export function skinLights() {
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (!chunk.includes(DIFFUSE)) return '#include <lights_physical_pars_fragment>'; // (autre version de three : peau ordinaire)
  return chunk.replaceAll('material.specularF90', GRAZING).replace(DIFFUSE, `// (cheveux : une masse de fils, la lumière passe aussi un peu derrière ; une carte retournée ne devient pas noire)
	vec3 skinReach = ${SCATTER} * skinAmount + vec3(0.6) * skinHairK;
	vec3 skinLit = saturate((vec3(dot(geometryNormal, directLight.direction)) + skinReach) / (1.0 + skinReach));
	irradiance = mix(irradiance, skinLit * directLight.color, max(skinAmount, skinHairK));
	if (skinHairK > 0.01) reflectedLight.directSpecular += directLight.color * skinHairK * hairShine(geometryNormal, geometryViewDir, directLight.direction, material.diffuseColor);
	${DIFFUSE}`);
}
