// La balle de jeu : du feutre usé, la couture pâle d'une balle de tennis.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';

const W = 256;
const H = 128;
const SEAM = { a: 0.7, b: 0.3, half: 0.055, steps: 420 };

/** Le point de la couture (sur une sphère de rayon 1) à l'angle t. */
const seamAt = (t) => [SEAM.a * Math.cos(t) + SEAM.b * Math.cos(3 * t), 2 * Math.sqrt(SEAM.a * SEAM.b) * Math.sin(2 * t), SEAM.a * Math.sin(t) - SEAM.b * Math.sin(3 * t)];

function paintSeam(c, color, half) {
  c.fillStyle = color;
  for (let i = 0; i < SEAM.steps; i++) {
    const [x, y, z] = seamAt((i / SEAM.steps) * Math.PI * 2);
    const lat = Math.asin(y);
    const u = (Math.atan2(z, -x) / (Math.PI * 2) + 1) % 1;
    const wide = Math.min(W, (half / Math.max(0.05, Math.cos(lat)) / (Math.PI * 2)) * W);
    // (une fois de chaque côté : la couture passe d'un bord à l'autre de l'image)
    for (const k of [-1, 0, 1]) {
      c.beginPath();
      c.ellipse((u + k) * W, (0.5 - lat / Math.PI) * H, wide, (half / Math.PI) * H, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
}

function paintBall(c, color) {
  const r = rng(13);
  c.fillStyle = color;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(255,250,225,${r() * 0.2})` : `rgba(45,35,20,${r() * 0.2})`;
    c.fillRect(r() * W, r() * H, 1 + r() * 2, 1);
  }
  for (let i = 0; i < 9; i++) {
    // (la terre et l'herbe où elle a roulé)
    const [x, y, s] = [r() * W, r() * H, 8 + r() * 22];
    const mud = c.createRadialGradient(x, y, 0, x, y, s);
    mud.addColorStop(0, 'rgba(92,72,45,0.32)');
    mud.addColorStop(1, 'rgba(92,72,45,0)');
    c.fillStyle = mud;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  paintSeam(c, 'rgba(40,40,20,0.28)', SEAM.half * 1.5);
  paintSeam(c, '#e6e0cd', SEAM.half);
}

/** color : '#rrggbb' ; r : le rayon (m). Posée au sol. */
export function toyBall(keep, color, r = 0.05) {
  const map = keep(canvasTex(W, H, (c) => paintBall(c, color), { key: `balle|${color}`, repeat: false }));
  const ball = new THREE.Mesh(keep(new THREE.SphereGeometry(r, 32, 20)), keep(new THREE.MeshStandardMaterial({ map, roughness: 0.95 })));
  ball.position.y = r;
  ball.rotation.set(0.5, 0.4, 0.3);
  ball.castShadow = true;
  ball.receiveShadow = true;
  const g = new THREE.Group();
  g.add(ball);
  return g;
}
