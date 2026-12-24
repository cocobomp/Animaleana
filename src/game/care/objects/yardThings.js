// Les objets de la cour posés près de l'animal : le seau de zinc renversé, l'arrosoir, le pot de fleurs, la brouette et sa
// paille. Les vrais modèles de la cour (yardKit.js) ; sans eux, une forme simple aux mêmes mesures.

import * as THREE from 'three';

import { rod } from '../../models/propKit.js';
import { yardKit } from '../../models/yardKit.js';
import { squareTub } from './squareTub.js';
import { canvasTex, noiseTexture, rng } from '../textures.js';
import { strawTexture } from './strawTexture.js';
import { assembled } from './assembled.js';
import { flowerMaterial, plantFlowers } from './wildflowers.js';

const std = (keep, look) => keep(new THREE.MeshStandardMaterial({ roughness: 0.8, ...look }));
const lathe = (profile, segs = 28) => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), segs);

/** Pose les vrais objets de la cour dans le lot b, puis garde leurs matières (à libérer) ; null sans eux. */
function realThings(keep, b) {
  const mats = {};
  const put = yardKit(b, mats);
  if (!put) return null;
  return (key, at, rot, scale) => {
    put(key, at, rot, scale);
    Object.values(mats).forEach((m) => keep(m));
  };
}

/** Tôle galvanisée : grise, marbrée, un peu salie au bas. */
function zincMaterial(keep) {
  const map = keep(canvasTex(128, 128, (c, w, h) => {
    const r = rng(17);
    c.fillStyle = '#a9afb0';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      c.fillStyle = r() < 0.5 ? `rgba(225,232,235,${r() * 0.2})` : `rgba(70,80,86,${r() * 0.16})`;
      c.beginPath();
      c.ellipse(r() * w, r() * h, 3 + r() * 9, 2 + r() * 5, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
  }, { key: 'zinc-soin' }));
  return std(keep, { map, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide });
}

/** Le seau, couché sur le côté : son ouverture vers +x, un peu vers nous. ~0,3 m. */
const LAID = { scale: 0.78, tilt: 0.13, y: 0.142, x: -0.17 };

export function tippedBucket(keep) {
  return assembled(keep, (b) => {
    const put = realThings(keep, b);
    if (put) {
      put('bucket', [LAID.x, LAID.y, 0], [0, 0, -Math.PI / 2 + LAID.tilt], LAID.scale);
      return;
    }
    const zinc = zincMaterial(keep);
    b.add(lathe([[0, 0.012], [0.1, 0.012], [0.105, 0], [0.15, 0.29], [0.158, 0.295], [0.146, 0.285], [0.1, 0.022], [0, 0.022]]), zinc, [LAID.x, LAID.y, 0], [0, 0, -Math.PI / 2 + LAID.tilt]);
    b.add(new THREE.TorusGeometry(0.15, 0.005, 6, 20, Math.PI), zinc, [0.1, 0.15, 0], [Math.PI / 2, 0.2, -Math.PI / 2]);
  });
}

/** L'arrosoir, la pomme vers +x. ~0,35 m. */
export function wateringCan(keep) {
  return assembled(keep, (b) => {
    const put = realThings(keep, b);
    if (put) {
      put('can', [0.03, 0, 0], Math.PI / 2, 1.4);
      return;
    }
    const zinc = zincMaterial(keep);
    b.add(lathe([[0, 0], [0.1, 0], [0.105, 0.01], [0.095, 0.2], [0.085, 0.215], [0, 0.22]]), zinc);
    rod(b, zinc, [0.08, 0.06, 0], [0.24, 0.27, 0], 0.013, 10);
    b.add(new THREE.CylinderGeometry(0.036, 0.013, 0.035, 16), zinc, [0.252, 0.285, 0], [0, 0, -0.65]);
    b.add(new THREE.TorusGeometry(0.085, 0.008, 8, 20, Math.PI), zinc, [-0.01, 0.2, 0]);
  });
}

/** Terre cuite : plus pâle par endroits (le calcaire de l'eau). */
const terracotta = (keep) => std(keep, { color: 0xd9a98c, map: keep(noiseTexture('#c0714c', 0.22, 23)), roughness: 0.95 });

/** Un pot en terre cuite et ses fleurs. ~0,35 m. */
export function flowerPot(keep, seed = 2) {
  return assembled(keep, (b) => {
    const put = realThings(keep, b);
    if (put) put('pot', [0, 0, 0], seed, [0.92, 0.88, 0.92]);
    else b.add(lathe([[0, 0], [0.078, 0], [0.105, 0.15], [0.122, 0.152], [0.125, 0.195], [0.11, 0.195], [0.1, 0.16], [0, 0.155]]), terracotta(keep));
    b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20), std(keep, { map: keep(noiseTexture('#4a3626', 0.35, 9)), roughness: 1 }), [0, 0.165, 0]);
    plantFlowers(b, flowerMaterial(keep), { seed, height: 0.17, spread: 0.085, count: 9, base: 0.168 });
  });
}

