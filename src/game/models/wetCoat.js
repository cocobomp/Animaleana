// 💧 Le pelage mouillé d'un nouveau-né (la naissance, src/ui/minigames/birth3d.js) : plus sombre et luisant, il s'éclaircit
// à mesure qu'on le sèche. Le chien, le chat et le lapin (cWet) ont déjà le leur dans leur pelage ; le cheval, les
// moutons, les chèvres et les vaches reçoivent ici le même, en deux lignes de programme.

import * as THREE from 'three';

/** Mouillé (0 à 1), pour un pelage qui n'a pas encore cet état. */
export const wetUniforms = () => ({ rbWet: { value: new THREE.Vector4(0, 0, 0, 0) } });

const DARKER = 0.5;
const SHINY = 0.3; // (rugosité d'un poil trempé)
/** Le mouillé d'un bain (cWet) reste léger ; un nouveau-né est trempé. */
const SOAKED = 1.45;

/** Ajoute l'état mouillé à un programme de pelage (onBeforeCompile). isDeclared : ce pelage déclare déjà ses réglages. */
export function addWet(sh, { isDeclared = false } = {}) {
  if (!isDeclared) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 rbWet;');
  // (avant l'alpha : les mèches sont peintes de cette couleur-là, furCardShader.js)
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <alphamap_fragment>', `diffuseColor.rgb *= 1.0 - ${DARKER.toFixed(2)} * rbWet.x;\n#include <alphamap_fragment>`)
    .replace('#include <metalnessmap_fragment>', `roughnessFactor = mix(roughnessFactor, ${SHINY.toFixed(2)}, rbWet.x);\n#include <metalnessmap_fragment>`);
}

/** L'état mouillé, pour que les mèches se repeignent quand il change (FurCards, watch). */
export const wetStamp = (uniforms) => uniforms.rbWet.value.x.toFixed(2);

/** Donne cet état au modèle : model.setWet(k), de 0 (sec) à 1 (trempé). */
export function giveWet(model, uniforms) {
  const { rbWet, cWet } = uniforms;
  model.setWet = (k) => {
    if (rbWet) rbWet.value.x = k;
    else cWet.value = k * SOAKED;
  };
}

/** Mouille ce petit d'une scène (duo.js), quelle que soit son espèce : le chien a son réglage dans son animation. */
export function setSoaked(unit, k) {
  if (unit.a.species === 'dog') unit.pst.wet = k * SOAKED;
  else unit.model.setWet?.(k);
}
