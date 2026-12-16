// Lumière dans le poil des animaux réalistes (chats, lapins), ajoutée à la lumière de la matière (après
// #include <lights_fragment_end>) :
// - oreilles : peau fine que le soleil traverse, rose orangé, surtout à contre-jour, un peu sur la face à l'ombre ;
// - lustre du pelage : au bord de la silhouette, la lumière du ciel et du soleil passe dans les pointes des poils et
//   les éclaire de la couleur de la robe (un pelage doux et velouté, pas une peau peinte).

/**
 * Bout de shader de la lumière qui traverse l'oreille : ear, part d'oreille du fragment (expression GLSL, 0..1) ;
 * inner, part de la face intérieure (plus fine) ; k, force.
 */
export const earGlowF = (ear, inner = '0.0', k = '1.0') => /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  float thin = smoothstep(0.3, 0.9, ${ear}) * (0.35 + 0.65 * (${inner})) * (${k});
  if (thin > 0.0) {
    vec3 gL = directionalLights[0].direction;
    vec3 gV = normalize(vViewPosition);
    float back = pow(clamp(dot(-gV, gL), 0.0, 1.0), 2.5);
    float wrap = clamp(dot(-normal, gL) * 0.5 + 0.5, 0.0, 1.0);
    reflectedLight.directDiffuse += directionalLights[0].color * vec3(1.0, 0.5, 0.42) * thin * (0.06 * wrap + 0.4 * back);
  }
}
#endif`;

/** Bout de shader du lustre du pelage, de force k (expression GLSL). */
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
}`;