/** Tôle peinte en vert : éraflée aux arêtes, un peu terreuse. */
function paintedSteel(keep) {
  const map = keep(canvasTex(128, 128, (c, w, h) => {
    const r = rng(29);
    c.fillStyle = '#4c6f55';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      c.fillStyle = r() < 0.6 ? `rgba(150,130,95,${r() * 0.16})` : `rgba(20,35,25,${r() * 0.22})`;
      c.beginPath();
      c.ellipse(r() * w, r() * h, 2 + r() * 14, 1 + r() * 4, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(190,190,175,${0.15 + r() * 0.3})`;
      c.lineWidth = 0.5 + r() * 0.8;
      c.beginPath();
      const [x, y] = [r() * w, r() * h];
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 26, y + (r() - 0.5) * 12);
      c.stroke();
    }
  }, { key: 'tôle-verte' }));
  return std(keep, { map, roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide });
}

/** Un tas de paille bosselé, au bord irrégulier (demi-axes w et d, haut de h). */
function strawHeap(w, d, h) {
  const geo = new THREE.SphereGeometry(1, 26, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = geo.attributes.position;
  const { uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const bump = 1 + 0.09 * Math.sin(x * 9 + 1) * Math.cos(z * 8) + 0.05 * Math.sin(x * 17 + z * 21);
    p.setXYZ(i, x * w * bump, y * h * bump, z * d * bump);
    uv.setXY(i, x * w * 2.2, (z * d + y * h) * 2.2);
  }
  geo.computeVertexNormals();
  return geo;
}

/** La brouette, sa roue vers +x, un fond de paille dans la caisse. ~1,6 m. */
const BARROW = { tray: { at: [0.1, 0.44, 0], top: [0.88, 0.6], bottom: [0.5, 0.42], h: 0.26, tilt: -0.09 }, wheel: { x: 0.6, r: 0.175 }, grip: -0.8 };

export function wheelbarrow(keep) {
  return assembled(keep, (b) => {
    const { tray, wheel, grip } = BARROW;
    const steel = paintedSteel(keep);
    const wood = std(keep, { map: keep(noiseTexture('#9a7a52', 0.2, 31)), roughness: 0.85 });
    const iron = std(keep, { color: 0x3b3c3e, roughness: 0.6, metalness: 0.5 });
    b.add(squareTub(tray), steel, tray.at, [0, 0, tray.tilt]);
    b.add(strawHeap(0.36, 0.24, 0.16), std(keep, { map: keep(strawTexture()), roughness: 1 }), [tray.at[0], tray.at[1] + 0.15, 0], [0, 0, tray.tilt]);
    const put = realThings(keep, b);
    if (put) put('tyre', [wheel.x, 0, 0], 0, [(wheel.r * 2) / 0.6, (wheel.r * 2) / 0.6, 0.52]);
    else b.add(new THREE.TorusGeometry(wheel.r - 0.04, 0.04, 10, 26), iron, [wheel.x, wheel.r, 0]);
    b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18), steel, [wheel.x, wheel.r, 0], [Math.PI / 2, 0, 0]);
    rod(b, iron, [wheel.x, wheel.r, -0.16], [wheel.x, wheel.r, 0.16], 0.011, 8);
    for (const s of [-1, 1]) {
      rod(b, wood, [wheel.x + 0.06, wheel.r + 0.01, s * 0.125], [grip, 0.6, s * 0.27], 0.02, 10);
      rod(b, iron, [grip - 0.005, 0.601, s * 0.27], [grip + 0.12, 0.55, s * 0.257], 0.025, 10);
      rod(b, iron, [-0.2, 0.42, s * 0.21], [-0.3, 0, s * 0.23], 0.012, 7);
      rod(b, iron, [0.12, 0.32, s * 0.17], [-0.3, 0.012, s * 0.23], 0.01, 7);
    }
    rod(b, iron, [-0.3, 0.012, -0.23], [-0.3, 0.012, 0.23], 0.01, 7);
  });
}
