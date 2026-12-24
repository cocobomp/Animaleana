// Un rocher et sa pierre : des faces usées taillées par des plans, un grain de granit, du lichen.

import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { noise3 } from '../../models/shapes.js';
import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';

const CUTS = 13;
const TILE = 0.34; // (m) : une répétition du grain

/** Une pierre de rayon 1 environ, taillée au hasard de seed, posée sur un dessous plat. */
function stone(detail, seed) {
  const r = rng(seed + 2);
  const planes = Array.from({ length: CUTS }, () => {
    const a = r() * Math.PI * 2;
    const y = r() * 1.7 - 0.7;
    const flat = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new THREE.Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat).normalize(), d: 0.7 + r() * 0.3 };
  });
  const raw = new THREE.IcosahedronGeometry(1, detail);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const geo = mergeVertices(raw, 1e-4);
  raw.dispose();
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let reach = 1;
    for (const { n, d } of planes) {
      const facing = v.dot(n);
      if (facing > 0.05) reach = Math.min(reach, d / facing);
    }
    // (les arêtes usées, puis le grain)
    reach = reach * 0.86 + 0.12 + (noise3(v.x * 2.4 + seed, v.y * 2.4, v.z * 2.4) - 0.5) * 0.14 + (noise3(v.x * 8, v.y * 8 + seed, v.z * 8) - 0.5) * 0.045;
    v.multiplyScalar(reach);
    p.setXYZ(i, v.x, Math.max(-0.42, v.y), v.z);
  }
  geo.computeVertexNormals();
  return patches(geo.toNonIndexed(), seed);
}

/** De grandes taches plus claires et plus sombres, plus terreuses en bas : en couleurs de sommet, elles n'ont pas de couture. */
function patches(geo, seed) {
  const p = geo.attributes.position;
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const tone = 0.62 + 0.62 * noise3(x * 1.7 + seed, y * 2.1, z * 1.7);
    const soil = Math.min(1, Math.max(0, (y + 0.42) / 0.3));
    color.set([tone * (0.72 + 0.28 * soil), tone * (0.64 + 0.36 * soil), tone * (0.54 + 0.46 * soil)], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geo;
}

/** Pose les UV en mètres, selon la face la plus proche. */
function mapFaces(geo, [sx, sy, sz]) {
  const { position: p, normal: n } = geo.attributes;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const face = [0, 1, 2].map((k) => Math.abs(n.getComponent(i, k) + n.getComponent(i + 1, k) + n.getComponent(i + 2, k)));
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [p.getX(k) * sx, p.getY(k) * sy, p.getZ(k) * sz];
      let at = [x, y];
      if (face[1] > face[0] && face[1] > face[2]) at = [x, z];
      else if (face[0] > face[2]) at = [z, y];
      uv.set([at[0] / TILE, at[1] / TILE], k * 2);
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

const GRANITE = { base: '#8b8880', dark: '40,38,34', light: '225,222,212', lichen: ['#a9a878', '#c2b46a', '#7f8a6c'] };
const RED = { base: '#a5603c', dark: '70,30,16', light: '235,180,140', lichen: ['#8a4a2e', '#c08058'] };

export function rockTexture({ base, dark, light, lichen }) {
  return canvasTex(256, 256, (c, w, h) => {
    const r = rng(33);
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${r() < 0.55 ? dark : light},${r() * 0.34})`;
      const s = 0.8 + r() * 1.8;
      c.fillRect(r() * w, r() * h, s, s);
    }
    for (let i = 0; i < 9; i++) {
      // (une fissure)
      c.strokeStyle = `rgba(${dark},0.4)`;
      c.lineWidth = 0.7 + r();
      let [x, y] = [r() * w, r() * h];
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 7; k++) {
        x += (r() - 0.4) * 22;
        y += (r() - 0.5) * 20;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const [x, y, s] = [r() * w, r() * h, 3 + r() * 11];
      c.fillStyle = lichen[Math.floor(r() * lichen.length)];
      for (let k = 0; k < 22; k++) {
        c.globalAlpha = 0.16 + r() * 0.3;
        c.beginPath();
        c.arc(x + (r() - 0.5) * s * 2, y + (r() - 0.5) * s * 2, 0.8 + r() * 2.2, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }, { key: `roche|${base}` });
}

/** Un rocher d'environ 0,6 m et sa petite pierre. isRed : la terre rouge du bush. */
export function boulder(keep, seed = 1, { isRed = false } = {}) {
  const rock = keep(new THREE.MeshStandardMaterial({ map: keep(rockTexture(isRed ? RED : GRANITE)), roughness: 0.96, vertexColors: true }));
  return assembled(keep, (b) => {
    const big = [0.25, 0.17, 0.2];
    b.add(mapFaces(stone(6, seed % 17), big), rock, [-0.03, 0.068, 0], [0, seed, 0], big);
    const small = [0.09, 0.075, 0.08];
    b.add(mapFaces(stone(4, (seed % 11) + 5), small), rock, [0.22, 0.03, 0.09], [0, seed * 2, 0], small);
  });
}
