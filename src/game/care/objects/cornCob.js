// Un épi de maïs : ses grains en rangs, bombés un par un, et trois feuilles de son enveloppe rabattues.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';

const COB = { len: 0.165, radius: 0.0205, rows: 14, grains: 27, perRow: 4, perGrain: 3 };

/** Chaque grain son jaune, plus sombre entre eux. */
const grainTexture = () => canvasTex(COB.rows * 12, COB.grains * 12, (c, w, h) => {
  const r = rng(181);
  c.fillStyle = '#9a6412';
  c.fillRect(0, 0, w, h);
  for (let j = 0; j < COB.grains; j++) {
    for (let i = 0; i < COB.rows; i++) {
      const [x, y] = [i * 12 + 6, j * 12 + 6];
      const tone = c.createRadialGradient(x - 1.5, y - 1.5, 0, x, y, 6.8);
      tone.addColorStop(0, ['#f3d478', '#eec45c', '#f6dd92'][Math.floor(r() * 3)]);
      tone.addColorStop(0.72, ['#dda02c', '#d49524', '#e2ab3a'][Math.floor(r() * 3)]);
      tone.addColorStop(1, '#a46d16');
      c.fillStyle = tone;
      c.beginPath();
      c.ellipse(x, y, 5.7, 5.4, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
}, { key: 'grains-maïs' });

const huskTexture = () => canvasTex(64, 128, (c, w, h) => {
  const r = rng(183);
  const tone = c.createLinearGradient(0, 0, 0, h);
  tone.addColorStop(0, '#a9b07a');
  tone.addColorStop(1, '#d2cf9e');
  c.fillStyle = tone;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    c.strokeStyle = r() < 0.5 ? `rgba(110,120,60,${0.15 + r() * 0.3})` : `rgba(240,238,205,${0.15 + r() * 0.35})`;
    c.lineWidth = 0.6 + r();
    const x = r() * w;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + (r() - 0.5) * 4, h);
    c.stroke();
  }
}, { key: 'enveloppe-maïs', repeat: false });

/** L'épi le long de x, la pointe vers -x : un cylindre dont chaque grain gonfle. */
function cob() {
  const { rows, grains, perRow, perGrain, radius, len } = COB;
  const geo = new THREE.CylinderGeometry(1, 1, 1, rows * perRow, grains * perGrain, false);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) + 0.5;
    const a = Math.atan2(p.getX(i), p.getZ(i));
    const isCap = Math.hypot(p.getX(i), p.getZ(i)) < 0.5;
    const shape = radius * (1 - 0.72 * k ** 5) * (0.86 + 0.14 * Math.min(1, k * 8));
    const bump = Math.abs(Math.sin((a * rows) / 2)) ** 0.6 * Math.abs(Math.sin(k * grains * Math.PI)) ** 0.6;
    const r = isCap ? 0 : shape * (0.9 + 0.13 * bump);
    p.setXYZ(i, (0.5 - k) * len, Math.cos(a) * r, Math.sin(a) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Une feuille de l'enveloppe, du pied de l'épi (+x), qui s'ouvre et se recourbe. */
function husk(seed) {
  const len = 0.115 + seed * 0.012;
  const geo = new THREE.PlaneGeometry(1, 1, 5, 9);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [u, k] = [p.getX(i) * 2, p.getY(i) + 0.5];
    const wide = 0.022 * Math.sin(Math.PI * (0.22 + 0.76 * k)) ** 0.8;
    p.setXYZ(i, k * len * (1 - 0.18 * k), 0.017 - 0.004 * u * u + 0.05 * k * k + 0.004 * Math.sin(k * 9 + seed * 3) * u, u * wide);
  }
  geo.computeVertexNormals();
  return geo;
}

export function cornCob(keep) {
  const grain = keep(new THREE.MeshStandardMaterial({ map: keep(grainTexture()), roughness: 0.4 }));
  const leaf = keep(new THREE.MeshStandardMaterial({ map: keep(huskTexture()), roughness: 0.82, side: THREE.DoubleSide }));
  return assembled(keep, (b) => {
    b.add(cob(), grain);
    b.add(new THREE.CylinderGeometry(0.0085, 0.0075, 0.03, 10), leaf, [COB.len / 2 + 0.012, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 4; i++) b.add(husk(i), leaf, [COB.len / 2 - 0.012, 0, 0], [i * 1.65 + 0.4, 0, 0]);
  });
}
