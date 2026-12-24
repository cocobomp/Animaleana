// Le matériel posé au sol pour le travail à pied : barres en bois (nues, prêtées par la ferme, ou rayées de couleur),
// petit obstacle en croisillons, plots. Une barre est couchée le long de X, posée au sol (y = 0 dessous).
import * as THREE from 'three';

import { COLORS } from '../../sim/gear.js';
import { MeshBatch } from './shapes.js';

const WOOD = '#c39a68';
const WHITE = '#f1ede2';
const BANDS = 7;
const TEX = { w: 64, h: 512, cap: 0.94 }; // (le haut de la texture : le bout scié)
const css = (key) => `#${COLORS[key].toString(16).padStart(6, '0')}`;

/** Bois peint par bandes (ou nu) : le fil du bois, quelques éclats de peinture, et le bout scié en haut. */
function poleTexture(color) {
  const c = document.createElement('canvas');
  c.width = TEX.w;
  c.height = TEX.h;
  const ctx = c.getContext('2d');
  const side = TEX.h * TEX.cap;
  const top = TEX.h - side;
  for (let i = 0; i < BANDS; i++) {
    const paint = i % 2 ? WHITE : css(color ?? 'brown');
    ctx.fillStyle = color ? paint : WOOD;
    ctx.fillRect(0, top + (i * side) / BANDS, TEX.w, side / BANDS + 1);
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(${color ? '60,40,20' : '92,58,26'},${(0.05 + rnd() * (color ? 0.08 : 0.2)).toFixed(2)})`;
    ctx.fillRect(rnd() * TEX.w, top + rnd() * side, 1 + rnd() * 1.6, 30 + rnd() * 120);
  }
  if (color) {
    ctx.fillStyle = WOOD; // (la peinture s'écaille un peu)
    for (let i = 0; i < 26; i++) ctx.fillRect(rnd() * TEX.w, top + rnd() * side, 2 + rnd() * 4, 1 + rnd() * 5);
  }
  ctx.fillStyle = '#d9b98a';
  ctx.fillRect(0, 0, TEX.w, top);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** La matière d'une série de barres (à libérer avec disposeModel). */
export const poleMaterial = (color) => new THREE.MeshStandardMaterial({ map: poleTexture(color), roughness: 0.62 });

/** Un rondin le long de X, ses deux bouts sciés dans la même texture. */
function log(length, r) {
  const body = new THREE.CylinderGeometry(r, r, length, 14, 1, true);
  const uv = body.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * TEX.cap);
  const ends = [1, -1].map((s) => {
    const g = new THREE.CircleGeometry(r, 14).rotateX((-s * Math.PI) / 2).translate(0, (s * length) / 2, 0);
    for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setXY(i, 0.5, TEX.cap + 0.03);
    return g;
  });
  return [body, ...ends].map((g) => g.rotateZ(Math.PI / 2));
}

/** Une barre au sol, calée par deux petits coins de bois (elle ne roule pas). */
export function groundPole(material, wood, { length, r }) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  for (const part of log(length, r)) b.add(part, material, [0, r, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(new THREE.BoxGeometry(0.09, 0.045, 0.05), wood, [x * length * 0.36, 0.0225, z * (r + 0.012)]);
  b.build(g);
  return g;
}

/** Petit obstacle : une barre posée dans deux croisillons de bois, une autre au sol devant et derrière. */
export function smallJump(material, wood, { length, r, height }) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  const arm = height * 2.05;
  for (const part of log(length, r)) b.add(part, material, [0, height - r, 0]);
  for (const x of [-1, 1]) {
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.075, arm, 0.085), wood, [x * (length / 2 - 0.16), height * 0.68, 0], [s * 0.72, 0, 0]);
    b.add(new THREE.BoxGeometry(0.06, 0.06, height * 1.5), wood, [x * (length / 2 - 0.16), 0.03, 0]);
  }
  for (const z of [-1, 1]) for (const part of log(length * 0.86, r * 0.8)) b.add(part, material, [0, r * 0.8, z * height * 1.15]);
  b.build(g);
  return g;
}

// (les deux points de chaque bord de la bande blanche se touchent presque : un trait net, pas un dégradé)
const CONE = [
  [0, 0.002], [0.17, 0.002], [0.175, 0.018], [0.165, 0.03], [0.108, 0.034], [0.096, 0.06], [0.0745, 0.1495], [0.0742, 0.1505],
  [0.0517, 0.2395], [0.0514, 0.2405], [0.03, 0.325], [0.022, 0.338], [0.0, 0.342],
];
const CONE_BAND = [0.15, 0.24]; // (m) sa bande blanche

/** Un plot souple, sa bande blanche peinte sur les sommets. Renvoie { geometry, material } : à partager entre les plots. */
export function coneParts(color) {
  const geometry = new THREE.LatheGeometry(CONE.map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const p = geometry.attributes.position;
  const base = new THREE.Color(COLORS[color]);
  const white = new THREE.Color(WHITE);
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    (y > CONE_BAND[0] && y < CONE_BAND[1] ? white : base).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return { geometry, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }) };
}
