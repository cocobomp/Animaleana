// Un escargot de Bourgogne qui avance tout doucement : sa coquille rayée, son pied humide, ses quatre cornes. Il sort la
// nuit et sous la pluie. ~0,09 m de long : on le voit même en gros plan sur un lapin.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { spiralShell } from './spiralShell.js';
import { taper, tendril } from './tendril.js';

const CRAWL = 20; // (s) : un aller et retour

const shellTexture = () => canvasTex(256, 64, (c, w, h) => {
  const r = rng(27);
  c.fillStyle = '#c69a62';
  c.fillRect(0, 0, w, h);
  for (const [y, s] of [[10, 5], [24, 4], [37, 6], [52, 5]]) {
    c.fillStyle = 'rgba(96,56,28,0.72)';
    c.fillRect(0, y, w, s);
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = r() < 0.55 ? `rgba(70,40,18,${r() * 0.3})` : `rgba(245,225,185,${r() * 0.35})`;
    c.fillRect(r() * w, 0, 0.5 + r() * 1.8, h);
  }
}, { key: 'coquille-escargot' });

const skinTexture = () => canvasTex(128, 64, (c, w, h) => {
  const r = rng(5);
  c.fillStyle = '#9d8a6c';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(60,48,34,${r() * 0.4})` : `rgba(215,200,165,${r() * 0.4})`;
    c.beginPath();
    c.ellipse(r() * w, r() * h, 1.6 + r() * 1.8, 0.9 + r(), 0, 0, Math.PI * 2);
    c.fill();
  }
}, { key: 'peau-escargot' });

/** Le pied : large et plat sous la coquille, effilé derrière, la tête relevée devant. */
const FOOT = [[-0.046, 0.0028, 0], [-0.026, 0.0052, 0], [0, 0.0066, 0], [0.02, 0.0085, 0], [0.032, 0.0145, 0], [0.041, 0.0205, 0]];
const HEAD = 0.0058;
const footRadius = (k) => Math.max(k > 0.5 ? HEAD : 0, 0.0092 * Math.sin(Math.PI * Math.min(1, 0.05 + k * 0.9)) ** 0.7 * (1 - 0.28 * k));

function horns(keep, skin, body) {
  const out = [];
  for (const s of [-1, 1]) {
    const horn = assembled(keep, (b) => {
      b.add(tendril([[0, 0, 0], [0.003, 0.009, 0], [0.0065, 0.018, 0]], taper(0.0017, 0.0009), { segs: 5, sides: 6 }), skin);
      b.add(new THREE.SphereGeometry(0.0018, 8, 6), skin, [0.0066, 0.0185, 0]);
      b.add(tendril([[0.003, -0.004, 0], [0.007, -0.005, 0], [0.0105, -0.007, 0]], taper(0.0012, 0.0008), { segs: 3, sides: 5 }), skin);
    }, { shadow: false });
    horn.position.set(0.0425, 0.0212, s * 0.0032);
    body.add(horn);
    out.push({ horn, s });
  }
  return out;
}

export function snail(keep) {
  const skin = keep(new THREE.MeshStandardMaterial({ map: keep(skinTexture()), roughness: 0.38 }));
  const shell = keep(new THREE.MeshStandardMaterial({ map: keep(shellTexture()), roughness: 0.36, side: THREE.DoubleSide }));
  const body = assembled(keep, (b) => {
    b.add(tendril(FOOT, footRadius, { segs: 18, sides: 12 }), skin, null, null, [1, 0.86, 1.05]);
    b.add(new THREE.SphereGeometry(HEAD, 12, 10), skin, [0.0412, 0.0178, 0], null, [1.05, 0.95, 1.05]);
    b.add(spiralShell({ turns: 3.4, growth: 2, radius: 0.0215, tube: 0.5, spire: 0.7, end: -1.05 }), shell, [-0.006, 0.0275, -0.005], [0.12, 0, 0.1]);
  }, { shadow: false });
  const pair = horns(keep, skin, body);
  const g = new THREE.Group();
  g.add(body);
  // (il avance, s'arrête, fait demi-tour au bout de sa petite course)
  let t = Math.random() * CRAWL;
  g.userData.step = (dt) => {
    t += dt;
    const k = (t % CRAWL) / CRAWL;
    const range = g.userData.range ?? 0.03;
    const along = k < 0.5 ? k * 2 : 2 - k * 2;
    body.position.x = (along - 0.5) * 2 * range;
    body.rotation.y = k < 0.5 ? 0 : Math.PI;
    for (const { horn, s } of pair) horn.rotation.x = s * (0.3 + Math.sin(t * 1.7 + s) * 0.15);
  };
  return g;
}
