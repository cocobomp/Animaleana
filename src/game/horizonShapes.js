// Les silhouettes du tour d'horizon des reflets (envHorizon.js) : collines, toits et arbres, vus à contre-jour. L'image
// fait le tour : ce qui dépasse d'un bord rentre par l'autre.

import * as THREE from 'three';

const TAU = Math.PI * 2;
const HILLS = { spring: '#66785f', summer: '#64745a', autumn: '#75694f', winter: '#6a6a60', white: '#a9b4c0' };
const RIDGE = { step: 4, base: 0.62, waves: [[2, 0.2], [5, 0.12], [11, 0.06]] }; // (px ; bosses par tour, hauteur)
const HOUSE = { wall: '#7d7365', roof: '#3c3835', whiteRoof: '#b9c2cc', width: 34, tall: 0.16, pitch: 0.12 };
const BACKLIT = 0.42; // (un arbre à contre-jour garde un peu de sa couleur)
const BARE = { color: 0x4d4238, haze: 0.5 }; // (l'hiver, le ciel passe entre les branches)
const PUFFS = 7;
const WIDTH = { round: 0.8, pine: 0.5 }; // (part de la hauteur)

const paint = new THREE.Color();
const shaded = (hex, k) => `#${paint.setHex(hex).convertLinearToSRGB().multiplyScalar(k).convertSRGBToLinear().getHexString()}`;

/** Dessine draw trois fois : à sa place, et de part et d'autre du tour. */
function around(ctx, paper, draw) {
  for (const turn of [-1, 0, 1]) {
    ctx.save();
    ctx.translate(turn * paper.w, 0);
    draw();
    ctx.restore();
  }
}

/** Une ligne de collines, tout autour. height : leur hauteur (part de l'image). */
export function drawHills(ctx, paper, { rng, height, season, isWhite }) {
  const waves = RIDGE.waves.map(([times, tall]) => ({ times, tall, phase: rng() * TAU }));
  const ridge = (x) => waves.reduce((sum, w) => sum + w.tall * Math.sin((x / paper.w) * TAU * w.times + w.phase), RIDGE.base);
  ctx.fillStyle = isWhite ? HILLS.white : HILLS[season];
  ctx.beginPath();
  ctx.moveTo(0, paper.h);
  for (let x = 0; x <= paper.w; x += RIDGE.step) ctx.lineTo(x, paper.h * (1 - height * ridge(x)));
  ctx.lineTo(paper.w, paper.h);
  ctx.fill();
}

/** Une maison : un mur, un toit. at : sa place (part du tour). */
export function drawRoof(ctx, paper, { rng, at, isWhite }) {
  const x = at * paper.w;
  const half = (HOUSE.width * (0.7 + 0.6 * rng())) / 2;
  const eaves = paper.h * (1 - HOUSE.tall * (0.8 + 0.5 * rng()));
  const top = eaves - paper.h * HOUSE.pitch;
  around(ctx, paper, () => {
    ctx.fillStyle = HOUSE.wall;
    ctx.fillRect(x - half, eaves, half * 2, paper.h - eaves);
    ctx.fillStyle = isWhite ? HOUSE.whiteRoof : HOUSE.roof;
    ctx.beginPath();
    ctx.moveTo(x - half * 1.12, eaves);
    ctx.lineTo(x - half * 0.8, top);
    ctx.lineTo(x + half * 0.8, top);
    ctx.lineTo(x + half * 1.12, eaves);
    ctx.fill();
  });
}

function drawPine(ctx, { x, foot, tall, wide }) {
  ctx.beginPath();
  ctx.moveTo(x, foot - tall);
  ctx.lineTo(x + wide / 2, foot - tall * 0.12);
  ctx.lineTo(x - wide / 2, foot - tall * 0.12);
  ctx.fill();
}

/** Un arbre. at : sa place (part du tour) ; height : part de l'image ; color : son feuillage (null : sans feuilles). */
export function drawTree(ctx, paper, { rng, at, height, kind, color }) {
  const isPine = kind === 'pine';
  const tall = height * paper.h;
  const tree = { x: at * paper.w, foot: paper.h, tall, wide: tall * (isPine ? WIDTH.pine : WIDTH.round) };
  const puffs = Array.from({ length: PUFFS }, () => {
    const up = 0.42 + 0.46 * rng();
    return { x: tree.x + (rng() - 0.5) * tree.wide * (1.35 - up), y: tree.foot - tall * up, r: tree.wide * (0.2 + 0.12 * rng()) };
  });
  const trunk = Math.max(1, tall * 0.035);
  around(ctx, paper, () => {
    ctx.fillStyle = shaded(BARE.color, 1);
    ctx.fillRect(tree.x - trunk / 2, tree.foot - tall * 0.6, trunk, tall * 0.6);
    ctx.globalAlpha = color === null ? BARE.haze : 1;
    ctx.fillStyle = color === null ? shaded(BARE.color, 1) : shaded(color, BACKLIT);
    if (isPine) drawPine(ctx, tree);
    else for (const p of puffs) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
  });
}
