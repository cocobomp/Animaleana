// Neige posée sur le dessus des choses en hiver (branches, rochers, toits, clôtures) : les faces tournées vers le ciel
// blanchissent, d'autant plus qu'elles sont à plat. Se greffe sur le shader d'une MeshStandardMaterial (après son
// relief, avant l'éclairage), en gardant ce qu'un autre onBeforeCompile (vent, photo des façades…) y a déjà mis.

import * as THREE from 'three';

const SNOW_RGB = [0.86, 0.89, 0.93]; // (linéaire : un blanc un peu bleuté, qui ne brûle pas au soleil)

/**
 * Blanchit le dessus de material. opts : threshold (0 à 1 : à partir de quelle pente la neige tient ; 0 = partout
 * sauf les faces verticales) et amount (0 à 1).
 */
export function snowCap(material, { threshold = 0.45, amount = 1 } = {}) {
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, renderer) => {
    before?.call(material, sh, renderer);
    // (après le relief, quel qu'il soit, et avant l'éclairage)
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // (normale du monde : la vue est une rotation, sa transposée la défait)
  vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  float snowK = smoothstep(${threshold.toFixed(3)}, ${Math.min(1, threshold + 0.25).toFixed(3)}, wN.y) * ${amount.toFixed(3)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SNOW_RGB.join(', ')}), snowK);
}`);
  };
  material.customProgramCacheKey = () => `${beforeKey.call(material)}-snow${threshold}-${amount}`;
  return material;
}

export const SNOW_COLOR = new THREE.Color().setRGB(...SNOW_RGB);
