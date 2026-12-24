// Une fourche à fumier : un long manche de frêne, une douille, quatre dents courbes et pointues.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { taper, tendril } from './tendril.js';

const TINES = [-0.075, -0.026, 0.026, 0.075];
const HEAD = { top: 0.34, width: 0.0048 };
const SHAFT = { from: 0.4, to: 1.56, r: 0.0155 };

/** Le fil du frêne, patiné par les mains au milieu du manche. */
const ashTexture = () => canvasTex(64, 256, (c, w, h) => {
  const r = rng(41);
  c.fillStyle = '#b4925f';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    c.strokeStyle = r() < 0.6 ? `rgba(110,76,38,${0.1 + r() * 0.25})` : `rgba(230,205,160,${0.1 + r() * 0.2})`;
    c.lineWidth = 0.5 + r() * 1.3;
    const x = r() * w;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + (r() - 0.5) * 8, h * 0.3, x + (r() - 0.5) * 8, h * 0.7, x + (r() - 0.5) * 6, h);
    c.stroke();
  }
  const worn = c.createLinearGradient(0, 0, 0, h);
  worn.addColorStop(0.2, 'rgba(70,45,22,0)');
  worn.addColorStop(0.45, 'rgba(70,45,22,0.3)');
  worn.addColorStop(0.7, 'rgba(70,45,22,0)');
  c.fillStyle = worn;
  c.fillRect(0, 0, w, h);
}, { key: 'manche-frêne' });

/** Debout, les dents au sol (y = 0), courbées vers +z. */
export function pitchfork(keep) {
  const wood = keep(new THREE.MeshStandardMaterial({ map: keep(ashTexture()), roughness: 0.62 }));
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0x74797c, roughness: 0.42, metalness: 0.75 }));
  return assembled(keep, (b) => {
    b.add(tendril([[0, SHAFT.from, 0], [0, (SHAFT.from + SHAFT.to) / 2, -0.012], [0, SHAFT.to, 0]], () => SHAFT.r, { segs: 8, sides: 12 }), wood, null, null, [1, 1, 1]);
    b.add(new THREE.SphereGeometry(SHAFT.r, 12, 6), wood, [0, SHAFT.to, 0]);
    b.add(new THREE.CylinderGeometry(SHAFT.r * 1.18, 0.011, 0.13, 12), steel, [0, SHAFT.from + 0.02, 0]);
    for (const x of TINES) {
      const path = [[x * 0.12, SHAFT.from - 0.03, 0], [x * 0.75, HEAD.top + 0.012, 0.004], [x, HEAD.top - 0.05, 0.012], [x * 1.04, 0.14, 0.04], [x * 1.02, 0, 0.012]];
      b.add(tendril(path, (k) => HEAD.width * (k < 0.75 ? 1 : 1 - (k - 0.75) * 3.4), { segs: 16, sides: 7 }), steel);
    }
  });
}
