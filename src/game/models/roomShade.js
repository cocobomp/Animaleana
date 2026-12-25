// L'ombre d'une pièce, au sol : claire au milieu, sous la lampe, et de plus en plus sombre vers les murs et les coins.
// Une image de plus grande que les creux au pied des murs (insideShell.js), peinte une fois.

import * as THREE from 'three';

import { painted } from './insideTextures.js';

const SIZE = 64; // (px)
const CLEAR = 0.4; // part du milieu qui reste claire (0 : le centre, 1 : le milieu d'un mur, 1,41 : un coin)
const DARK = 1.35;
const BEYOND = 4; // (m) au-delà des murs : jusqu'au bout du sol qui continue
const LIFT = 0.033; // (m) : sur les tapis, sous la lumière des lampes (insideLights.js)

const shadeAt = (r) => THREE.MathUtils.smoothstep(r, CLEAR, DARK);

/** Noir au bord, transparent au milieu. */
export const roomShadeTexture = () => painted('room-shade', SIZE, SIZE, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = Math.hypot(((x + 0.5) / w) * 2 - 1, ((y + 0.5) / h) * 2 - 1);
      image.data[(y * w + x) * 4 + 3] = 255 * shadeAt(r);
    }
  }
  ctx.putImageData(image, 0, 0);
}, { srgb: false });

/**
 * Le maillage. L'image va d'un mur à l'autre ; au-delà, son bord se prolonge : là où un mur s'efface, le sol continue
 * (insideApron.js), aussi sombre qu'à son pied. o : { w, d, inset, floorY } (insideShell.js).
 */
export function roomShade(o, material) {
  const [w, d] = [o.w - o.inset * 2, o.d - o.inset * 2];
  const [fullW, fullD] = [w + BEYOND * 2, d + BEYOND * 2];
  const geo = new THREE.PlaneGeometry(fullW, fullD).rotateX(-Math.PI / 2);
  const { uv } = geo.attributes;
  const stretch = (k, full, room) => ((k - 0.5) * full) / room + 0.5;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, stretch(uv.getX(i), fullW, w), stretch(uv.getY(i), fullD, d));
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = o.floorY + LIFT;
  return mesh;
}
