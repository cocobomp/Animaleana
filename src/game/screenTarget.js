// Une image à part où la scène se dessine exactement comme à l'écran (mêmes couleurs, même courbe) : les programmes déjà
// prêts resservent. Dans une image ordinaire, three.js en recompile une soixantaine, et le jeu se fige dix secondes.
// Ses couleurs sont celles de l'écran : à la relire, ne pas y repasser la courbe.

import * as THREE from 'three';

const SAMPLES = 4;

export function screenTarget(width, height) {
  const target = new THREE.WebGLRenderTarget(width, height, { samples: SAMPLES, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
  target.isXRRenderTarget = true;
  return target;
}
