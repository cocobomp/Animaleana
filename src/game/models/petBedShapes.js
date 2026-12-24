// Formes souples des paniers (petBedModels.js) : un bord qui suit un ovale ou un rectangle arrondi, un coussin bombé, un
// drap tendu ; et les deux petites images que l'osier et le tissu n'avaient pas (peluche, bois clair).

import * as THREE from 'three';

import { painted } from './insideTextures.js';

const TAU = Math.PI * 2;

/** Poils longs et doux d'un panier en peluche (clair : la matière donne la teinte). */
export const plushTexture = () => painted('plush', 128, 128, (ctx, w, h, rnd) => {
  ctx.fillStyle = '#cfcac2';
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const a = -Math.PI / 2 + (rnd() - 0.5) * 1.7;
    const l = 5 + rnd() * 9;
    const light = rnd();
    ctx.strokeStyle = light > 0.42 ? `rgba(255,255,255,${0.2 + light * 0.45})` : `rgba(84,72,62,${0.12 + light * 0.4})`;
    ctx.lineWidth = 0.7 + rnd() * 1.1;
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { // (les bords se raccordent)
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5, y + oy + Math.sin(a) * l * 0.7, x + ox + Math.cos(a + 0.5) * l, y + oy + Math.sin(a + 0.5) * l);
      ctx.stroke();
    }
  }
}, { repeat: true });

/** Veines d'une planche de bois clair, dans la longueur (u). */
export const timberTexture = () => painted('timber', 128, 64, (ctx, w, h, rnd) => {
  ctx.fillStyle = '#e9e2d8';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const y = rnd() * h;
    const wave = 1 + rnd() * 2.4;
    ctx.strokeStyle = `rgba(96,62,34,${0.06 + rnd() * 0.2})`;
    ctx.lineWidth = 0.5 + rnd() * 1.3;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y + Math.sin((x / w) * TAU + i) * wave);
    ctx.stroke();
  }
}, { repeat: true });

/** Un point de l'ovale (n = 2) ou du rectangle arrondi (n grand) de demi-axes 1 et 1, à l'angle a (0 : devant). */
export function onLoop(a, n) {
  const pow = (v) => Math.sign(v) * Math.abs(v) ** (2 / n);
  return [pow(Math.sin(a)), pow(Math.cos(a))];
}

/**
 * Une surface qui tourne autour du panier. profile : [[bord, hauteur, part]] — part : 1 sur le bord de la place où l'on
 * dort, 0 au centre ; bord : de combien on s'en écarte (m). lump(angle, i) : [écart, hauteur] en plus (plis, creux).
 */
export function loop(profile, { w, d, n = 2.2, seg = 36, lump = null, tile = 0.22 }) {
  const row = profile.length;
  const pos = new Float32Array((seg + 1) * row * 3);
  const uv = new Float32Array((seg + 1) * row * 2);
  const index = [];
  const round = Math.round(((w + d) * Math.PI) / 2 / tile);
  let run = 0;
  for (let i = 0; i < row; i++) {
    const [off, y, part = 1] = profile[i];
    if (i) run += Math.hypot(off - profile[i - 1][0] + ((part - (profile[i - 1][2] ?? 1)) * w) / 2, y - profile[i - 1][1]);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU;
      const [cx, cz] = onLoop(a, n);
      const [dOff, dY] = lump ? lump(a, i) : [0, 0];
      const at = (i * (seg + 1) + s) * 3;
      const len = Math.hypot(cx, cz) || 1;
      pos.set([cx * part * (w / 2) + (cx / len) * (off + dOff), y + dY, cz * part * (d / 2) + (cz / len) * (off + dOff)], at);
      uv.set([(s / seg) * round, run / tile], (i * (seg + 1) + s) * 2);
      if (i && s) {
        const b = i * (seg + 1) + s;
        const c = b - seg - 1;
        index.push(c - 1, b - 1, c, c, b - 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return weldSeam(geo, seg, row);
}

/** La couture (premier et dernier rayon) : la même normale des deux côtés, sinon elle se voit. */
function weldSeam(geo, seg, row) {
  const { normal } = geo.attributes;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let i = 0; i < row; i++) {
    const [p, q] = [i * (seg + 1), i * (seg + 1) + seg];
    a.fromBufferAttribute(normal, p).add(b.fromBufferAttribute(normal, q)).normalize();
    normal.setXYZ(p, a.x, a.y, a.z);
    normal.setXYZ(q, a.x, a.y, a.z);
  }
  return geo;
}

/** Un coussin bombé, creusé au milieu là où l'on dort : base, hauteur au milieu. */
export const padShape = (size, base, top, n = 2.2, tile = 0.12) => {
  const h = top - base;
  return loop([
    [-0.012, base, 1], [0, base + h * 0.35, 1], [0, base + h * 0.75, 0.99], [0, base + h * 1.12, 0.92],
    [0, base + h * 1.2, 0.8], [0, base + h * 1.08, 0.5], [0, top, 0.24], [0, top, 0],
  ], { ...size, n, tile });
};

/** Un drap : at(u, v) → [x, y, z], u et v de 0 à 1. */
export function sheet(at, nu, nv, tile = 0.12) {
  const geo = new THREE.PlaneGeometry(1, 1, nu, nv);
  const { position, uv } = geo.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const [u, v] = [uv.getX(i), uv.getY(i)];
    p.set(...at(u, v));
    position.setXYZ(i, p.x, p.y, p.z);
    uv.setXY(i, (Math.abs(p.x) + Math.abs(p.z)) / tile, p.y / tile);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Le tissu à la même finesse partout : l'image se pose d'après la place de chaque point, sur la face qu'il regarde. */
export function clothUv(geo, tile = 0.12) {
  const { position, normal, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const [nx, ny, nz] = [0, 1, 2].map((axis) => Math.abs(normal.getComponent(i, axis)));
    const [x, y, z] = [0, 1, 2].map((axis) => position.getComponent(i, axis) / tile);
    if (ny >= nx && ny >= nz) uv.setXY(i, x, z);
    else if (nx >= nz) uv.setXY(i, z, y);
    else uv.setXY(i, x, y);
  }
  return geo;
}

/** Une planche : le bois est veiné dans sa longueur. */
export function plank(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const { position, normal, uv } = geo.attributes;
  const size = [w, h, d];
  const long = size.indexOf(Math.max(...size));
  const get = (i, axis) => position.getComponent(i, axis);
  for (let i = 0; i < position.count; i++) {
    const face = [0, 1, 2].find((axis) => Math.abs(normal.getComponent(i, axis)) > 0.5);
    const other = [0, 1, 2].find((axis) => axis !== long && axis !== face);
    uv.setXY(i, face === long ? get(i, (long + 1) % 3) * 3 : get(i, long) * 2, get(i, other) * 4 + w * 7 + h * 3);
  }
  return geo;
}
