// Le bout scié d'un tronc : cernes, cœur plus brun, fentes de séchage, traits de scie et le tour d'écorce. Une image
// peinte une fois (uv : le disque inscrit dans l'image), partagée par tous les bouts.
import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

const SIZE = 256;
const HALF = SIZE / 2;
const TURN = Math.PI * 2;
const RINGS = 24;
const CRACKS = 5;
const SAW_LINES = 46;
const INNER = 0.93; // (part du rayon : au-delà, l'écorce)

/** Un tour un peu irrégulier, de rayon r (points de l'image). */
function wobblyRing(ctx, r, phase) {
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * TURN;
    const out = r * (1 + 0.022 * Math.sin(a * 2 + phase) + 0.013 * Math.sin(a * 5 - phase * 2));
    ctx.lineTo(HALF + Math.cos(a) * out, HALF + Math.sin(a) * out);
  }
}

function paintWood(ctx) {
  const wood = ctx.createRadialGradient(HALF, HALF, 0, HALF, HALF, HALF);
  wood.addColorStop(0, '#8d6440');
  wood.addColorStop(0.4, '#a57b50');
  wood.addColorStop(0.62, '#c39c6c');
  wood.addColorStop(0.9, '#bd9767');
  wood.addColorStop(INNER, '#7b5a3b');
  wood.addColorStop(0.955, '#3d2d20');
  wood.addColorStop(1, '#33261b');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function paintRings(ctx, r) {
  for (let i = 1; i <= RINGS; i++) {
    const part = (i / RINGS) ** 0.86; // (plus serrés vers l'écorce)
    ctx.strokeStyle = `rgba(74,45,22,${(0.2 + r() * 0.3).toFixed(2)})`;
    ctx.lineWidth = 0.8 + r() * 1.5;
    wobblyRing(ctx, part * INNER * HALF, 0.6 + i * 0.05);
    ctx.stroke();
  }
}

function paintSawLines(ctx, r) {
  ctx.save();
  ctx.translate(HALF, HALF);
  ctx.rotate(0.5);
  for (let i = 0; i < SAW_LINES; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(60,40,24,0.09)' : 'rgba(240,222,190,0.09)';
    ctx.fillRect(-HALF, (r() * 2 - 1) * HALF, SIZE, 1 + r() * 2);
  }
  ctx.restore();
}

/** Les fentes de séchage : du cœur vers l'écorce, de plus en plus fines. */
function paintCracks(ctx, r) {
  ctx.fillStyle = 'rgba(38,24,14,0.85)';
  for (let i = 0; i < CRACKS; i++) {
    const a = ((i + r() * 0.7) / CRACKS) * TURN;
    const far = HALF * (0.45 + r() * 0.42);
    const wide = 1.2 + r() * 1.9;
    const side = { x: -Math.sin(a) * wide, y: Math.cos(a) * wide };
    const mid = { x: HALF + Math.cos(a + 0.06) * far * 0.55, y: HALF + Math.sin(a + 0.06) * far * 0.55 };
    ctx.beginPath();
    ctx.moveTo(HALF + side.x, HALF + side.y);
    ctx.lineTo(mid.x + side.x * 0.6, mid.y + side.y * 0.6);
    ctx.lineTo(HALF + Math.cos(a) * far, HALF + Math.sin(a) * far);
    ctx.lineTo(mid.x - side.x * 0.6, mid.y - side.y * 0.6);
    ctx.lineTo(HALF - side.x, HALF - side.y);
    ctx.fill();
  }
}

let texture = null;
function sawnTexture() {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const r = mulberry32(31);
  paintWood(ctx);
  paintRings(ctx, r);
  paintSawLines(ctx, r);
  paintCracks(ctx, r);
  ctx.fillStyle = 'rgba(120,118,108,0.2)'; // (grisé par la pluie et le soleil)
  ctx.fillRect(0, 0, SIZE, SIZE);
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.shared = true;
  return texture;
}

/** La matière d'un bout scié. */
export const sawnMaterial = () => new THREE.MeshStandardMaterial({ map: sawnTexture(), roughness: 0.88 });
