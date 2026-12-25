// Lumière dans le poil des animaux réalistes, ajoutée à celle de la matière (après #include <lights_fragment_end>) :
// - oreilles : peau fine que le soleil traverse, rose orangé, surtout à contre-jour, un peu sur la face à l'ombre ;
// - lustre du pelage : au bord de la silhouette, la lumière du ciel et du soleil passe dans les pointes des poils et
//   les éclaire de la couleur de la robe (un pelage doux et velouté, pas une peau peinte) ;
// - contre-jour (addBackLight) : face à un soleil bas, il traverse les oreilles minces et ourle la silhouette.
// À cet endroit du programme, directLight est encore le soleil, éteint par son ombre portée : pas d'oreille qui luit à
// l'ombre d'une maison, et aucune lecture de plus.
import { gfx } from '../gfx.js';

/** Peau mince de l'oreille : ce qu'elle laisse passer, presque neutre (le soleil du soir est déjà orange). */
const EAR_THROUGH = '(0.05 + 0.6 * diffuseColor.rgb) * vec3(1.0, 0.76, 0.68) * 0.15';

/** Part du soleil bas dans l'ourlet d'un chat ou d'un lapin. */
const SHEEN_BACK = 0.55;

/**
 * Bout de shader de la lumière qui traverse l'oreille : ear, part d'oreille du fragment (expression GLSL, 0..1) ;
 * inner, part de la face intérieure (plus fine) ; k, force.
 */
export const earGlowF = (ear, inner = '0.0', k = '1.0') => /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  float thin = smoothstep(0.3, 0.9, ${ear}) * (0.35 + 0.65 * (${inner})) * (${k});
  if (thin > 0.0) {
    vec3 gL = directLight.direction;
    vec3 gV = normalize(vViewPosition);
    float back = pow(clamp(dot(-gV, gL), 0.0, 1.0), 2.5);
    float wrap = clamp(dot(-normal, gL) * 0.5 + 0.5, 0.0, 1.0);
    reflectedLight.directDiffuse += directLight.color * vec3(1.0, 0.6, 0.5) * thin * (0.06 * wrap + 0.4 * back);
  }
}
#endif`;

/** Bout de shader du lustre du pelage, de force k (expression GLSL). La matière déclare uFine (addFineLight). */
export const furSheenF = (k = '1.0') => /* glsl */ `
{
  float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
  vec3 shL = vec3(0.0);
#if NUM_HEMI_LIGHTS > 0
  shL += hemisphereLights[0].skyColor * 0.35;
#endif
#if NUM_DIR_LIGHTS > 0
  shL += directionalLights[0].color * 0.2 * clamp(dot(normal, directionalLights[0].direction) * 0.5 + 0.5, 0.0, 1.0);
#endif
  reflectedLight.indirectDiffuse += diffuseColor.rgb * fr * shL * (${k});
#if NUM_DIR_LIGHTS > 0
  if (uFine > 0.0) {
    float shBack = clamp(dot(directLight.direction, -normalize(vViewPosition)), 0.0, 1.0);
    reflectedLight.directDiffuse += directLight.color * (0.008 + diffuseColor.rgb) * fr * shBack * shBack * (${SHEEN_BACK} * uFine * (${k}));
  }
#endif
}`;

/** Donne à une robe l'interrupteur des effets fins (uFine : 0 quand l'appareil peine). */
export function addFineLight(sh) {
  sh.uniforms.uFine = gfx.fine;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFine;');
}

/**
 * Contre-jour d'une robe, sauté quand l'appareil peine. ear : part d'oreille du fragment ; through : la lumière qu'elle
 * laisse passer ; rim : force de l'ourlet de la silhouette (expressions GLSL). Pas sur les couches de poil d'un chien.
 */
export function addBackLight(sh, { ear, through = EAR_THROUGH, rim = '' }) {
  addFineLight(sh);
  const edge = rim && `
    float blEdge = 1.0 - clamp(dot(normal, blV), 0.0, 1.0);
    reflectedLight.directDiffuse += blSun * (0.02 + diffuseColor.rgb) * (blEdge * blEdge * blEdge * (${rim}));`;
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0 && ! defined( DOG_SHELL )
if (uFine > 0.0) {
  vec3 blV = normalize(vViewPosition);
  float blBack = clamp(dot(directLight.direction, -blV), 0.0, 1.0);
  if (blBack > 0.0) {
    vec3 blSun = directLight.color * (blBack * blBack * uFine);
    reflectedLight.directDiffuse += blSun * ${through} * (${ear});${edge}
  }
}
#endif`);
}
