// Oreilles des animaux réalistes (chats, lapins) : peau fine que la lumière du soleil traverse, rose orangé, surtout
// quand le soleil est derrière elles (contre-jour), un peu sur la face à l'ombre. Ajouté à la lumière diffuse de la
// matière (après #include <lights_fragment_end>) ; ear : part d'oreille du fragment (expression GLSL, 0..1), inner :
// part de la face intérieure (plus fine, plus rose), k : force.

/** Bout de shader de la lumière qui traverse l'oreille. */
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
