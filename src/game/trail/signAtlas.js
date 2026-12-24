// Les dessins des panneaux d'une balade, sur une seule image : un losange jaune par croisement (la flèche du prochain
// tronçon et son numéro), la planche fléchée au fer à cheval, le dos en métal. Sans aucun nom de lieu.

import * as THREE from 'three';

import { gfx } from '../gfx.js';

const CELL = { high: 256, low: 160 }; // (pixels de chaque dessin)
const YELLOW = '#f4c20d';
const INK = '#1d1b18';
const METAL = '#8f9496';
const STRAIGHT = 0.44; // (rad : en deçà, la flèche va tout droit)
/** Les cases communes, après celles des losanges : la planche, son dos, la tranche des plaques. */
const EXTRAS = ['board', 'back', 'edge'];
export const BOARD_BAND = 0.28; // (part de la hauteur de sa case que prend la planche)

function background(ctx, size, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
}

/** La flèche du croisement : la tige monte, puis tourne de turn (rad, positif à droite). */
function arrow(ctx, size, turn) {
  const [cx, cy, reach] = [size / 2, size * 0.44, size * 0.2];
  const bend = Math.abs(turn) < STRAIGHT ? 0 : THREE.MathUtils.clamp(turn, -2.3, 2.3);
  const tip = [cx + Math.sin(bend) * reach, cy - Math.cos(bend) * reach];
  Object.assign(ctx, { strokeStyle: INK, fillStyle: INK, lineWidth: size * 0.068, lineJoin: 'round', lineCap: 'butt' });
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.17);
  ctx.lineTo(cx, cy);
  ctx.lineTo(...tip);
  ctx.stroke();
  const head = size * 0.115;
  ctx.save();
  ctx.translate(...tip);
  ctx.rotate(bend);
  ctx.beginPath();
  ctx.moveTo(0, -head);
  ctx.lineTo(head * 0.85, head * 0.35);
  ctx.lineTo(-head * 0.85, head * 0.35);
  ctx.fill();
  ctx.restore();
}

const PICTURES = {
  /** Une maison : on rentre. */
  home(ctx, size) {
    const [cx, cy, w] = [size / 2, size * 0.5, size * 0.17];
    ctx.fillStyle = INK;
    ctx.beginPath();
    [[-1.35, 0], [0, -1.25], [1.35, 0], [0.95, 0], [0.95, 1.05], [-0.95, 1.05], [-0.95, 0]].forEach(([x, y]) => ctx.lineTo(cx + x * w, cy + y * w));
    ctx.fill();
    ctx.fillStyle = YELLOW;
    ctx.fillRect(cx - w * 0.3, cy + w * 0.3, w * 0.6, w * 0.75);
  },
  /** Un lit : le gîte. */
  bed(ctx, size) {
    const [x, y, w] = [size * 0.3, size * 0.42, size * 0.4];
    ctx.fillStyle = INK;
    ctx.fillRect(x, y, w * 0.09, w * 0.6);
    ctx.fillRect(x, y + w * 0.3, w, w * 0.16);
    ctx.fillRect(x + w * 0.91, y + w * 0.3, w * 0.09, w * 0.3);
    ctx.fillRect(x + w * 0.14, y + w * 0.12, w * 0.26, w * 0.15);
  },
};

/** Le losange d'une étape : { turn, label } ou { picture : home ou bed }. Son bord est noir, juste avant la tranche. */
function diamond(ctx, size, { turn = 0, label = '', picture = null }) {
  background(ctx, size, YELLOW);
  const [half, inset] = [size / 2, size * 0.075];
  Object.assign(ctx, { strokeStyle: INK, lineWidth: size * 0.026, lineJoin: 'miter' });
  ctx.beginPath();
  [[half, inset], [size - inset, half], [half, size - inset], [inset, half]].forEach((p) => ctx.lineTo(...p));
  ctx.closePath();
  ctx.stroke();
  if (picture) {
    PICTURES[picture](ctx, size);
    return;
  }
  arrow(ctx, size, turn);
  Object.assign(ctx, { fillStyle: INK, font: `800 ${size * 0.17}px system-ui, sans-serif`, textAlign: 'center', textBaseline: 'middle' });
  ctx.fillText(label, half, size * 0.755);
}

/** Un fer à cheval, ouvert vers le bas, avec ses trous de clous. */
function horseshoe(ctx, x, y, r) {
  Object.assign(ctx, { strokeStyle: INK, lineWidth: r * 0.42, lineCap: 'butt' });
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.78, r * 0.9, 0, Math.PI * 0.68, Math.PI * 2.32);
  ctx.stroke();
  ctx.fillStyle = YELLOW;
  for (const a of [-2.6, -1.95, -1.2, -0.55]) {
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.9, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
}

const EXTRA_ART = {
  /** La planche fléchée tient dans le haut de sa case (BOARD_BAND). */
  board(ctx, size) {
    background(ctx, size, YELLOW);
    const [middle, half] = [(size * BOARD_BAND) / 2, size * 0.07];
    horseshoe(ctx, size * 0.24, middle, half * 1.05);
    Object.assign(ctx, { strokeStyle: INK, lineWidth: size * 0.028, lineCap: 'butt', lineJoin: 'miter' });
    for (const x of [0.5, 0.6, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(size * x, middle - half);
      ctx.lineTo(size * x + half * 0.85, middle);
      ctx.lineTo(size * x, middle + half);
      ctx.stroke();
    }
  },
  back: (ctx, size) => background(ctx, size, METAL),
  edge: (ctx, size) => background(ctx, size, '#b8900c'),
};

/**
 * L'image des panneaux : { texture, cellOf(i ou 'board', 'back', 'edge') → (u, v) dans la case (0 à 1, v vers le haut)
 * rend [u, v] dans l'image }. signs : les losanges (diamond).
 */
export function signAtlas(signs) {
  const size = CELL[gfx.quality === 'high' ? 'high' : 'low'];
  const columns = Math.ceil(Math.sqrt(signs.length + EXTRAS.length));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = columns * size;
  const ctx = canvas.getContext('2d');
  const draw = (index, art) => {
    ctx.save();
    ctx.translate((index % columns) * size, Math.floor(index / columns) * size);
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();
    art();
    ctx.restore();
  };
  signs.forEach((sign, i) => draw(i, () => diamond(ctx, size, sign)));
  EXTRAS.forEach((name, i) => draw(signs.length + i, () => EXTRA_ART[name](ctx, size)));
  const texture = new THREE.CanvasTexture(canvas);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, anisotropy: gfx.quality === 'high' ? 8 : 2 });
  const cellOf = (key) => {
    const index = typeof key === 'number' ? key : signs.length + EXTRAS.indexOf(key);
    const [column, row] = [index % columns, Math.floor(index / columns)];
    return (u, v) => [(column + u) / columns, 1 - (row + 1 - v) / columns];
  };
  return { texture, cellOf };
}
