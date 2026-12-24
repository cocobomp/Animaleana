// Les matières d'une bête à robe de loin (farBody.js) : sa robe calculée, qui apprend à se peindre à plat, et la robe lue
// qui en est tirée. Les deux gardent les réglages de l'espèce (les mêmes uniformes) : la lumière du soir, la tonte ou la
// pluie valent pour l'une comme pour l'autre.

import * as THREE from 'three';

import { addPainting, addReading, readingKey } from './farBodyShader.js';

const { vertexShader, fragmentShader, uniforms } = THREE.ShaderLib.standard;
/** Clé du programme de la robe lue, par robe calculée : la trouver demande d'écrire ce programme en entier. */
const keys = new Map();

/** Ce que three.js compilerait pour la robe coat, avec les retouches de l'espèce. */
export function coatText(coat, retouch = coat.onBeforeCompile) {
  const sh = { vertexShader, fragmentShader, uniforms: { ...uniforms }, defines: { ...coat.defines } };
  retouch.call(coat, sh, null);
  return sh;
}

/** La robe lue de coat (à demander avant teachPainting). maps : les uniformes de ses images. */
export function readCoat(coat, { species, maps }) {
  const { userData, onBeforeCompile: retouch, customProgramCacheKey: keyOf } = coat;
  const readText = (sh, renderer) => {
    retouch.call(coat, sh, renderer);
    addReading(sh, species, maps);
  };
  coat.userData = {}; // (three.js recopierait ses réglages un par un)
  const far = coat.clone();
  coat.userData = userData;
  far.onBeforeCompile = readText;
  // (deux bêtes d'une espèce aux robes différentes ont souvent la même lumière : un seul programme)
  far.customProgramCacheKey = () => {
    const key = `${species}|${keyOf.call(coat)}`;
    if (!keys.has(key)) keys.set(key, `far-body-v1|${species}|${readingKey(coatText(coat, readText))}`);
    return keys.get(key);
  };
  return far;
}

/** La robe calculée apprend à se peindre à plat. farSoon : uniforme de 0 à 1, sa part d'air de loin (farBodyShader.js). */
export function teachPainting(coat, { species, farSoon }) {
  const { onBeforeCompile: retouch, customProgramCacheKey: keyOf } = coat;
  coat.onBeforeCompile = (sh, renderer) => {
    retouch.call(coat, sh, renderer);
    addPainting(sh, species, farSoon);
  };
  coat.customProgramCacheKey = () => `${keyOf.call(coat)}|paint-v1`;
}
