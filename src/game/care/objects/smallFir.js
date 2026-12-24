// Un jeune sapin : des étages de branches qui retombent, leurs aiguilles peintes, plus claires au bout.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { noiseTexture, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { cutoutMaterial } from './cutout.js';

const TREE = { height: 0.9, reach: 0.31, whorls: 13, low: 0.09 };
const CARD = { w: 128, h: 64 };

/** Une branche vue d'en haut : un axe, ses rameaux en arête, leurs aiguilles. */
function paintBranch(c, w, h) {
  const r = rng(61);
  const needle = (x, y, a, len) => {
    c.strokeStyle = ['#486c4a', '#557c53', '#668f5c', '#86ab68'][Math.min(3, Math.floor((x / w) * 2 + r() * 2.2))];
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  };
  const twig = (x0, y0, a, len) => {
    for (let k = 0; k < len; k += 1.5) {
      const [x, y] = [x0 + Math.cos(a) * k, y0 + Math.sin(a) * k];
      for (const s of [-1, 1]) needle(x, y, a + s * (0.75 + r() * 0.3), 6.5 + r() * 3);
    }
    needle(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len, a, 6);
  };
  twig(0, h / 2, 0, w - 9);
  for (let i = 0; i < 8; i++) {
    const x = 6 + i * 12.5;
    for (const s of [-1, 1]) twig(x + s * 2, h / 2, s * (0.78 + r() * 0.12), (1 - i / 9) * 30 * (0.8 + r() * 0.3));
  }
}

/** Une branche de longueur len qui part de l'axe vers +x, retombe et se redresse au bout ; en « V » pour l'épaisseur. */
function branch(len, droop) {
  const halves = [-1, 1].map((side) => {
    const geo = new THREE.PlaneGeometry(1, 0.5, 4, 1).translate(0.5, side * 0.25, 0);
    const { position: p, uv } = geo.attributes;
    for (let i = 0; i < p.count; i++) {
      const [k, out] = [p.getX(i), p.getY(i)];
      uv.setXY(i, k, 0.5 + out);
      p.setXYZ(i, k * len, len * (-droop * Math.sin(k * Math.PI * 0.72) - Math.abs(out) * 0.34), out * len * 0.62);
    }
    return geo;
  });
  const geo = mergeGeometries(halves);
  halves.forEach((h) => h.dispose());
  geo.computeVertexNormals();
  // (les normales vers le ciel et le dehors : le feuillage prend la lumière en masse, pas carte par carte)
  const n = geo.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    if (v.y < 0) v.negate();
    v.set(v.x * 0.5 + 0.5, v.y * 0.6 + 0.5, v.z * 0.6).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

export function smallFir(keep, seed = 1) {
  const r = rng(seed + 40);
  const needles = cutoutMaterial(keep, {
    ...CARD, key: 'branche-sapin', draw: paintBranch, look: { roughness: 0.9, alphaTest: 0.42 },
    ground: (c, w, h) => {
      c.fillStyle = '#557c53';
      c.fillRect(0, 0, w, h);
    },
  });
  const bark = keep(new THREE.MeshStandardMaterial({ map: keep(noiseTexture('#5d4a38', 0.35, 14, 64)), roughness: 1 }));
  return assembled(keep, (b) => {
    b.add(new THREE.CylinderGeometry(0.004, 0.022, TREE.height * 0.95, 8), bark, [0, TREE.height * 0.475, 0]);
    for (let i = 0; i < TREE.whorls; i++) {
      const k = i / (TREE.whorls - 1);
      const y = TREE.low + (TREE.height * 0.93 - TREE.low) * k ** 0.9;
      const count = Math.round(9 - k * 4);
      for (let j = 0; j < count; j++) {
        const len = TREE.reach * (1 - k * 0.86) * (0.84 + r() * 0.26);
        b.add(branch(len, 0.3 - k * 0.34), needles, [0, y + (r() - 0.5) * 0.02, 0], [0, i * 1.9 + (j / count) * Math.PI * 2 + r() * 0.25, 0]);
      }
    }
    // (la flèche)
    for (const a of [0, Math.PI / 2]) b.add(new THREE.PlaneGeometry(0.1, 0.05).rotateZ(Math.PI / 2), needles, [0, TREE.height * 0.955, 0], [0, a, 0]);
  });
}
