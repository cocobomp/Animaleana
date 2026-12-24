// 🤠 Le chapeau de cow-boy prêté pour l'épreuve : feutre mat, calotte pincée et creusée sur le dessus, bord relevé sur les
// côtés, ruban de cuir et sa petite étoile. Repère de la bombe (tackModels.js helmetModel) : origine au bas de la
// calotte, +y en haut, +z devant ; il se pose donc comme elle, à la taille de la coiffure.
import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { plain } from '../models/propKit.js';

const CROWN = { rx: 0.116, rz: 0.136, h: 0.118, taper: 0.84 };
const BRIM = { side: 0.082, front: 0.078, curl: 0.062, dip: 0.014, y: 0.004 };
const FELT = { tan: 0xb08a5b, brown: 0x6a4a31, black: 0x2b2826, cream: 0xd9c9a8 };
const BAND = 0x4a2f1f;

/** Surface réglée : fn(u de 0 à 1 autour, v de 0 à 1) → [x, y, z]. */
function sheet(nu, nv, fn) {
  const pos = [];
  const uv = [];
  const index = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      pos.push(...fn(i / nu, j / nv));
      uv.push(i / nu, j / nv);
      if (i === nu || j === nv) continue;
      const a = j * (nu + 1) + i;
      index.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

const around = (u) => [Math.sin(u * Math.PI * 2), Math.cos(u * Math.PI * 2)];

/** Calotte : les flancs montent, puis le dessus se creuse en long ; deux pincées devant. */
function crownPoint(u, v) {
  const [s, c] = around(u);
  const wall = Math.min(1, v / 0.55);
  const cap = Math.max(0, (v - 0.55) / 0.45);
  const taper = 1 - (1 - CROWN.taper) * wall ** 1.6;
  // (devant, la calotte est pincée de chaque côté)
  const pinch = 1 - 0.2 * wall ** 2 * Math.max(0, c) ** 3 * Math.min(1, Math.abs(s) * 2.6) * (1 - cap);
  const k = taper * pinch * Math.sqrt(1 - cap ** 1.7 * 0.999);
  const x = s * CROWN.rx * k;
  const z = c * CROWN.rz * k;
  const height = CROWN.h * (1 + 0.1 * Math.max(0, c));
  const crease = cap * 0.034 * Math.max(0, 1 - Math.abs(x) / 0.055) ** 0.8;
  return [x, wall * height + Math.sin(cap * Math.PI * 0.5) * 0.012 - crease, z];
}

/** Bord : relevé sur les côtés, un peu plongeant devant et derrière. */
function brimPoint(u, v) {
  const [s, c] = around(u);
  const side = Math.abs(s) ** 2.4;
  const out = v * (BRIM.side * side + BRIM.front * (1 - side));
  return [s * (CROWN.rx + out * (1 - 0.32 * side * v)), BRIM.y + BRIM.curl * side * v ** 2.2 - BRIM.dip * (1 - side) * v ** 1.5, c * (CROWN.rz + out)];
}

const bandPoint = (u, v) => {
  const [s, c] = around(u);
  return [s * (CROWN.rx + 0.0028), 0.006 + v * 0.02, c * (CROWN.rz + 0.0028)];
};

/** color : 'tan' | 'brown' | 'black' | 'cream'. */
export function cowboyHat(color = 'tan') {
  const g = new THREE.Group();
  const n = gfx.quality === 'high' ? 44 : 26;
  const felt = plain(FELT[color] ?? FELT.tan, 0.96, { side: THREE.DoubleSide });
  const leather = plain(BAND, 0.55, { side: THREE.DoubleSide });
  const steel = plain(0xd9d3c4, 0.3, { metalness: 0.85 });
  g.add(new THREE.Mesh(sheet(n, 16, crownPoint), felt), new THREE.Mesh(sheet(n, 6, brimPoint), felt), new THREE.Mesh(sheet(n, 1, bandPoint), leather));
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.011, 5), steel);
  star.position.set(0, 0.016, CROWN.rz + 0.005);
  g.add(star);
  g.userData.lent = true;
  return g;
}
