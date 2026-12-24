// Un nichoir en planches grisées : le toit à deux pans, le trou d'envol usé, son perchoir, pendu à son clou.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { forgedIron, nail } from './wallNail.js';

const BOX = { w: 0.135, h: 0.155, d: 0.11, wall: 0.012, peak: 0.052 };
const HOLE = { y: 0.112, r: 0.0175 };

/** Du pin resté dehors : le fil creusé, gris-brun, quelques nœuds. tint : sa couleur. */
const oldPine = (tint, seed) => canvasTex(128, 128, (c, w, h) => {
  const r = rng(seed);
  c.fillStyle = tint;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    c.strokeStyle = r() < 0.6 ? `rgba(48,36,26,${0.08 + r() * 0.3})` : `rgba(225,212,190,${0.06 + r() * 0.2})`;
    c.lineWidth = 0.5 + r() * 1.4;
    const x = r() * w;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + (r() - 0.5) * 9, h * 0.3, x + (r() - 0.5) * 9, h * 0.7, x + (r() - 0.5) * 7, h);
    c.stroke();
  }
  for (let i = 0; i < 3; i++) {
    c.fillStyle = 'rgba(52,34,22,0.7)';
    c.beginPath();
    c.ellipse(r() * w, r() * h, 3 + r() * 3, 5 + r() * 4, 0, 0, Math.PI * 2);
    c.fill();
  }
}, { key: `vieux-pin|${tint}` });

/** La façade : un pentagone percé du trou d'envol, épais d'une planche. */
function gable() {
  const { w, h, wall, peak } = BOX;
  const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, h + peak], [-w / 2, h]].map((p) => new THREE.Vector2(...p)));
  const hole = new THREE.Path();
  hole.absarc(0, HOLE.y, HOLE.r, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: wall, bevelEnabled: false, curveSegments: 10 });
  const { uv, position: p } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.15, p.getY(i) / 0.2);
  return geo;
}

export function birdhouse(keep) {
  const std = (look) => keep(new THREE.MeshStandardMaterial({ roughness: 0.92, ...look }));
  const pine = std({ map: keep(oldPine('#a08a6c', 91)) });
  const roof = std({ map: keep(oldPine('#6d665c', 92)) });
  const inside = std({ color: 0x14100c });
  return assembled(keep, (b) => {
    const { w, h, d, wall, peak } = BOX;
    const front = 0.012 + d;
    b.add(gable(), pine, [0, 0, front - wall]);
    b.add(new THREE.PlaneGeometry(w - 0.01, h), inside, [0, h / 2, front - wall - 0.012]);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(wall, h, d - wall), pine, [s * (w - wall) / 2, h / 2, 0.012 + (d - wall) / 2]);
    b.add(new THREE.BoxGeometry(w + 0.014, 0.012, d + 0.008), pine, [0, 0.002, 0.012 + d / 2]);
    // (la planche du dos, plus haute, où passe le clou)
    b.add(new THREE.BoxGeometry(0.075, 0.245, 0.012), pine, [0, 0.112, 0.006]);
    const slope = Math.atan2(peak, w / 2);
    const len = Math.hypot(peak, w / 2) + 0.03;
    for (const s of [-1, 1]) {
      const at = len / 2 - 0.002;
      b.add(new THREE.BoxGeometry(len, 0.011, d + 0.04), roof, [s * Math.cos(slope) * at, h + peak + 0.007 - Math.sin(slope) * at, 0.022 + d / 2], [0, 0, -s * slope]);
    }
    const iron = forgedIron(keep);
    b.add(new THREE.TorusGeometry(HOLE.r + 0.0022, 0.0024, 6, 24), iron, [0, HOLE.y, front]);
    b.add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.05, 8), pine, [0, HOLE.y - 0.036, front + 0.02], [Math.PI / 2, 0, 0]);
    nail(b, iron, [0, 0.222], 0.016);
  });
}
