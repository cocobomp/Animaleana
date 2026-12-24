// Trois feuilles de chou froissées dans la main : une côte pâle, des nervures, un bord qui ondule.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';

const LEAF = { len: 0.135, half: 0.058, along: 34, across: 26 };

const leafTexture = () => canvasTex(128, 160, (c, w, h) => {
  const r = rng(171);
  const tone = c.createLinearGradient(0, h, 0, 0);
  tone.addColorStop(0, '#cdd6a0');
  tone.addColorStop(0.3, '#8fae58');
  tone.addColorStop(1, '#5c8238');
  c.fillStyle = tone;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(40,75,25,${r() * 0.22})` : `rgba(215,230,160,${r() * 0.2})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
  const vein = (x, y, a, len, wide, depth) => {
    c.strokeStyle = 'rgba(222,230,188,0.8)';
    c.lineWidth = wide;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    const end = [x + Math.cos(a) * len, y + Math.sin(a) * len];
    c.quadraticCurveTo(x + Math.cos(a - 0.2) * len * 0.5, y + Math.sin(a - 0.2) * len * 0.5, ...end);
    c.stroke();
    if (depth) for (const s of [-1, 1]) for (const k of [0.4, 0.7]) vein(x + (end[0] - x) * k, y + (end[1] - y) * k, a + s * 0.7, len * 0.36, wide * 0.5, depth - 1);
  };
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) vein(w / 2, h * (0.92 - i * 0.125), -Math.PI / 2 + s * (0.95 - i * 0.05), w * (0.5 - i * 0.03), 2.4 - i * 0.2, 1);
  c.fillStyle = '#dde2bd';
  c.beginPath();
  c.moveTo(w / 2 - 8, h);
  c.lineTo(w / 2 - 1, h * 0.08);
  c.lineTo(w / 2 + 1, h * 0.08);
  c.lineTo(w / 2 + 8, h);
  c.fill();
}, { key: 'feuille-chou', repeat: false });

/** Une feuille en cuillère, sa base à l'origine, sa pointe vers +x ; cup : son creux ; seed : ses plis. */
function leaf(cup, seed) {
  const geo = new THREE.PlaneGeometry(1, 1, LEAF.across, LEAF.along);
  const { position: p } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const [u, k] = [p.getX(i) * 2, p.getY(i) + 0.5];
    const wide = LEAF.half * Math.sin(Math.PI * (0.1 + 0.895 * k ** 0.8)) ** 0.6;
    const edge = Math.min(1, Math.abs(u) ** 4 + Math.max(0, (k - 0.7) / 0.3) ** 2);
    const frill = 0.0042 * edge * (Math.sin(k * 17 + u * 5 + seed) + 0.5 * Math.sin(k * 29 - u * 11 + seed * 2));
    const ridge = 0.0016 * Math.sin(k * 30 + Math.abs(u) * 5) * (1 - Math.abs(u)) * Math.abs(u) * 4;
    p.setXYZ(i, k * LEAF.len, cup * (u * u * 0.6 + (k - 0.35) ** 2 * 1.5) * 0.05 + frill + ridge, u * wide * (1 - cup * 0.18 * Math.abs(u)));
  }
  geo.computeVertexNormals();
  return geo;
}

/** L'origine au creux de la main ; les feuilles le long de x. */
export function cabbageLeaves(keep) {
  const green = keep(new THREE.MeshStandardMaterial({ map: keep(leafTexture()), roughness: 0.58, side: THREE.DoubleSide }));
  return assembled(keep, (b) => {
    b.add(leaf(1, 1), green, [-0.062, -0.006, 0.004], [0.08, 0.12, 0.04]);
    b.add(leaf(1.25, 4), green, [-0.05, 0.004, -0.012], [-0.25, -0.35, 0.12], [0.88, 1, 0.9]);
    b.add(leaf(1.4, 7), green, [-0.044, 0.011, 0.012], [0.3, 0.5, 0.16], [0.72, 1, 0.78]);
  });
}
