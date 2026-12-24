// Un petit tableau dans sa moulure de bois : un passe-partout, un paysage peint.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { paintLandscape, VIEWS } from './landscapePaint.js';

const SIZE = { w: 0.32, h: 0.25, edge: 0.03 };
const CANVAS = [192, 144];
/** La moulure, du bord extérieur vers l'image : [vers le dedans (m), vers nous (m)]. */
const MOULDING = [[0, 0], [0, 0.017], [0.004, 0.022], [0.011, 0.024], [0.015, 0.019], [0.023, 0.017], [0.026, 0.0125], [0.03, 0.0115]];
const WOODS = ['#7a5230', '#b08a48', '#d8cfbd'];

/** Un cadre aux coins coupés d'onglet : la moulure passe d'un coin au suivant. */
function frame({ w, h }) {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const pos = [];
  const uv = [];
  const at = ([sx, sy], [into, out]) => [sx * (w / 2 - into), sy * (h / 2 - into), out];
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % 4];
    const len = i % 2 ? h : w;
    for (let k = 0; k < MOULDING.length - 1; k++) {
      const [p, q] = [MOULDING[k], MOULDING[k + 1]];
      const [a, b, c, d] = [at(from, p), at(to, p), at(from, q), at(to, q)];
      pos.push(...a, ...b, ...c, ...b, ...d, ...c);
      const [v0, v1] = [k / MOULDING.length, (k + 1) / MOULDING.length];
      uv.push(0, v0, len * 6, v0, 0, v1, len * 6, v0, len * 6, v1, 0, v1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

const woodTexture = (tint) => canvasTex(256, 64, (c, w, h) => {
  const r = rng(111);
  c.fillStyle = tint;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 80; i++) {
    c.strokeStyle = r() < 0.6 ? `rgba(40,24,12,${0.06 + r() * 0.22})` : `rgba(255,236,205,${0.05 + r() * 0.16})`;
    c.lineWidth = 0.5 + r() * 1.3;
    const y = r() * h;
    c.beginPath();
    c.moveTo(0, y);
    c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 6, w * 0.7, y + (r() - 0.5) * 6, w, y + (r() - 0.5) * 5);
    c.stroke();
  }
}, { key: `moulure|${tint}` });

export function picture(keep, seed = 1) {
  const which = Math.floor(rng(seed)() * VIEWS.length);
  const std = (look) => keep(new THREE.MeshStandardMaterial(look));
  const view = canvasTex(...CANVAS, (c, w, h) => paintLandscape(c, [w, h], VIEWS[which], rng(which + 121)), { key: `tableau|${which}`, repeat: false });
  return assembled(keep, (b) => {
    const { w, h, edge } = SIZE;
    const middle = h / 2;
    b.add(frame(SIZE), std({ map: keep(woodTexture(WOODS[which])), roughness: 0.55 }), [0, middle, 0]);
    b.add(new THREE.PlaneGeometry(w - edge * 2 + 0.004, h - edge * 2 + 0.004), std({ color: 0xe9e3d4, roughness: 0.95 }), [0, middle, 0.0105]);
    b.add(new THREE.PlaneGeometry(w - edge * 2 - 0.036, h - edge * 2 - 0.036), std({ map: keep(view), roughness: 0.9 }), [0, middle, 0.0112]);
  });
}
