// Paupières du chat, fermées : une ligne sombre et courbe, un peu plus haute au coin extérieur, comme sur un vrai chat qui
// dort. Sans elle, la paupière baissée était une bille lisse cernée de noir : des yeux blancs. (Géométrie : lidGeometry,
// catReal.js ; matière : catLidMaterial, catCoat.js.)

/** Demi-largeur d'une paupière (rad) : au-delà des coins de l'œil, sinon l'iris du persan dépassait au coin extérieur. */
export const LID_HALF = 1.4;
/** Où se ferme l'œil (rad, repère de la paupière : 0 en haut du globe, 0,57 à mi-hauteur une fois fermée). */
const LINE = { at: 0.6, rise: 0.12, curve: 0.16, half: 0.085 };

/** Au sommet : lidAt = bord sombre (1 au bord), distance au milieu vers le coin extérieur (rad), hauteur (rad). */
export const LID_COMMON_V = 'attribute vec3 lidAt;\nvarying vec3 vLidAt;';
export const LID_COMMON_F = 'varying vec3 vLidAt;';

/**
 * Teinte de la paupière : à l'ombre du sourcil et du grain comme le poil autour (lisse et claire, c'était une coquille
 * d'œuf) ; bord sombre tant que l'œil est entrouvert ; fermé, la ligne, fine aux coins.
 */
export const LID_COLOR_F = /* glsl */ `
{
  float line = ${LINE.at} - ${LINE.rise} * vLidAt.y - ${LINE.curve} * vLidAt.y * vLidAt.y;
  float corner = clamp(1.0 - vLidAt.y * vLidAt.y / 1.45, 0.0, 1.0);
  float wide = ${LINE.half} * (0.35 + 0.65 * corner);
  float soft = max(0.03, fwidth(vLidAt.z));
  float shut = cShut * step(0.001, corner) * (1.0 - smoothstep(wide, wide + soft, abs(vLidAt.z - line)));
  float fold = cShut * smoothstep(0.34, 0.02, line - vLidAt.z) * step(vLidAt.z, line); // (l'ombre au-dessus de la ligne)
  diffuseColor.rgb *= mix(0.72, 0.94, cShut) * (0.8 + 0.4 * cmpNoise(vCmpPos * 1400.0));
  diffuseColor.rgb *= mix(1.0, 0.1, smoothstep(0.0, 1.0, vLidAt.x));
  diffuseColor.rgb *= (1.0 - 0.18 * fold) * (1.0 - 0.86 * shut);
}`;
