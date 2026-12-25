// Une image à part où la scène se dessine exactement comme à l'écran (mêmes couleurs, même courbe) : les programmes déjà
// prêts resservent. Dans une image ordinaire, three.js en recompile une soixantaine, et le jeu se fige dix secondes.
// Ses couleurs sont celles de l'écran : à la relire, ne pas y repasser la courbe.

import * as THREE from 'three';

import { gfx } from './gfx.js';

const SAMPLES = 4; // (comme l'écran : sans eux, les crins et les rameaux nus, posés par part de point, y seraient pleins)

export function screenTarget(width, height) {
  const target = new THREE.WebGLRenderTarget(width, height, { samples: gfx.msaa ? SAMPLES : 0, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
  target.isXRRenderTarget = true;
  return target;
}
