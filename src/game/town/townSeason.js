// 🏘️ La ville selon la saison : en hiver, le grand sapin, ses boules et les guirlandes de lumières au-dessus de la rue ;
// au printemps, des fanions et des pétales ; en été, les fanions ; en automne, les feuilles tombées et les citrouilles.

import * as THREE from 'three';

import { FIR_AT } from './townPlaces.js';

const BALLS = [0xc23a3a, 0xd9ae4f, 0xf1ece2, 0x3f6f9c];
const FLAGS = [0xd9534a, 0xf1e6cf, 0x4c7a5c, 0xe7b74a, 0x4f7fa0];
const LEAVES = [0xc8702c, 0xd99a3a, 0xa8502a, 0xb98a3c, 0x8f5a2e];
const PETALS = [0xf4cbd6, 0xf8e3e8, 0xf1b3c4];
// D'une façade à l'autre : [xa, xb, z] ; la guirlande pend au milieu.
const SPANS = [[-7.7, 1.2, -9.5], [-7.7, 1.2, -16.5], [-7.7, 1.2, -23.5], [-7.7, 1.2, -30.5], [-7.7, 1.2, -37.5], [-7.7, 1.2, -44]];
const HANG = { y: 5.4, sag: 0.75 };

/** Points le long d'une corde qui pend. */
function rope([xa, xb, z], n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [xa + (xb - xa) * t, HANG.y - HANG.sag * 4 * t * (1 - t), z];
  });
}

/** Des fanions de couleur. */
function bunting(b) {
  for (const span of SPANS) {
    const pts = rope(span, 14);
    for (let i = 0; i < pts.length - 1; i++) {
      const [p, q] = [pts[i], pts[i + 1]];
      b.rod('iron', p, q, 0.008, 0x4a4a48, 3);
      const g = new THREE.BufferGeometry();
      const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.36, p[2]];
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...mid, ...q], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
      g.computeVertexNormals();
      b.put('cloth', g, FLAGS[i % FLAGS.length]);
    }
  }
}

/** Des guirlandes de sapin et leurs ampoules (elles s'allument le soir, comme les fenêtres). */
function garlands(b) {
  for (const span of SPANS) {
    const pts = rope(span, 12);
    for (let i = 0; i < pts.length - 1; i++) {
      b.rod('leaf', pts[i], pts[i + 1], 0.075, 0x2f5a3a, 5);
      bulb(b, pts[i][0], pts[i][1] - 0.13, pts[i][2]);
    }
    const [x, y, z] = pts[6];
    star(b, x, y - 0.5, z);
  }
}

const bulb = (b, x, y, z, r = 0.05) => b.put('glass', new THREE.SphereGeometry(r, 6, 5), 0, [x, y, z]);

/** Une étoile à cinq branches, lumineuse le soir. */
function star(b, x, y, z, r = 0.34) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const k = i % 2 ? r * 0.44 : r;
    return new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k);
  });
  b.put('gloss', new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.05, bevelEnabled: false }), 0xe2b64f, [x, y, z - 0.025]);
  bulb(b, x, y, z + 0.05, 0.09);
  bulb(b, x, y, z - 0.05, 0.09);
}

