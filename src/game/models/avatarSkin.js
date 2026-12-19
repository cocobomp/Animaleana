// Peau, yeux et cheveux des ados (bouts de shader greffés par avatarTint.js).
// - la lumière entre un peu dans la peau : le passage à l'ombre est doux et tire vers le rouge, au lieu d'un bord gris ;
// - brillance lue sur la carte de Rocketbox : nez, front et lèvres brillent un peu, les joues non ; grain des pores ;
// - yeux mouillés : surface lisse, reflet de fenêtre, haut du globe dans l'ombre de la paupière.
import * as THREE from 'three';

/** Jusqu'où la lumière contourne la peau, par couleur (rouge, vert, bleu). */
const SCATTER = 'vec3(0.34, 0.14, 0.08)';
const PORES = 620; // grains par largeur de texture

export const SKIN_HEAD = /* glsl */ `
uniform float skinHead, skinHair; // matière de la tête, des mèches
float skinAmount = 0.0; // part de peau du pixel
float skinGloss = 0.0;
float skinWet = 0.0; // globe de l'œil
float skinHairK = 0.0;
float skinHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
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
  // Le blanc de l'œil n'est jamais tout blanc.
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.78, 0.77), skinWet);`;

export const SKIN_ROUGHNESS = /* glsl */ `
roughnessFactor = mix(roughnessFactor, mix(0.62, 0.74 - 0.62 * skinGloss, skinHead), skinAmount);
roughnessFactor = mix(roughnessFactor, 0.5, skinHairK);
roughnessFactor = mix(roughnessFactor, 0.12, skinWet);`;

export const SKIN_NORMAL = /* glsl */ `
if (skinAmount * skinHead > 0.01) {
  vec2 sp = vMapUv * ${PORES.toFixed(1)};
  float seen = 1.0 - smoothstep(0.25, 0.8, max(fwidth(sp.x), fwidth(sp.y)));
  if (seen > 0.0) {
    float h0 = skinNoise(sp);
    vec2 slope = vec2(skinNoise(sp + vec2(0.35, 0.0)) - h0, skinNoise(sp + vec2(0.0, 0.35)) - h0);
    normal = normalize(normal + vec3(slope, 0.0) * 0.3 * seen * skinAmount);
  }
}`;

const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}';

/** Éclairage direct de three.js, où la peau reçoit aussi un peu de la lumière qui la contourne. */
export function skinLights() {
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (!chunk.includes(DIFFUSE)) return '#include <lights_physical_pars_fragment>'; // (autre version de three : peau ordinaire)
  return chunk.replace(DIFFUSE, `vec3 skinReach = ${SCATTER} * skinAmount;
	vec3 skinLit = saturate((vec3(dot(geometryNormal, directLight.direction)) + skinReach) / (1.0 + skinReach));
	irradiance = mix(irradiance, skinLit * directLight.color, skinAmount);
	${DIFFUSE}`);
}
