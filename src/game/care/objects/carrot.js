// Une carotte : sa racine striée, un peu tordue, et ses fanes en dentelle. La friandise qu'on tend (props.js) et la botte
// pendue au clapier.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { cutoutMaterial } from './cutout.js';
import { taper, tendril } from './tendril.js';
import { forgedIron, nail } from './wallNail.js';

const FROND = { w: 96, h: 160 };

const rootTexture = () => canvasTex(64, 256, (c, w, h) => {
  const r = rng(131);
  c.fillStyle = '#d9752a';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 50; i++) {
    c.fillStyle = r() < 0.65 ? `rgba(120,52,14,${0.15 + r() * 0.35})` : `rgba(255,190,120,${0.15 + r() * 0.3})`;
    c.fillRect(r() * w * 0.7, r() * h, 8 + r() * w * 0.6, 0.8 + r() * 1.8);
  }
  for (let i = 0; i < 420; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(90,45,20,${r() * 0.25})` : `rgba(255,205,150,${r() * 0.25})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  // (le collet, verdi et terreux)
  const crown = c.createLinearGradient(0, 0, 0, h * 0.12);
  crown.addColorStop(0, 'rgba(96,86,40,0.85)');
  crown.addColorStop(1, 'rgba(96,86,40,0)');
  c.fillStyle = crown;
  c.fillRect(0, 0, w, h * 0.12);
}, { key: 'racine-carotte' });

/** Une fane : une tige, des folioles de plus en plus courtes, découpées fin. */
function paintFrond(c, w, h) {
  const r = rng(137);
  const sprig = (x, y, a, len, depth) => {
    c.strokeStyle = ['#4e6f30', '#63873c', '#789c48'][Math.min(2, depth + (r() < 0.3 ? 1 : 0))];
    c.lineWidth = 3.4 - depth * 0.7;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
    if (depth > 1) return;
    const count = depth ? 5 : 9;
    for (let i = 1; i <= count; i++) {
      const k = depth ? i / count : 0.24 + (0.76 * i) / count;
      for (const s of [-1, 1]) sprig(x + Math.cos(a) * len * k, y + Math.sin(a) * len * k, a + s * (0.85 - k * 0.25), len * (depth ? 0.36 : 0.34) * (1.25 - k * 0.8), depth + 1);
    }
  };
  sprig(w / 2, h - 2, -Math.PI / 2, h * 0.86, 0);
}

export const carrotMaterials = (keep) => ({
  root: keep(new THREE.MeshStandardMaterial({ map: keep(rootTexture()), roughness: 0.62 })),
  frond: cutoutMaterial(keep, {
    ...FROND, key: 'fane', draw: paintFrond, look: { roughness: 0.8, alphaTest: 0.4 },
    ground: (c, w, h) => {
      c.fillStyle = '#5f823a';
      c.fillRect(0, 0, w, h);
    },
  }),
});

/** La racine : le collet à l'origine, la pointe à len vers -y. */
function rootGeometry(len, radius, seed) {
  const r = rng(seed);
  const [bend, turn] = [len * 0.05 * (r() - 0.5) * 2, r() * 6];
  const path = [[0, 0, 0], [Math.cos(turn) * bend, -len * 0.45, Math.sin(turn) * bend], [0, -len * 0.85, 0], [-Math.cos(turn) * bend * 0.6, -len, 0]];
  const geo = tendril(path, (k) => radius * Math.min(1, 0.55 + k * 9) * (1 - k ** 1.25 * 0.93) * (1 + 0.035 * Math.sin(k * 70 + seed)), { segs: 26, sides: 12 });
  const { uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), 1 - uv.getX(i));
  return geo;
}

/** Pose une carotte dans le lot b, le collet en at, tournée de rot. */
export function addCarrot(b, { root, frond }, { at, rot, len = 0.12, radius = 0.015, seed = 1, fronds = 4, leaf = 0.09 }) {
  const place = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at);
  const put = (geo, material) => b.add(geo.applyMatrix4(place), material);
  put(rootGeometry(len, radius, seed), root);
  put(new THREE.SphereGeometry(radius * 0.56, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), root);
  const r = rng(seed + 7);
  for (let i = 0; i < fronds; i++) {
    const [a, out] = [i * 2.4 + r(), 0.12 + r() * 0.34];
    const card = new THREE.PlaneGeometry(leaf * 0.6, leaf, 2, 4).translate(0, leaf / 2, 0);
    const p = card.attributes.position;
    // (la fane retombe)
    for (let k = 0; k < p.count; k++) p.setZ(k, 1.6 * (p.getY(k) ** 2 / leaf) * out + Math.abs(p.getX(k)) * 0.3);
    card.computeVertexNormals();
    put(card.rotateX(out * 0.6).rotateY(a), frond);
  }
}

/** La carotte qu'on tend, couchée le long de x : le collet et ses fanes vers -x. len : la racine seule (m). */
export function carrotTreat(keep, len = 0.17) {
  const g = assembled(keep, (b) => {
    addCarrot(b, carrotMaterials(keep), { at: [-len / 2, 0, 0], rot: [0, 0, Math.PI / 2], len, radius: len * 0.112, seed: 3, fronds: 6, leaf: len * 0.62 });
  });
  g.name = 'carotte';
  return g;
}

/** Une botte de carottes pendue à un clou par sa ficelle, en éventail, la pointe en bas. ~0,2 m. */
export function hungCarrots(keep, seed = 1) {
  const mats = carrotMaterials(keep);
  const twine = keep(new THREE.MeshStandardMaterial({ color: 0xb59f70, roughness: 1 }));
  return assembled(keep, (b) => {
    for (let i = 0; i < 5; i++) {
      const tilt = (i - 2) * 0.17;
      addCarrot(b, mats, { at: [Math.sin(tilt) * 0.022, 0.118 + (i % 2) * 0.004, 0.02 + (i % 2) * 0.014], rot: [0.05, i * 1.3, tilt], len: 0.105 + ((i * 7) % 3) * 0.007, radius: 0.0135, seed: seed + i, fronds: 3, leaf: 0.062 });
    }
    for (const y of [0.129, 0.133, 0.137]) b.add(new THREE.TorusGeometry(0.0165, 0.0018, 5, 16), twine, [0, y, 0.026], [Math.PI / 2 + 0.1, 0, 0], [1, 1, 1]);
    for (const s of [-1, 1]) b.add(tendril([[s * 0.008, 0.136, 0.036], [s * 0.006, 0.17, 0.03], [0, 0.2, 0.014]], taper(0.0013, 0.0013), { segs: 6, sides: 5 }), twine);
    nail(b, forgedIron(keep), [0, 0.199], 0.02);
  }, { shadow: false });
}
