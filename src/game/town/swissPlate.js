// 🇨🇭 La plaque de sa voiture : suisse, du petit canton de Madichelle (la croix, « MA·2412 », une patte). Dessinée une
// fois, la même pour la voiture garée (bakedCar.js) et pour celle qui roule (TownCar.js).

import * as THREE from 'three';

const SIZE = { w: 280, h: 62 };
const TEXT = 'MA·2412';
const SHIELD = { x: 30, y: 29 }; // (son milieu, depuis chaque bout de la plaque)
const COLORS = { plate: '#fbfbf6', ink: '#18181a', swiss: '#d52b1e', canton: '#2f7d4f', sign: '#ffffff' };
// Une empreinte : le coussin, puis les quatre doigts ([x, y, rayon]).
const PAW = [[0, 4, 6], [-8, -3, 2.8], [-3, -8, 2.8], [3, -8, 2.8], [8, -3, 2.8]];

function shield(ctx, x, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 15, 12);
  ctx.lineTo(x + 15, 12);
  ctx.lineTo(x + 15, 32);
  ctx.quadraticCurveTo(x + 14, 46, x, 52);
  ctx.quadraticCurveTo(x - 14, 46, x - 15, 32);
  ctx.fill();
  ctx.fillStyle = COLORS.sign;
}

function drawShields(ctx) {
  const { x, y } = SHIELD;
  shield(ctx, x, COLORS.swiss);
  ctx.fillRect(x - 10, y - 3.5, 20, 7);
  ctx.fillRect(x - 3.5, y - 10, 7, 20);
  const right = SIZE.w - x;
  shield(ctx, right, COLORS.canton);
  for (const [dx, dy, r] of PAW) {
    ctx.beginPath();
    ctx.arc(right + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

let texture = null;

export function swissPlate() {
  if (texture) return texture;
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE.w, height: SIZE.h });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = COLORS.plate;
  ctx.fillRect(0, 0, SIZE.w, SIZE.h);
  drawShields(ctx);
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(TEXT, SIZE.w / 2, SIZE.h / 2 + 2);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, SIZE.w - 3, SIZE.h - 3);
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
