// Sol mouillé : l'eau renvoie le ciel, mais un ciel de pluie n'éblouit pas. Sans ce frein, la terre battue virait au blanc
// face au soleil caché : on aurait dit de la neige. Une flaque, elle, garde tout son reflet : ce qu'on y voit, ce sont les
// arbres et les collines du tour d'horizon (envHorizon.js) ; sans eux, elle blanchirait aussi.

const KEPT = { damp: 0.2, pool: 1 }; // (part des reflets gardée : sol trempé, flaque)
// Clarté qu'un reflet approche sans la dépasser : un peu de ciel gris sur la terre trempée, le ciel entier dans une flaque.
const BRIGHTEST = { damp: 0.18, pool: 0.95 };

/** GLSL : la valeur du sol trempé, puis celle de la flaque, selon la variable pool (0 à 1). */
const between = ({ damp, pool }, share) => `mix(${damp.toFixed(2)}, ${pool.toFixed(2)}, ${share})`;

/** Freine les reflets d'un sol selon gWet, que son shader déclare déjà. pool : sa variable de flaque (0 à 1). */
export function calmWetGlare(shader, pool = '0.0') {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
float wetKept = mix(1.0, ${between(KEPT, pool)}, gWet);
float wetTop = ${between(BRIGHTEST, pool)};
float wetLight = luminance(reflectedLight.indirectSpecular + reflectedLight.directSpecular) * wetKept + 1e-4;
wetKept *= mix(1.0, wetTop * (1.0 - exp(-wetLight / wetTop)) / wetLight, gWet);
reflectedLight.indirectSpecular *= wetKept;
reflectedLight.directSpecular *= wetKept;`);
}
