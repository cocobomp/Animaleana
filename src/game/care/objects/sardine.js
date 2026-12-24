// Une petite sardine séchée, la friandise du chat : le dos bleu, le flanc argenté, l'œil, les nageoires.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { tendril } from './tendril.js';

/** L'image fait le tour du corps, d'un flanc au même flanc : le ventre au quart, le dos aux trois quarts ; la tête à gauche. */
const scales = () => canvasTex(128, 64, (c, w, h) => {
  const r = rng(191);
  const tone = c.createLinearGradient(0, 0, 0, h);
  for (const [k, color] of [[0, '#aeb7b8'], [0.25, '#ded9c9'], [0.5, '#aeb7b8'], [0.6, '#5d7480'], [0.75, '#2f4456'], [0.9, '#5d7480'], [1, '#aeb7b8']]) tone.addColorStop(k, color);
  c.fillStyle = tone;
  c.fillRect(0, 0, w, h);
  for (let y = 2; y < h; y += 4) {
    for (let x = 34 + ((y / 4) % 2) * 2; x < w; x += 5) {
      c.strokeStyle = `rgba(${r() < 0.5 ? '40,55,65' : '245,248,248'},0.25)`;
      c.beginPath();
      c.arc(x, y, 2.4, -1.2, 1.2);
      c.stroke();
    }
  }
  // (l'opercule : un arc plus sombre derrière l'œil)
  c.strokeStyle = 'rgba(60,62,58,0.55)';
  c.lineWidth = 1.6;
  for (const y of [0, h * 0.5, h]) {
    c.beginPath();
    c.arc(20, y, 11, -1.1, 1.1);
    c.stroke();
  }
}, { key: 'sardine' });

/** len : du museau (-x) à la queue (m). */
export function sardine(keep, len = 0.07) {
  const skin = keep(new THREE.MeshStandardMaterial({ map: keep(scales()), roughness: 0.34, metalness: 0.25, side: THREE.DoubleSide }));
  const eye = keep(new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.2 }));
  const fins = new THREE.Shape([[0, 0], [0.19, 0.13], [0.15, 0], [0.19, -0.13]].map((p) => new THREE.Vector2(...p)));
  const g = assembled(keep, (b) => {
    // (le museau arrondi, le corps plein, puis le pédoncule mince où tient la queue)
    const girth = (k) => 0.112 * Math.min(1, (k / 0.3 + 0.03)) ** 0.5 * (1 - 0.8 * Math.max(0, (k - 0.35) / 0.65) ** 1.5);
    const body = tendril([[-0.5, 0, 0], [-0.2, 0.012, 0], [0.12, 0.006, 0], [0.37, -0.002, 0]], girth, { segs: 26, sides: 16 });
    b.add(body, skin, null, null, [1, 1, 0.55]);
    b.add(new THREE.ShapeGeometry(fins), skin, [0.335, -0.002, 0]);
    b.add(new THREE.CircleGeometry(0.07, 6, 0.4, 1.5), skin, [0.02, 0.075, 0]);
    for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.021, 10, 8), eye, [-0.385, 0.022, s * 0.037], null, [1, 1, 0.5]);
  });
  g.scale.setScalar(len);
  return g;
}
