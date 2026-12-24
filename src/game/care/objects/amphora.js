// Une amphore en terre cuite : les traces du tour, un voile de calcaire, ses deux anses.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { tendril } from './tendril.js';

const PROFILE = [[0, 0], [0.062, 0], [0.066, 0.012], [0.105, 0.07], [0.145, 0.15], [0.16, 0.225], [0.152, 0.29], [0.118, 0.35], [0.075, 0.39], [0.056, 0.42], [0.054, 0.46], [0.066, 0.49], [0.078, 0.505], [0.078, 0.518], [0.064, 0.518], [0.05, 0.49], [0.043, 0.46], [0.045, 0.42]];

const clayTexture = () => canvasTex(256, 256, (c, w, h) => {
  const r = rng(71);
  c.fillStyle = '#b9704a';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2 + r() * 4) {
    c.fillStyle = r() < 0.5 ? `rgba(85,40,20,${r() * 0.2})` : `rgba(240,190,150,${r() * 0.2})`;
    c.fillRect(0, y, w, 1 + r() * 2);
  }
  for (let i = 0; i < 34; i++) {
    const [x, y, s] = [r() * w, r() * h, 10 + r() * 34];
    const bloom = c.createRadialGradient(x, y, 0, x, y, s);
    const tone = r() < 0.6 ? '232,218,198' : '70,42,28';
    bloom.addColorStop(0, `rgba(${tone},${0.1 + r() * 0.22})`);
    bloom.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = bloom;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(60,28,14,${r() * 0.25})` : `rgba(250,220,190,${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 1.2, 1.2);
  }
}, { key: 'terre-amphore' });

export function amphora(keep) {
  const clay = keep(new THREE.MeshStandardMaterial({ map: keep(clayTexture()), roughness: 0.94, side: THREE.DoubleSide }));
  return assembled(keep, (b) => {
    const curve = new THREE.CatmullRomCurve3(PROFILE.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'catmullrom', 0.4);
    b.add(new THREE.LatheGeometry(curve.getPoints(44).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 36), clay);
    for (const s of [-1, 1]) {
      b.add(tendril([[s * 0.052, 0.468, 0], [s * 0.1, 0.478, 0], [s * 0.128, 0.44, 0], [s * 0.128, 0.385, 0], [s * 0.112, 0.345, 0]], () => 0.0105, { segs: 16, sides: 9 }), clay, null, null, [1, 1, 1.5]);
    }
  });
}
