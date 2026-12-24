// La terre tassée sous un pied (hoof.js) : des mottes plates au bord déchiré, avec des brins de paille et des miettes
// autour, et le caillou coincé.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { canvasTex, rng } from './textures.js';

const SOIL = { size: 256, grains: 5200, straws: 34 };
const GRAINS = ['#2c2017', '#36281b', '#413122', '#4c3a28', '#5c4831'];
const CRUMBS = 9;
const CLOD_DETAIL = 4;

/** La terre : des grains de toutes les tailles, quelques brins de paille. isRelief : en gris, pour le relief. */
function soil(x, isRelief) {
  const { size, grains, straws } = SOIL;
  const r = rng(17);
  x.fillStyle = isRelief ? '#777777' : '#3d2d1e';
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < grains; i++) {
    const tone = Math.floor(r() * GRAINS.length);
    const [u, w, rad] = [r() * size, r() * size, 0.5 + r() ** 5 * 4];
    const gray = 60 + tone * 40;
    x.fillStyle = isRelief ? `rgb(${gray},${gray},${gray})` : GRAINS[tone];
    x.beginPath();
    x.arc(u, w, rad, 0, Math.PI * 2);
    x.fill();
  }
  x.lineWidth = 1.3;
  for (let i = 0; i < straws; i++) {
    const [u, w, a, long] = [r() * size, r() * size, r() * Math.PI, 5 + r() * 12];
    x.strokeStyle = isRelief ? '#f2f2f2' : `rgba(188,160,102,${0.4 + r() * 0.4})`;
    x.beginPath();
    x.moveTo(u, w);
    x.lineTo(u + Math.cos(a) * long, w + Math.sin(a) * long);
    x.stroke();
  }
}

/** keep : ce qu'on crée, à libérer. */
export function soilMaterial(keep) {
  const { size } = SOIL;
  return keep(new THREE.MeshStandardMaterial({
    map: keep(canvasTex(size, size, (x) => soil(x, false), { key: 'hoofSoil' })),
    bumpMap: keep(canvasTex(size, size, (x) => soil(x, true), { key: 'hoofSoilRelief', srgb: false })),
    bumpScale: 4, roughness: 0.96,
  }));
}

/** Une boule soudée (sinon, déplacés un à un, ses sommets s'écartent et elle se fend). */
function ball(detail) {
  const raw = new THREE.IcosahedronGeometry(1, detail);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geo = mergeVertices(raw);
  raw.dispose();
  return geo;
}

/** Déplace chaque sommet le long de son rayon : swell(x, y, z, r) = la nouvelle longueur. */
function shaped(geo, swell, r) {
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = swell(x, y, z, r);
    p.setXYZ(i, x * k, y * k, z * k);
    uv.set([x * k * 0.55, z * k * 0.55 + y * 0.3], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Une motte (rayon 1 environ) : le dessus plat et bosselé, le bord déchiré, des miettes tombées autour. */
export function clodGeometry(seed) {
  const r = rng(seed);
  const [a, b, c] = [r() * 6, r() * 6, r() * 6];
  const clod = shaped(ball(CLOD_DETAIL), (x, y, z) => {
    const turn = Math.atan2(z, x);
    const edge = 0.07 * Math.sin(turn * 2 + a) + 0.045 * Math.sin(turn * 5 + b) + 0.03 * Math.sin(turn * 9 + c);
    const lumps = 0.09 * Math.sin(x * 4.3 + a) * Math.cos(z * 3.9 + b) + 0.035 * Math.sin(x * 9 + z * 8 + c);
    return (1 + edge * (1 - y * y) + lumps) * (1 - 0.2 * y * y) + (r() - 0.5) * 0.02;
  }, r);
  const crumbs = Array.from({ length: CRUMBS }, () => {
    const [turn, far, size] = [r() * Math.PI * 2, 1.02 + r() * 0.3, 0.05 + 0.09 * r() ** 2];
    const crumb = shaped(ball(1), () => 1 + (r() - 0.5) * 0.4, r);
    return crumb.scale(size, size * 2, size).translate(Math.cos(turn) * far, -0.25, Math.sin(turn) * far);
  });
  const geo = mergeGeometries([clod, ...crumbs]);
  for (const part of [clod, ...crumbs]) part.dispose();
  return geo;
}

/** Le caillou coincé dans le pied (rayon 1). */
export function pebbleGeometry(seed) {
  const r = rng(seed);
  const [a, b] = [r() * 6, r() * 6];
  return shaped(ball(3), (x, y, z) => 1 + 0.16 * Math.sin(x * 2.3 + a) + 0.1 * Math.cos(z * 3.1 + b) - 0.12 * y * y, r);
}
