// Un mur clair à l'ombre n'est pas bleu ciel : il voit aussi le sol, l'herbe et la cour au soleil, qui lui renvoient une
// lumière neutre et un peu chaude. On rend cette part à la lumière d'ambiance des surfaces dressées (façades, bois peint).

/** Part de la lumière d'ambiance qui vient du sol, et sa teinte. */
const BOUNCE = { share: 0.62, tint: [1.05, 1.0, 0.9] };

/**
 * À placer juste avant <lights_fragment_end>. upright (GLSL, 0 à 1) : 1 pour un mur, 0 pour un toit ; open (GLSL, 0 à 1) :
 * ce qui reste de lumière d'ambiance dans les recoins (wallShade.js).
 */
export const shadeBounce = (upright, open = '1.0') => `{
  vec3 fromGround = vec3(${BOUNCE.tint.map((v) => v.toFixed(2)).join(', ')});
  vec3 luma = vec3(0.2126, 0.7152, 0.0722);
  float share = ${BOUNCE.share.toFixed(2)} * (${upright});
  float open = ${open};
  irradiance = mix(irradiance, dot(irradiance, luma) * fromGround, share) * open;
  iblIrradiance = mix(iblIrradiance, dot(iblIrradiance, luma) * fromGround, share) * open;
  radiance *= open;
}
#include <lights_fragment_end>`;

// Les planches de rive et les encadrements sont presque tous dressés.
const BOARDS_UPRIGHT = '0.85';

/** Boiserie unie (encadrements, bandeaux, planches de rive) : à l'ombre, la même lumière que le mur qui la porte. */
export function bounceInShade(material) {
  material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', shadeBounce(BOARDS_UPRIGHT));
  };
  material.customProgramCacheKey = () => 'shade-bounce';
  return material;
}
