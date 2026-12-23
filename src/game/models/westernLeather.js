// Matières du western : cuir repoussé (un panneau de fleurs et de feuilles, ou un tressage tapé au maillet), argent
// gravé, feutre et mohair. Les deux motifs du cuir sont peints une fois par le code (256 et 128 pixels) : la même image
// sert de couleur (les creux plus foncés) et de relief. Les UV des plaques sont en mètres ÷ TILE (tileUv).

import * as THREE from 'three';

import { cachedMat, canvasTex, hexOf } from './tackModels.js';

/** Taille d'un carreau de motif sur le cuir (m). */
export const TILE = { flower: 0.17, basket: 0.055 };
/** Le cuir est éclairci d'autant que l'image du motif l'assombrit. */
const LIFT = { flower: 1.5, basket: 1.38 };
const TAU = Math.PI * 2;

/** Dessine fn(ctx) neuf fois, décalé d'un carreau : le motif se raccorde d'un bord à l'autre. */
function wrapped(ctx, n, x, y, fn) {
  for (const dx of [-n, 0, n]) {
    for (const dy of [-n, 0, n]) {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      fn(ctx);
      ctx.restore();
    }
  }
}

/** Une forme repoussée : le creux autour (foncé), puis le dessus (clair). */
function raised(ctx, path, light = '#c9c9c9') {
  ctx.lineJoin = 'round';
  ctx.beginPath();
  path(ctx);
  ctx.strokeStyle = '#3e3e3e';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = light;
  ctx.fill();
}

/** Fleur à cinq pétales : chaque pétale échancré, deux nervures, un cœur perlé. */
function flower(ctx, r) {
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 5);
    raised(ctx, (c) => {
      c.moveTo(0, -r * 0.16);
      c.bezierCurveTo(r * 0.62, -r * 0.3, r * 0.62, -r * 1.02, r * 0.16, -r * 0.98);
      c.quadraticCurveTo(0, -r * 0.84, -r * 0.16, -r * 0.98);
      c.bezierCurveTo(-r * 0.62, -r * 1.02, -r * 0.62, -r * 0.3, 0, -r * 0.16);
    }, i % 2 ? '#d2d2d2' : '#c4c4c4');
    ctx.strokeStyle = '#7c7c7c';
    ctx.lineWidth = 2;
    for (const s of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.06, -r * 0.34);
      ctx.quadraticCurveTo(s * r * 0.2, -r * 0.55, s * r * 0.22, -r * 0.74);
      ctx.stroke();
    }
    ctx.restore();
  }
  raised(ctx, (c) => c.arc(0, 0, r * 0.24, 0, TAU), '#dcdcdc');
  ctx.fillStyle = '#6a6a6a';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(Math.cos((i * TAU) / 7) * r * 0.13, Math.sin((i * TAU) / 7) * r * 0.13, r * 0.035, 0, TAU);
    ctx.fill();
  }
}

/** Feuille d'acanthe : une goutte dentelée et sa nervure. */
function leaf(ctx, len, turn) {
  ctx.rotate(turn);
  raised(ctx, (c) => {
    c.moveTo(0, 0);
    c.bezierCurveTo(len * 0.18, -len * 0.34, len * 0.5, -len * 0.36, len * 0.62, -len * 0.2);
    c.quadraticCurveTo(len * 0.86, -len * 0.18, len, 0);
    c.quadraticCurveTo(len * 0.8, len * 0.16, len * 0.6, len * 0.14);
    c.bezierCurveTo(len * 0.44, len * 0.32, len * 0.16, len * 0.24, 0, 0);
  }, '#bdbdbd');
  ctx.strokeStyle = '#6e6e6e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(len * 0.06, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.1, len * 0.9, 0);
  ctx.stroke();
}

