// 👕 La couleur du haut des visiteurs (enfants et adultes, avatarCast.js). Leurs habits sont peints dans une seule image :
// on y reconnaît le haut à sa place et à sa teinte d'origine, puis on le reteint en gardant ses plis, sa maille et ses
// rayures. La peau, le pantalon et les chaussures ne changent pas, et aucune image de plus n'est chargée.
import * as THREE from 'three';

const ALL = [0, 0, 1, 1];

/**
 * Le haut de chaque personnage : base, sa teinte d'origine (parts de rouge, vert et bleu, en lumière linéaire) et sa
 * clarté ; column et band, où il est dans l'image (u0, v0, u1, v1 : le buste, puis les manches) ; reach, l'écart de
 * teinte où c'est encore tout à fait lui, puis plus du tout.
 */
export const WEARS = {
  femme1: { base: [0.7, 0.11, 0.19, 0.225], column: ALL, band: ALL, reach: [0.18, 0.225] },
  femme2: { base: [0.345, 0.351, 0.304, 0.442], column: [0.33, 0, 0.67, 0.78], band: [0.05, 0.28, 0.95, 0.53], reach: [0.04, 0.075] },
  femme3: { base: [0.581, 0.253, 0.166, 0.031], column: [0.3, 0.05, 0.7, 1], band: [0, 0.28, 1, 0.56], reach: [0.1, 0.16] },
  homme1: { base: [0.375, 0.333, 0.293, 0.401], column: [0.32, 0.02, 0.68, 0.87], band: [0, 0.43, 1, 0.615], reach: [0.07, 0.12] },
  homme2: { base: [0.434, 0.332, 0.234, 0.274], column: [0.32, 0.05, 0.68, 0.86], band: [0, 0.42, 1, 0.83], reach: [0.07, 0.11] },
  homme3: { base: [0.501, 0.33, 0.169, 0.29], column: [0.28, 0, 0.72, 0.78], band: [0.28, 0, 0.72, 0.78], reach: [0.09, 0.14] },
  fille1: { base: [0.568, 0.008, 0.424, 0.118], column: ALL, band: ALL, reach: [0.2, 0.3] },
  fille2: { base: [0.3, 0.448, 0.252, 0.075], column: ALL, band: ALL, reach: [0.12, 0.2] },
  garcon1: { base: [0.028, 0.262, 0.71, 0.081], column: ALL, band: ALL, reach: [0.16, 0.24] },
  garcon2: { base: [0.733, 0.189, 0.078, 0.122], column: [0.3, 0, 0.7, 0.9], band: [0, 0.4, 1, 0.585], reach: [0.08, 0.13] },
};

/** Au soleil, une couleur un peu assombrie paraît celle qu'on a choisie (comme les ados, avatarTint.js). */
const CHOSEN = 0.72;

/** Uniformes du haut : color (0xrrggbb), sa couleur, ou null pour celle d'origine ; id : le personnage. */
export function wearUniforms(id, color) {
  const wear = Number.isInteger(color) ? WEARS[id] : null;
  const { base, column, band, reach } = wear ?? WEARS.femme1;
  const tint = new THREE.Color(wear ? color : 0).multiplyScalar(CHOSEN);
  return {
    wearColor: { value: new THREE.Vector4(tint.r, tint.g, tint.b, wear ? 1 : 0) },
    wearBase: { value: new THREE.Vector4(...base) },
    wearColumn: { value: new THREE.Vector4(...column) },
    wearBand: { value: new THREE.Vector4(...band) },
    wearReach: { value: new THREE.Vector2(...reach) },
  };
}

/** wearPart : part de haut du pixel (0 à 1) ; wearTint : sa nouvelle couleur, plus claire ou plus sombre selon les plis. */
export const WEAR_HEAD = /* glsl */ `
uniform vec4 wearColor, wearBase, wearColumn, wearBand;
uniform vec2 wearReach;
float wearInside(vec4 box, vec2 uv) { vec2 k = step(box.xy, uv) * step(uv, box.zw); return k.x * k.y; }
float wearPart(vec3 c, vec2 uv) {
  if (wearColor.a < 0.5) return 0.0;
  // (un pli presque noir n'a plus de teinte : il compte comme le haut)
  vec3 hue = (c + wearBase.rgb * 0.012) / (dot(c, vec3(1.0)) + 0.012);
  float near = 1.0 - smoothstep(wearReach.x, wearReach.y, distance(hue, wearBase.rgb));
  return near * max(wearInside(wearColumn, uv), wearInside(wearBand, uv));
}
vec3 wearTint(vec3 c) { return wearColor.rgb * min(dot(c, vec3(0.2126, 0.7152, 0.0722)) / wearBase.a, 1.9); }
`;
