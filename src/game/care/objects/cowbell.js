// Une cloche de vache pendue à son large collier de cuir : le bronze patiné, la courroie brodée, sa boucle.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { forgedIron, nail } from './wallNail.js';

const BELL = [[0, 0.118], [0.02, 0.117], [0.036, 0.11], [0.044, 0.097], [0.047, 0.075], [0.051, 0.05], [0.058, 0.026], [0.069, 0.008], [0.073, 0], [0.069, 0], [0.055, 0.024], [0.046, 0.05]];
const STRAP = { w: 0.062, from: 0.125, to: 0.325 };

/** Le bronze : doré là où on le frotte, brun dans les creux ; deux filets et une frise en relief peinte. */
const bronzeTexture = () => canvasTex(256, 128, (c, w, h) => {
  const r = rng(101);
  c.fillStyle = '#a8823e';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(66,44,18,${r() * 0.24})` : `rgba(240,212,140,${r() * 0.2})`;
    c.beginPath();
    c.ellipse(r() * w, r() * h, 3 + r() * 12, 1 + r() * 4, 0, 0, Math.PI * 2);
    c.fill();
  }
  for (const y of [38, 42, 74, 78]) {
    c.fillStyle = 'rgba(52,34,12,0.6)';
    c.fillRect(0, y, w, 1.5);
    c.fillStyle = 'rgba(250,226,160,0.6)';
    c.fillRect(0, y + 1.5, w, 1);
  }
  // (une frise de petites fleurs)
  for (let i = 0; i < 12; i++) {
    const [x, y] = [((i + 0.5) / 12) * w, 58];
    for (let k = 0; k < 6; k++) {
      c.fillStyle = 'rgba(250,226,160,0.5)';
      c.beginPath();
      c.arc(x + Math.cos(k * 1.047) * 4.4, y + Math.sin(k * 1.047) * 4.4, 2, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = 'rgba(52,34,12,0.6)';
    c.beginPath();
    c.arc(x, y, 1.8, 0, Math.PI * 2);
    c.fill();
  }
}, { key: 'bronze-cloche' });

/** La courroie vue de face : cuir noir, bande de laine rouge brodée d'edelweiss, coutures claires. */
const strapTexture = () => canvasTex(96, 256, (c, w, h) => {
  const r = rng(103);
  c.fillStyle = '#2e2018';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#9a2f28';
  c.fillRect(20, 0, w - 40, h);
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(255,220,190,${r() * 0.12})` : `rgba(0,0,0,${r() * 0.2})`;
    c.fillRect(r() * w, r() * h, 1.5, 1.5);
  }
  c.setLineDash([5, 4]);
  c.strokeStyle = '#d9c79a';
  c.lineWidth = 1.6;
  for (const x of [8, 16, w - 16, w - 8]) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }
  c.setLineDash([]);
  for (let y = 24; y < h; y += 44) {
    for (let k = 0; k < 7; k++) {
      c.save();
      c.translate(w / 2, y);
      c.rotate((k / 7) * Math.PI * 2);
      c.fillStyle = '#ece6d6';
      c.beginPath();
      c.ellipse(9, 0, 7.5, 3, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    c.fillStyle = '#d6aa3a';
    c.beginPath();
    c.arc(w / 2, y, 3.6, 0, Math.PI * 2);
    c.fill();
  }
}, { key: 'courroie-cloche', repeat: false });

export function cowbell(keep) {
  const std = (look) => keep(new THREE.MeshStandardMaterial(look));
  const bronze = std({ map: keep(bronzeTexture()), roughness: 0.38, metalness: 0.72, side: THREE.DoubleSide });
  const strap = std({ map: keep(strapTexture()), roughness: 0.85 });
  const iron = forgedIron(keep);
  return assembled(keep, (b) => {
    b.add(new THREE.LatheGeometry(BELL.map((p) => new THREE.Vector2(...p)), 32), bronze, [0, 0.008, 0.076]);
    b.add(new THREE.SphereGeometry(0.012, 12, 8), iron, [0, 0.008, 0.076]);
    b.add(new THREE.TorusGeometry(0.017, 0.0055, 8, 18), bronze, [0, 0.13, 0.076], null, [1.5, 1, 1]);
    // (le collier passe sur le clou : on en voit la face large, un peu bombée)
    const len = STRAP.to - STRAP.from;
    const band = new THREE.BoxGeometry(STRAP.w, len, 0.006, 1, 10, 1);
    const p = band.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = p.getY(i) / len + 0.5;
      p.setXYZ(i, p.getX(i) * (1 - 0.12 * k), p.getY(i), p.getZ(i) + 0.058 * Math.sqrt(Math.max(0, 1 - k ** 5)));
    }
    band.computeVertexNormals();
    b.add(band, strap, [0, (STRAP.from + STRAP.to) / 2, 0.018]);
    for (const [x, y, w, h] of [[0, 0.205, 0.074, 0.007], [0, 0.16, 0.074, 0.007], [-0.034, 0.1825, 0.007, 0.05], [0.034, 0.1825, 0.007, 0.05]]) b.add(new THREE.BoxGeometry(w, h, 0.008), bronze, [x, y, 0.081]);
    nail(b, iron, [0, STRAP.to - 0.012], 0.03);
  });
}
