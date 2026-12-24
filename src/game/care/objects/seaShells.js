// Des coquillages sur le sable : deux coquilles Saint-Jacques à côtes et un bulot.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { spiralShell } from './spiralShell.js';

const FAN = { spread: 1.32, ribs: 15, around: 60, along: 9, dome: 0.3, rib: 0.035 };

/** Une valve de Saint-Jacques posée sur son bord : la charnière à l'origine, l'éventail vers +x, bombée vers +y. */
function scallop(size) {
  const pos = [];
  const uv = [];
  const index = [];
  for (let j = 0; j <= FAN.along; j++) {
    const s = j / FAN.along;
    for (let i = 0; i <= FAN.around; i++) {
      const t = (i / FAN.around) * 2 - 1;
      const wave = Math.cos(t * FAN.ribs * Math.PI);
      const reach = size * (1 - 0.1 * t * t) * (1 + 0.02 * wave * s) * (s * 0.97 + 0.03);
      const a = t * FAN.spread * (0.72 + 0.28 * Math.sqrt(s));
      const y = size * (FAN.dome * Math.sin(Math.PI * s ** 0.8) * (1 - 0.55 * t * t) + FAN.rib * wave * s * (1 - 0.4 * s));
      pos.push(Math.cos(a) * reach, y, Math.sin(a) * reach);
      uv.push(i / FAN.around, s);
    }
  }
  const row = FAN.around + 1;
  for (let j = 0; j < FAN.along; j++) {
    for (let i = 0; i < FAN.around; i++) {
      const [a, b, c, d] = [j * row + i, j * row + i + 1, (j + 1) * row + i, (j + 1) * row + i + 1];
      index.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Les stries de croissance, plus foncées vers la charnière, et l'ombre entre les côtes. */
function scallopTexture(tint) {
  return canvasTex(256, 128, (c, w, h) => {
    const r = rng(tint.charCodeAt(1));
    c.fillStyle = '#ecd9c4';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      c.globalAlpha = 0.12 + r() * 0.35;
      c.fillStyle = r() < 0.65 ? tint : '#fbf3e6';
      c.fillRect(0, r() * h, w, 1 + r() * 7);
    }
    c.globalAlpha = 0.24;
    c.fillStyle = '#6a3a28';
    for (let i = 0; i < FAN.ribs; i++) c.fillRect(((i + 0.5) / FAN.ribs) * w - 1.5, 0, 3, h);
    c.globalAlpha = 1;
  }, { key: `saint-jacques|${tint}`, repeat: false });
}

const whelkTexture = () => canvasTex(128, 64, (c, w, h) => {
  const r = rng(8);
  c.fillStyle = '#cdb795';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = r() < 0.6 ? `rgba(120,88,55,${r() * 0.4})` : `rgba(245,235,215,${r() * 0.5})`;
    c.fillRect(r() * w, 0, 0.6 + r() * 2, h);
  }
  c.fillStyle = 'rgba(110,78,48,0.35)';
  for (let y = 4; y < h; y += 7) c.fillRect(0, y, w, 1.6);
}, { key: 'bulot' });

export function seaShells(keep, seed = 1) {
  const r = rng(seed);
  const nacre = (tint) => keep(new THREE.MeshStandardMaterial({ map: keep(scallopTexture(tint)), roughness: 0.42, side: THREE.DoubleSide }));
  return assembled(keep, (b) => {
    b.add(scallop(0.052), nacre('#b5654a'), [-0.05, 0.004, -0.01], [0.06, r() * 6, -0.05]);
    b.add(scallop(0.036), nacre('#c98f6e'), [0.055, 0.004, 0.035], [-0.1, r() * 6, 0.08]);
    const whelk = keep(new THREE.MeshStandardMaterial({ map: keep(whelkTexture()), roughness: 0.55, side: THREE.DoubleSide }));
    b.add(spiralShell({ turns: 4.2, growth: 1.7, radius: 0.019, tube: 0.6, spire: 2.3, segs: 72 }), whelk, [0.035, 0.017, -0.05], [0.12, r() * 6, 0]);
  });
}
