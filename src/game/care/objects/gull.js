// Une mouette posée : la poitrine blanche, le manteau gris, le bout des ailes noir, le bec jaune taché de rouge ; elle
// tourne la tête. ~0,2 m de haut.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { taper, tendril } from './tendril.js';

/** L'aile pliée, de l'épaule (à gauche) à la pointe : rangs de plumes grises, liseré blanc, rémiges noires. */
const wingTexture = () => canvasTex(256, 64, (c, w, h) => {
  const r = rng(151);
  c.fillStyle = '#9aa3ab';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#23252a';
  c.fillRect(w * 0.7, 0, w * 0.3, h);
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 26; i++) {
      const [x, y] = [i * 10 + (row % 2) * 5, 6 + row * 12];
      c.strokeStyle = x > w * 0.68 ? 'rgba(210,214,218,0.35)' : 'rgba(70,78,88,0.45)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.arc(x, y, 8, -0.7, 0.9);
      c.stroke();
    }
  }
  for (const x of [0.78, 0.86, 0.94]) {
    c.fillStyle = '#eef0f0';
    c.beginPath();
    c.ellipse(w * x, h * (0.3 + r() * 0.4), 3.4, 5, 0.4, 0, Math.PI * 2);
    c.fill();
  }
}, { key: 'aile-mouette' });

const bodyRadius = (k) => 0.05 * Math.max(0.03, Math.sin(Math.PI * Math.min(1, 0.03 + k * 0.96)) ** 0.75 * (1.12 - 0.42 * k));

function head(keep, white) {
  const std = (color, roughness = 0.5) => keep(new THREE.MeshStandardMaterial({ color, roughness }));
  const [bill, red, dark, ring] = [std(0xd9a62c), std(0xb8352a), std(0x14110e, 0.12), std(0xc9913a)];
  return assembled(keep, (b) => {
    b.add(new THREE.SphereGeometry(0.0265, 20, 14), white, [0.006, 0.004, 0], null, [1.18, 0.98, 0.9]);
    b.add(tendril([[0.028, 0.002, 0], [0.05, 0.001, 0], [0.064, -0.0055, 0]], taper(0.0072, 0.0016), { segs: 8, sides: 8 }), bill, null, null, [1, 1, 0.72]);
    b.add(new THREE.SphereGeometry(0.0022, 8, 6), red, [0.0545, -0.0046, 0], null, [1.4, 1, 1.5]);
    for (const s of [-1, 1]) {
      b.add(new THREE.SphereGeometry(0.0044, 10, 8), ring, [0.0165, 0.0095, s * 0.0196]);
      b.add(new THREE.SphereGeometry(0.0034, 10, 8), dark, [0.0172, 0.0097, s * 0.0215]);
    }
  });
}

function legs(b, pink) {
  for (const s of [-1, 1]) {
    b.add(tendril([[0.004, 0.066, s * 0.017], [0.002, 0.036, s * 0.019], [0.006, 0.003, s * 0.02]], () => 0.0026, { segs: 5, sides: 6 }), pink);
    const foot = new THREE.CircleGeometry(0.024, 6, -0.62, 1.24).rotateX(-Math.PI / 2);
    b.add(foot, pink, [0.002, 0.002, s * 0.021]);
  }
}

export function gull(keep) {
  const white = keep(new THREE.MeshStandardMaterial({ color: 0xf1f1ec, roughness: 0.85 }));
  const grey = keep(new THREE.MeshStandardMaterial({ map: keep(wingTexture()), roughness: 0.8 }));
  const pink = keep(new THREE.MeshStandardMaterial({ color: 0xc88a7c, roughness: 0.6, side: THREE.DoubleSide }));
  const g = assembled(keep, (b) => {
    b.add(tendril([[0.066, 0.108, 0], [0.03, 0.1, 0], [-0.03, 0.097, 0], [-0.075, 0.1, 0], [-0.112, 0.103, 0]], bodyRadius, { segs: 22, sides: 18 }), white);
    b.add(tendril([[0.045, 0.108, 0], [0.066, 0.135, 0], [0.071, 0.162, 0]], (k) => 0.032 - 0.0095 * k, { segs: 8, sides: 16 }), white);
    for (const s of [-1, 1]) {
      const wing = tendril([[0.052, 0.117, s * 0.036], [0, 0.119, s * 0.043], [-0.06, 0.113, s * 0.03], [-0.14, 0.107, s * 0.006]], (k) => 0.026 * Math.sin(Math.PI * Math.min(1, 0.1 + k * 0.86)) ** 0.8 + 0.0012, { segs: 18, sides: 12 });
      b.add(wing, grey, [0, 0, s * 0.012], null, [1, 1, 0.72]);
    }
    legs(b, pink);
  });
  const crown = head(keep, white);
  crown.position.set(0.073, 0.172, 0);
  g.add(crown);
  let t = Math.random() * 4;
  g.userData.step = (dt) => {
    t += dt;
    crown.rotation.y = Math.sin(t * 0.7) * 0.6;
    crown.rotation.z = Math.max(0, Math.sin(t * 1.9)) * 0.08;
  };
  return g;
}