/** Tige en volute : un ruban clair bordé de creux. */
function scroll(ctx, r, turn) {
  ctx.rotate(turn);
  const path = () => {
    ctx.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * TAU * 1.15;
      const d = r * (1 - (i / 26) * 0.72);
      const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
  };
  ctx.lineCap = 'round';
  for (const [color, w] of [['#3e3e3e', 13], ['#b4b4b4', 8], ['#d6d6d6', 3]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    path();
    ctx.stroke();
  }
}

/** Le panneau de fleurs : fond maté (pointillé), volutes, feuilles, puis les deux fleurs. */
function paintFlowers(ctx, n) {
  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, n, n);
  for (let y = 3; y < n; y += 6) {
    for (let x = 3 + (y % 12 ? 3 : 0); x < n; x += 6) {
      ctx.fillStyle = (x * 7 + y * 13) % 5 ? '#4f4f4f' : '#7d7d7d';
      ctx.fillRect(x, y, 3, 3);
    }
  }
  const put = (x, y, fn) => wrapped(ctx, n, x * n, y * n, fn);
  put(0.7, 0.2, (c) => scroll(c, 34, 0.4));
  put(0.22, 0.74, (c) => scroll(c, 36, 3.4));
  for (const [x, y, len, turn] of [[0.46, 0.34, 62, -0.5], [0.4, 0.12, 52, -2.7], [0.08, 0.44, 56, 2.2], [0.58, 0.72, 60, 2.7], [0.94, 0.62, 58, -1.2], [0.66, 0.94, 50, 0.7], [0.36, 0.54, 46, 1.2]]) {
    put(x, y, (c) => leaf(c, len, turn));
  }
  put(0.25, 0.27, (c) => flower(c, 44));
  put(0.77, 0.76, (c) => flower(c, 41));
}

/** Tressage de vannier : blocs de trois brins, tour à tour couchés et debout. */
function paintBasket(ctx, n) {
  const cell = n / 4;
  ctx.fillStyle = '#4a4a4a';
  ctx.fillRect(0, 0, n, n);
  const bar = cell / 3;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 3; k++) {
        const flat = (i + j) % 2 === 0;
        const [x, y, w, h] = flat ? [i * cell + 1, j * cell + k * bar + 1, cell - 2, bar - 2] : [i * cell + k * bar + 1, j * cell + 1, bar - 2, cell - 2];
        ctx.fillStyle = '#9c9c9c';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#cdcdcd';
        if (flat) ctx.fillRect(x + 2, y + h * 0.22, w - 4, h * 0.4);
        else ctx.fillRect(x + w * 0.22, y + 2, w * 0.4, h - 4);
      }
    }
  }
}

const PAINT = { flower: [256, paintFlowers], basket: [128, paintBasket] };

/** Cuir repoussé d'une couleur : kind 'flower' ou 'basket'. Visible des deux côtés (de fines plaques). */
export const carvedMat = (c, kind) => cachedMat(`carved:${kind}:${hexOf(c)}`, () => {
  const [size, paint] = PAINT[kind];
  const tex = canvasTex(`carved:${kind}`, size, paint);
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexOf(c)).multiplyScalar(LIFT[kind]), roughness: 0.5, map: tex, bumpMap: tex, bumpScale: 2.4, side: THREE.DoubleSide,
  });
});

/** UV d'une plaque (0 à 1) mises à l'échelle du motif : largeur et longueur de la plaque, en mètres. */
export function tileUv(geo, kind, w, len) {
  const uv = geo.attributes.uv;
  const k = TILE[kind];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / k, (uv.getY(i) * len) / k);
  return geo;
}

/** Argent gravé de rayons (rosaces, coins, dessus de corne). */
export const silverMat = () => cachedMat('westernSilver', () => {
  const tex = canvasTex('engraved', 64, (ctx, n) => {
    const g = ctx.createLinearGradient(0, 0, n, 0);
    for (const [at, v] of [[0, 120], [0.18, 255], [0.5, 225], [0.82, 255], [1, 120]]) g.addColorStop(at, `rgb(${v},${v},${v})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
  });
  return new THREE.MeshStandardMaterial({ color: 0xe3e6ea, roughness: 0.24, metalness: 0.82, map: tex, bumpMap: tex, bumpScale: 1.2, side: THREE.DoubleSide });
});

/** Mohair de la sangle : des cordons côte à côte. */
export const mohairMat = (c) => cachedMat(`mohair:${hexOf(c)}`, () => {
  const tex = canvasTex('mohair', 64, (ctx, n) => {
    for (let x = 0; x < n; x += 8) {
      const g = ctx.createLinearGradient(x, 0, x + 8, 0);
      g.addColorStop(0, '#8a8a8a');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, '#8a8a8a');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 8, n);
    }
  }).clone();
  tex.repeat.set(4, 1);
  tex.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ color: hexOf(c), roughness: 0.95, map: tex, bumpMap: tex, bumpScale: 1.6 });
});

/** Rosace argentée : un dôme bordé de festons, posé à plat (axe +Y). Rayon 1 : à mettre à l'échelle. */
export function conchoGeometry(lite = false) {
  const pts = [[0, 0.34], [0.2, 0.33], [0.5, 0.26], [0.62, 0.2], [0.7, 0.24], [0.88, 0.17], [1, 0.05], [1, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts.reverse(), lite ? 12 : 20);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (lite ? 6 : 10));
  return geo;
}
