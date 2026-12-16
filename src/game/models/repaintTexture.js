// Une texture de GLB repeinte dans le navigateur (robe blanche des poules, plastron du rouge-gorge) : l'image est
// recopiée dans une toile, ses pixels passent par paint(data, largeur, hauteur), le résultat devient une texture aux
// mêmes réglages que celle d'origine. Une seule fois par texture et par peinture (cache) ; null hors du navigateur
// (tests) ou si l'image manque : l'appelant garde la texture d'origine.

import * as THREE from 'three';

const cache = new WeakMap();

export function repaintTexture(map, paint) {
  if (!map?.image || typeof document === 'undefined') return null;
  let byPaint = cache.get(map);
  if (!byPaint) cache.set(map, (byPaint = new Map()));
  if (byPaint.has(paint)) return byPaint.get(paint);
  const img = map.image;
  const w = img.width;
  const h = img.height;
  if (!w || !h) return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, w, h);
  paint(px.data, w, h);
  ctx.putImageData(px, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel', 'anisotropy', 'magFilter', 'minFilter']) tex[k] = map[k];
  byPaint.set(paint, tex);
  return tex;
}
