// 🏷️ L'étiquette au-dessus d'une tête (un nom, la bulle « viens me parler ») : lue à travers tout quand on est près. De
// loin, trop petite pour être lue, elle s'efface : sinon, une tache noire au milieu d'un tronc ou d'un mur.

import * as THREE from 'three';

const FADE = { from: 21, to: 27 }; // (m, depuis la caméra)

const _at = new THREE.Vector3();

export function tagSprite(map) {
  const material = new THREE.SpriteMaterial({ map, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.onBeforeRender = (_renderer, _scene, camera) => {
    const distance = _at.setFromMatrixPosition(sprite.matrixWorld).distanceTo(camera.position);
    material.opacity = 1 - THREE.MathUtils.smoothstep(distance, FADE.from, FADE.to);
  };
  return sprite;
}
