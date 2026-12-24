// Une touffe de fleurs des champs : de petites corolles peintes (wildflowerPaint.js) au bout de tiges courbes, des feuilles
// et des brins d'herbe. Une seule matière : un seul appel de dessin.

import * as THREE from 'three';

import { rng } from '../textures.js';
import { assembled } from './assembled.js';
import { cutoutMaterial } from './cutout.js';
import { taper, tendril } from './tendril.js';
import { groundWildflowers, paintWildflowers, PLATE, PLOT } from './wildflowerPaint.js';

/** Chaque fleur : le rayon de sa corolle (m), son creux (part du rayon : > 0, en coupe), sa hauteur (part de la touffe). */
const FLOWERS = {
  daisy: { radius: 0.024, cup: -0.12, height: 1, heart: 0.3 },
  poppy: { radius: 0.03, cup: 0.42, height: 0.92 },
  cornflower: { radius: 0.021, cup: 0.35, height: 0.86 },
  buttercup: { radius: 0.013, cup: 0.45, height: 0.62 },
};
const MIXES = [['daisy', 'daisy', 'poppy', 'buttercup'], ['daisy', 'cornflower', 'buttercup'], ['poppy', 'cornflower', 'daisy', 'daisy']];
const HEAD_SIDES = 12;

export const flowerMaterial = (keep) => cutoutMaterial(keep, {
  w: PLATE, h: PLATE, key: 'fleurs-des-champs', draw: (c) => paintWildflowers(c, rng(11)), ground: groundWildflowers, look: { roughness: 0.8 },
});

/** Ramène les UV (0 à 1) d'une géométrie sur un dessin de la planche. */
function onPlot(geo, name) {
  const [x, y, w, h = w] = PLOT[name];
  const { uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (w - 2)) / PLATE, 1 - (y + h - 1 - uv.getY(i) * (h - 2)) / PLATE);
  return geo;
}

/** Une corolle : un disque creusé en coupe, ou un peu rabattu (cup < 0). */
function corolla(name) {
  const { radius, cup } = FLOWERS[name];
  const geo = new THREE.RingGeometry(0.0004, radius, HEAD_SIDES, 2).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, cup * radius * (Math.hypot(p.getX(i), p.getZ(i)) / radius) ** 2);
  geo.computeVertexNormals();
  return onPlot(geo, name);
}

/** Une feuille étroite, qui part de a, monte et retombe vers b. */
export function blade([ax, ay, az], [bx, by, bz], width) {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 4);
  const p = geo.attributes.position;
  const side = Math.atan2(bz - az, bx - ax) + Math.PI / 2;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) + 0.5;
    const half = p.getX(i) * width * (1 - k * k) * (0.55 + 1.6 * k * (1 - k));
    const rise = Math.sin(k * Math.PI * 0.62) / Math.sin(Math.PI * 0.62);
    p.setXYZ(i, ax + (bx - ax) * k + Math.cos(side) * half, ay + (by - ay) * rise, az + (bz - az) * k + Math.sin(side) * half);
  }
  geo.computeVertexNormals();
  return onPlot(geo, 'leaf');
}

/** Pose une touffe dans le lot b. height : celle de la plus haute fleur (m) ; spread : son étalement au sol (m). */
export function plantFlowers(b, material, { seed = 1, height = 0.28, spread = 0.09, count = 11, base = 0 } = {}) {
  const r = rng(seed * 7 + 3);
  const mix = MIXES[seed % MIXES.length];
  for (let i = 0; i < count; i++) {
    const name = mix[i % mix.length];
    const flower = FLOWERS[name];
    const a = i * 2.4 + r();
    const d = Math.sqrt((i + 0.4) / count) * spread;
    const h = height * flower.height * (0.72 + r() * 0.28);
    const foot = [Math.cos(a) * d * 0.45, base, Math.sin(a) * d * 0.45];
    const top = [Math.cos(a) * d * 1.25, base + h, Math.sin(a) * d * 1.25];
    const mid = [(foot[0] + top[0]) / 2 - Math.cos(a) * 0.012, base + h * 0.55, (foot[2] + top[2]) / 2 - Math.sin(a) * 0.012];
    b.add(onPlot(tendril([foot, mid, top], taper(0.0021, 0.0014), { segs: 6, sides: 5 }), 'leaf'), material);
    const lean = new THREE.Euler((r() - 0.2) * 0.7 * Math.sin(a), r() * 6, -(r() - 0.2) * 0.7 * Math.cos(a));
    b.add(corolla(name), material, top, lean);
    if (flower.heart) b.add(onPlot(new THREE.SphereGeometry(flower.radius * flower.heart, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 'heart'), material, top, lean, [1, 0.6, 1]);
    if (i % 2) b.add(blade([foot[0], base + h * 0.25, foot[2]], [foot[0] + Math.cos(a + 1.3) * 0.05, base + h * 0.42, foot[2] + Math.sin(a + 1.3) * 0.05], 0.014), material);
  }
  for (let i = 0; i < count * 2; i++) {
    const a = i * 2.4 + 1 + r();
    const [near, far] = [r() * spread * 0.6, spread * (0.7 + r() * 0.75)];
    b.add(blade([Math.cos(a) * near, base, Math.sin(a) * near], [Math.cos(a) * far, base + height * (0.3 + r() * 0.42), Math.sin(a) * far], 0.008), material);
  }
}

/** Une touffe de fleurs des champs, d'environ 0,3 m. */
export function wildflowers(keep, seed = 1) {
  return assembled(keep, (b) => plantFlowers(b, flowerMaterial(keep), { seed }));
}
