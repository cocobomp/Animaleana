// Le décor immobile d'une scène de soin, dessiné en un appel par matière au lieu d'un par planche. Les pièces d'origine
// restent en place, sur un calque que la caméra ne regarde pas : les objets du jour (extras.js) et le lieu du voyage
// (away.js) s'y repèrent toujours, pièce par pièce, pour ne rien poser dedans ni accrocher devant.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PIECES_LAYER = 5;

const isStill = (o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.transparent && !o.userData.window;

/** La géométrie de o dans le repère de root, réduite à ce que toutes les pièces ont. */
function placed(o, inverse) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  g.clearGroups();
  return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
}

/** Fusionne les pièces immobiles de root (sauf except) qui ont la même matière et la même ombre. keep : à libérer. */
export function fuseStill(root, keep, except = []) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const lots = new Map();
  root.traverse((o) => {
    if (!isStill(o) || except.includes(o)) return;
    const key = `${o.material.uuid}|${o.castShadow}`;
    if (!lots.has(key)) lots.set(key, []);
    lots.get(key).push(o);
  });
  for (const pieces of lots.values()) {
    if (pieces.length < 2) continue;
    const parts = pieces.map((o) => placed(o, inverse));
    const geo = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    if (!geo) continue;
    const m = new THREE.Mesh(keep(geo), pieces[0].material);
    m.castShadow = pieces[0].castShadow;
    m.receiveShadow = true;
    m.userData.fused = true;
    root.add(m);
    for (const o of pieces) o.layers.set(PIECES_LAYER);
  }
}
