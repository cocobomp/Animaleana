// L'écorce des racines, des souches et des grosses branches couchées : la photo d'écorce des arbres (bareTree.js) suit leur
// longueur, et non la hauteur du tronc.

import * as THREE from 'three';

import { snowCap } from '../models/snowCap.js';
import { BARK_TEX, sharedTexture } from '../textureAssets.js';

const REPEAT = 'vec2(1.5, 0.75)'; // (images par mètre : autour, le long)

const VARY = 'varying vec2 vRun;';
const PHOTO = `#include <color_fragment>
diffuseColor.rgb *= 0.32 + 1.4 * texture2D(tBark, vRun * ${REPEAT}).r;`;

/** capped : la neige se pose dessus. La géométrie : barkTube.js (uv en mètres, autour et le long ; couleurs des sommets). */
export function rootBark(capped) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const photo = sharedTexture(BARK_TEX);
  material.onBeforeCompile = (sh) => {
    if (!photo) return;
    sh.uniforms.tBark = { value: photo };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VARY}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tBark;\n${VARY}`).replace('#include <color_fragment>', PHOTO);
  };
  material.customProgramCacheKey = () => `root-bark-${!!photo}`;
  if (capped) snowCap(material, { threshold: 0.3 });
  return material;
}