/** Le grand sapin de la place, ses boules et ses lumières. */
function fir(b, world, rng) {
  b.local([FIR_AT.x, 0, FIR_AT.z], 0, () => {
    b.put('planks', new THREE.CylinderGeometry(0.75, 0.6, 0.6, 10), 0x7a5a3e, [0, 0.3, 0]);
    b.put('planks', new THREE.CylinderGeometry(0.16, 0.2, 1, 7), 0x5a4030, [0, 0.9, 0]);
    const H = 6.6;
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      const r = 2.1 * (1 - t) + 0.22;
      const cone = new THREE.ConeGeometry(r, 1.35, 13, 1, true);
      const p = cone.attributes.position;
      // (le bas de chaque étage : des branches plus ou moins longues, qui retombent)
      for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const g = 0.82 + 0.36 * (((k * 7 + i * 3) % 5) / 4); p.setXYZ(k, p.getX(k) * g, p.getY(k) - 0.14 * (g - 0.8), p.getZ(k) * g); }
      cone.computeVertexNormals();
      b.put('leaf', cone, i % 2 ? 0x2c5539 : 0x34623f, [0, 1.45 + t * (H - 1.2), 0], [0, i * 0.7, 0]);
      const n = Math.max(3, Math.round(9 * (1 - t)));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i * 0.9;
        const [x, y, z] = [Math.cos(a) * r * 0.9, 0.98 + t * (H - 1.2), Math.sin(a) * r * 0.9];
        if (k % 2) bulb(b, x, y + 0.12, z, 0.055);
        else b.put('gloss', new THREE.SphereGeometry(0.1, 9, 7), BALLS[(k + i) % BALLS.length], [x, y, z]);
      }
    }
    star(b, 0, H + 1.35, 0, 0.42);
    // (des paquets au pied)
    [[0.9, 0.5, 0xb23a3a], [-0.8, 0.8, 0x3f6f9c], [0.2, 1.1, 0xf1e6cf], [-0.4, -1, 0x4c7a5c]].forEach(([x, z, c], i) => {
      const s = 0.3 + (i % 3) * 0.08;
      b.box('paint', [s, s * 0.8, s], c, [x, s * 0.4, z], [0, i, 0]);
      b.box('paint', [s + 0.01, s * 0.82, 0.05], 0xe7c766, [x, s * 0.4, z], [0, i, 0]);
    });
  });
  world.colliders.push({ x: FIR_AT.x, z: FIR_AT.z, hw: 1, hd: 1, equip: true });
  return rng;
}

/** Des feuilles ou des pétales sur les pavés, plus serrés sous les arbres et le long des murs. */
function scatter(b, rng, colors, count, size) {
  for (let i = 0; i < count; i++) {
    const inStreet = rng() < 0.45;
    const side = rng() < 0.5 ? -1 : 1;
    const x = inStreet ? -3.2 + side * (2.2 + rng() * 2) : -7 + rng() * 23;
    const z = inStreet ? -6 - rng() * 38 : 5 + rng() * 21;
    const g = new THREE.CircleGeometry(size * (0.7 + rng() * 0.6), 5);
    b.put('cloth', g, colors[Math.floor(rng() * colors.length)], [x, 0.012 + rng() * 0.012, z], [-Math.PI / 2 + (rng() - 0.5) * 0.35, (rng() - 0.5) * 0.35, rng() * 6]);
  }
}

/** Des citrouilles près de la fontaine et des étals. */
function pumpkins(b) {
  [[-4.1, 23.6, 0.26], [-3.7, 23.2, 0.18], [-3.9, 11.4, 0.24], [5.6, 14.4, 0.27], [6.1, 14.8, 0.19], [-7.2, -12.8, 0.22]].forEach(([x, z, r], i) => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      b.put('paint', new THREE.SphereGeometry(r * 0.62, 8, 7), i % 2 ? 0xd9782c : 0xc9641f, [x + Math.cos(a) * r * 0.5, r * 0.72, z + Math.sin(a) * r * 0.5], null, [1, 1.12, 1]);
    }
    b.rod('leaf', [x, r * 1.25, z], [x + 0.03, r * 1.7, z], 0.025, 0x5d6b35, 5);
  });
}

export function dressSeason(b, world, season, rng) {
  if (season === 'winter') {
    garlands(b);
    fir(b, world, rng);
    return;
  }
  bunting(b);
  if (season === 'autumn') {
    scatter(b, rng, LEAVES, 170, 0.075);
    pumpkins(b);
  }
  if (season === 'spring') scatter(b, rng, PETALS, 90, 0.035);
}
