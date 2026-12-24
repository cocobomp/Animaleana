// Sol mouillé : l'eau renvoie le ciel, mais un ciel de pluie n'éblouit pas. Sans ce frein, la terre battue et les
// flaques viraient au blanc face au soleil caché : on aurait dit de la neige. Les flaques gardent plus de reflet.

const KEPT = { damp: 0.2, pool: 0.5 }; // (part des reflets gardée : sol trempé, flaque)

/** Freine les reflets d'un sol selon gWet, que son shader déclare déjà. pool : sa variable de flaque (0 à 1). */
export function calmWetGlare(shader, pool = '0.0') {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
float wetKept = mix(1.0, mix(${KEPT.damp.toFixed(2)}, ${KEPT.pool.toFixed(2)}, ${pool}), gWet);
reflectedLight.indirectSpecular *= wetKept;
reflectedLight.directSpecular *= wetKept;`);
}
