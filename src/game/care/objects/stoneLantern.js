// Une lanterne de pierre japonaise : le socle et le fût, le feu et son abri à six pans, le toit aux coins relevés, le bouton.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';

const SIDES = 6;

/** Granit gris, moucheté, verdi par la mousse. */
const graniteTexture = () => canvasTex(256, 128, (c, w, h) => {
  const r = rng(51);
  c.fillStyle = '#9b978b';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(52,50,46,${r() * 0.42})` : `rgba(230,228,218,${r() * 0.42})`;
    c.fillRect(r() * w, r() * h, 1 + r(), 1 + r());
  }
  for (let i = 0; i < 26; i++) {
    const [x, y, s] = [r() * w, r() * h, 8 + r() * 22];
    const moss = c.createRadialGradient(x, y, 0, x, y, s);
    moss.addColorStop(0, `rgba(94,108,58,${0.25 + r() * 0.35})`);
    moss.addColorStop(1, 'rgba(94,108,58,0)');
    c.fillStyle = moss;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
}, { key: 'granit-lanterne' });

/** Un volume tourné à six pans, aux arêtes nettes. profile : [[rayon, hauteur], …] de bas en haut. */
function hexagon(profile) {
  const geo = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), SIDES).toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}

/** Le toit : une pente creuse, dont les six coins se relèvent. */
function roof() {
  const profile = [[0.205, 0], [0.21, 0.012], [0.17, 0.03], [0.12, 0.052], [0.07, 0.082], [0.035, 0.11], [0, 0.112]];
  const geo = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), SIDES * 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const out = Math.hypot(x, z);
    const corner = Math.abs((((Math.atan2(x, z) / (Math.PI * 2)) * SIDES + SIDES) % 1) - 0.5) * 2;
    const pull = 1 - 0.115 * (1 - corner ** 2);
    p.setXYZ(i, x * pull, y + 0.034 * (out / 0.21) ** 3 * corner ** 4, z * pull);
  }
  geo.computeVertexNormals();
  return geo;
}

/** L'abri du feu : six montants, un plancher et un plafond ; on voit au travers. */
function fireBox(b, stone, dark) {
  const { low, high, r } = { low: 0.425, high: 0.55, r: 0.092 };
  b.add(hexagon([[0, low], [r, low], [r, low + 0.018], [0, low + 0.018]]), stone);
  b.add(hexagon([[0, high - 0.02], [r, high - 0.02], [r, high], [0, high]]), stone);
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.03, high - low, 0.03), stone, [Math.sin(a) * (r - 0.014), (low + high) / 2, Math.cos(a) * (r - 0.014)], [0, a, 0]);
    // (deux pans pleins sur six, percés d'une lune)
    if (i % 3 === 0) b.add(new THREE.BoxGeometry(0.075, high - low, 0.012), stone, [Math.sin(a + Math.PI / SIDES) * (r - 0.02), (low + high) / 2, Math.cos(a + Math.PI / SIDES) * (r - 0.02)], [0, a + Math.PI / SIDES, 0]);
  }
  b.add(new THREE.CylinderGeometry(0.02, 0.026, 0.045, 10), dark, [0, low + 0.04, 0]);
}

export function stoneLantern(keep) {
  const map = keep(graniteTexture());
  const stone = keep(new THREE.MeshStandardMaterial({ map, roughness: 0.97, side: THREE.DoubleSide }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 1 }));
  return assembled(keep, (b) => {
    b.add(hexagon([[0, 0], [0.15, 0], [0.15, 0.035], [0.135, 0.045], [0.12, 0.07], [0.075, 0.085], [0, 0.085]]), stone);
    b.add(new THREE.LatheGeometry([[0.052, 0.08], [0.049, 0.2], [0.058, 0.205], [0.058, 0.225], [0.049, 0.23], [0.05, 0.345]].map((p) => new THREE.Vector2(...p)), 20), stone);
    b.add(hexagon([[0.05, 0.34], [0.085, 0.36], [0.125, 0.385], [0.128, 0.41], [0.118, 0.426], [0, 0.428]]), stone);
    fireBox(b, stone, dark);
    b.add(roof(), stone, [0, 0.552, 0]);
    b.add(new THREE.LatheGeometry([[0.03, 0], [0.034, 0.008], [0.022, 0.016], [0.031, 0.03], [0.024, 0.045], [0.006, 0.058], [0, 0.062]].map((p) => new THREE.Vector2(...p)), 16), stone, [0, 0.655, 0]);
  });
}
