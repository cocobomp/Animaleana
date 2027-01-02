// Une pomme : cinq côtes à peine marquées, la peau rayée et piquetée, son creux, sa queue et sa feuille.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { taper, tendril } from './tendril.js';

const RADIUS = 0.041;
/** Chaque pomme : le fond de la peau, ses rayures, sa joue (le côté du soleil), le tour de la queue. */
const KINDS = {
  red: { skin: '#c9a23f', streaks: ['#a3231c', '#b8352a', '#8c1a18'], blush: '170,32,24', streakCount: 620, crown: '#a8a24a' },
  green: { skin: '#9fb04a', streaks: ['#86a03c', '#b4c062', '#7a9636'], blush: '196,150,70', streakCount: 260, crown: '#8a8a3e' },
};

const skinTexture = (kind) => canvasTex(256, 128, (c, w, h) => {
  const { skin, streaks, blush, streakCount, crown } = KINDS[kind];
  const r = rng(161);
  c.fillStyle = skin;
  c.fillRect(0, 0, w, h);
  const cheek = c.createRadialGradient(w * 0.42, h * 0.45, 8, w * 0.42, h * 0.45, w * 0.44);
  cheek.addColorStop(0, `rgba(${blush},0.8)`);
  cheek.addColorStop(1, `rgba(${blush},0)`);
  c.fillStyle = cheek;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < streakCount; i++) {
    const [x, y, len] = [r() * w, h * (0.06 + r() * 0.5), h * (0.12 + r() * 0.42)];
    c.strokeStyle = streaks[Math.floor(r() * streaks.length)];
    c.globalAlpha = 0.12 + r() * 0.42;
    c.lineWidth = 0.6 + r() * 1.8;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 5, y + len);
    c.stroke();
  }
  for (let i = 0; i < 260; i++) {
    c.globalAlpha = 0.3 + r() * 0.4;
    c.fillStyle = '#e6d9a0';
    c.beginPath();
    c.arc(r() * w, h * (0.12 + r() * 0.78), 0.4 + r() * 0.6, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  // (le tour de la queue, en haut de l'image, et l'œil, en bas)
  for (const [from, to] of [[0, h * 0.16], [h, h * 0.94]]) {
    const ring = c.createLinearGradient(0, from, 0, to);
    ring.addColorStop(0, crown);
    ring.addColorStop(1, `${crown}00`);
    c.fillStyle = ring;
    c.fillRect(0, 0, w, h);
  }
}, { key: `pomme|${kind}`, repeat: false });

/** Le fruit : une sphère creusée en haut et en bas, un peu plus large aux épaules, à cinq côtes. */
function fruit() {
  const geo = new THREE.SphereGeometry(1, 36, 26);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const out = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    const dip = y > 0 ? 0.36 * Math.exp(-((out / 0.3) ** 2)) : 0.22 * Math.exp(-((out / 0.24) ** 2));
    const ribs = 1 + 0.022 * Math.cos(a * 5) * (0.4 + 0.6 * Math.abs(y));
    const wide = 1 + 0.07 * y;
    p.setXYZ(i, x * ribs * wide * RADIUS, (y - Math.sign(y) * dip) * 0.92 * RADIUS, z * ribs * wide * RADIUS);
  }
  geo.computeVertexNormals();
  return geo;
}

function leaf() {
  const geo = new THREE.PlaneGeometry(0.044, 0.024, 6, 4).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i) / 0.044 + 0.5;
    const z = p.getZ(i) * Math.sin(Math.PI * Math.min(1, 0.04 + k * 0.96)) ** 0.8;
    p.setXYZ(i, k * 0.044, Math.abs(z) * 0.5 - 0.012 * k * k, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** kind : 'red' (le cheval) ou 'green' (le mouton) ; l'origine au milieu du fruit. */
export function apple(keep, kind = 'red') {
  const std = (look) => keep(new THREE.MeshStandardMaterial(look));
  const g = assembled(keep, (b) => {
    b.add(fruit(), std({ map: keep(skinTexture(kind)), roughness: 0.36 }));
    b.add(tendril([[0, 0.018, 0], [0.001, 0.032, 0], [0.006, 0.048, 0.002]], taper(0.0014, 0.0021), { segs: 6, sides: 7 }), std({ color: 0x5d4528, roughness: 0.9 }));
    b.add(leaf(), std({ color: 0x5f8238, roughness: 0.62, side: THREE.DoubleSide }), [0.003, 0.04, 0.001], [0, 0.7, 0.3]);
  });
  g.name = 'pomme';
  return g;
}
