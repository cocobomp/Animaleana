// 💧 Le pelage mouillé d'un nouveau-né (la naissance, src/ui/minigames/birth3d.js) : plus sombre et luisant, il s'éclaircit
// à mesure qu'on le sèche. Le chien, le chat, le lapin (cWet) et le cheval (hSweat) ont déjà le leur dans leur pelage ;
// les moutons, les chèvres et les vaches reçoivent ici le même, en deux lignes de programme.

import * as THREE from 'three';

/** Mouillé (0 à 1), pour un pelage qui n'a pas encore cet état. */
export const wetUniforms = () => ({ rbWet: { value: new THREE.Vector4(0, 0, 0, 0) } });

const DARKER = 0.42;
const SHINY = 0.36; // (rugosité d'un poil trempé)

/** Ajoute l'état mouillé à un programme de pelage (onBeforeCompile). */
export function addWet(sh) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec4 rbWet;')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
diffuseColor.rgb *= 1.0 - ${DARKER.toFixed(2)} * rbWet.x;
roughnessFactor = mix(roughnessFactor, ${SHINY.toFixed(2)}, rbWet.x);`);
}

/** Donne cet état au modèle : model.setWet(k), de 0 (sec) à 1 (trempé). */
export function giveWet(model, uniforms) {
  const u = uniforms.cWet ?? uniforms.hSweat ?? uniforms.rbWet;
  model.setWet = (k) => {
    if (u.value.isVector4) u.value.x = k;
    else u.value = k;
  };
}

/** Mouille ce petit d'une scène (duo.js), quelle que soit son espèce : le chien a son réglage dans son animation. */
export function setSoaked(unit, k) {
  if (unit.a.species === 'dog') unit.pst.wet = k;
  else unit.model.setWet?.(k);
}
