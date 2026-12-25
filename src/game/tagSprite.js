// 🏷️ L'étiquette au-dessus d'une tête (un nom, la bulle « viens me parler ») : lue à travers tout quand on est près. De
// loin, trop petite pour être lue, elle s'efface : sinon, une tache noire au milieu d'un tronc ou d'un mur. De près, elle
// ne grandit plus à l'écran (elle le couvrait) et s'efface juste avant de nous passer dessus.

import * as THREE from 'three';

/** Distances à la caméra (m) : effacée de tout près, lue, effacée de loin. */
const FADE = { gone: 1.2, near: 2.2, from: 21, to: 27 };
/** Un mètre d'étiquette, à l'écran, au plus (px CSS) : un nom fait 33 px de haut, une bulle le double. */
const LARGEST_PX = 73;

/** Opacité (0 à 1) d'une étiquette vue à cette distance (m). */
export function tagOpacity(distance) {
  const { smoothstep } = THREE.MathUtils;
  return smoothstep(distance, FADE.gone, FADE.near) * (1 - smoothstep(distance, FADE.from, FADE.to));
}

/** De combien la réduire (0 à 1) pour qu'elle ne grandisse plus sur un écran de height px, caméra de fov degrés. */
export function tagZoom(distance, { fov, height }) {
  const largestAt = height / (2 * LARGEST_PX * Math.tan(THREE.MathUtils.degToRad(fov) / 2)); // (m)
  return Math.min(1, distance / largestAt);
}

/**
 * Une bulle ou une étiquette laisse sa profondeur dans l'image : à l'ordinateur, la brume et l'ombre des creux se posent sur
 * l'image finie, et la voileraient autant que le fond derrière elle. THROUGH_ALL : dessinée par-dessus tout.
 */
export const OWN_DEPTH = { transparent: true, depthWrite: true, alphaTest: 0.05 };
export const THROUGH_ALL = { ...OWN_DEPTH, depthFunc: THREE.AlwaysDepth };

const _at = new THREE.Vector3();

export function tagSprite(map) {
  const material = new THREE.SpriteMaterial({ map, ...THROUGH_ALL });
  const sprite = new THREE.Sprite(material);
  sprite.onBeforeRender = (_renderer, _scene, camera) => {
    // (sa vraie place, refaite à chaque dessin : la réduction de l'image d'avant ne compte pas)
    if (sprite.parent) sprite.matrixWorld.multiplyMatrices(sprite.parent.matrixWorld, sprite.matrix);
    const distance = _at.setFromMatrixPosition(sprite.matrixWorld).distanceTo(camera.position);
    material.opacity = tagOpacity(distance);
    const zoom = tagZoom(distance, { fov: camera.fov, height: window.innerHeight });
    if (zoom === 1) return;
    const m = sprite.matrixWorld;
    const height = Math.hypot(m.elements[4], m.elements[5], m.elements[6]);
    m.scale(_at.setScalar(zoom));
    m.elements[13] -= ((1 - zoom) * height) / 2; // (son bord du bas reste au-dessus de la tête)
  };
  return sprite;
}
