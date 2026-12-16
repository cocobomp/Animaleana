// Textures peintes du cabinet vétérinaire en 3D (src/game/care/clinic.js) : le carrelage blanc, le sol en vinyle
// clair, le tapis en caoutchouc, l'affiche « les gestes du véto », et l'écran de la balance (peint à la demande).

import * as THREE from 'three';
import { canvasTex, rng } from './textures.js';

const TILE_PX = 256;
const TILES_PER_SIDE = 4;

/** Carrelage blanc légèrement nacré, joints gris clair. */
export function tileTexture() {
  return canvasTex(TILE_PX, TILE_PX, (c) => {
    const r = rng(31);
    const step = TILE_PX / TILES_PER_SIDE;
    c.fillStyle = '#d9e1e4';
    c.fillRect(0, 0, TILE_PX, TILE_PX);
    for (let i = 0; i < TILES_PER_SIDE; i++) {
      for (let j = 0; j < TILES_PER_SIDE; j++) {
        const v = 246 + Math.floor(r() * 8);
        c.fillStyle = `rgb(${v},${v + 1 > 255 ? 255 : v + 1},${Math.min(255, v + 3)})`;
        c.fillRect(i * step + 2, j * step + 2, step - 4, step - 4);
      }
    }
  }, { key: 'clinic-tiles' });
}

/** Sol en vinyle gris-bleu très clair, moucheté. */
export function vinylTexture() {
  return canvasTex(256, 256, (c) => {
    const r = rng(37);
    c.fillStyle = '#dfe6ea';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = r();
      c.fillStyle = v < 0.5 ? `rgba(90,110,125,${0.08 + r() * 0.12})` : `rgba(255,255,255,${0.2 + r() * 0.3})`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
  }, { key: 'clinic-vinyl' });
}

/** Tapis antidérapant : petits plots sur un caoutchouc bleu-gris. */
export function rubberTexture() {
  return canvasTex(128, 128, (c) => {
    c.fillStyle = '#5d6f7d';
    c.fillRect(0, 0, 128, 128);
    for (let x = 4; x < 128; x += 8) {
      for (let y = 4; y < 128; y += 8) {
        c.fillStyle = 'rgba(255,255,255,0.12)';
        c.beginPath();
        c.arc(x + ((y / 8) % 2) * 4, y, 2.2, 0, Math.PI * 2);
        c.fill();
      }
    }
  }, { key: 'clinic-rubber' });
}

const POSTER_W = 256;
const POSTER_H = 340;

/** Affiche du cabinet : une patte, un cœur, un stéthoscope (aucun texte : lisible dans toutes les langues). */
export function posterTexture() {
  return canvasTex(POSTER_W, POSTER_H, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, POSTER_H);
    grad.addColorStop(0, '#7cc6b4');
    grad.addColorStop(1, '#3f8f9c');
    c.fillStyle = grad;
    c.fillRect(0, 0, POSTER_W, POSTER_H);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(128, 200, 58, 50, 0, 0, Math.PI * 2);
    c.fill();
    for (const [x, y] of [[66, 128], [104, 98], [152, 98], [190, 128]]) {
      c.beginPath();
      c.ellipse(x, y, 22, 28, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#e0574a';
    c.beginPath();
    c.moveTo(128, 236);
    c.bezierCurveTo(80, 200, 96, 160, 128, 182);
    c.bezierCurveTo(160, 160, 176, 200, 128, 236);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 6;
    c.strokeRect(10, 10, POSTER_W - 20, POSTER_H - 20);
  }, { repeat: false, key: 'clinic-poster' });
}

/** Une vitre qui donne sur le ciel : bleu clair en haut, un peu de verdure en bas. */
export function windowTexture() {
  return canvasTex(128, 128, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#cfe9fb');
    grad.addColorStop(0.7, '#eaf6ff');
    grad.addColorStop(0.72, '#a8d08a');
    grad.addColorStop(1, '#7fb067');
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
  }, { repeat: false, key: 'clinic-window' });
}

const SCREEN_W = 256;
const SCREEN_H = 112;

/**
 * L'écran de la balance : une toile qu'on repeint (setText) et sa texture. Renvoie { texture, setText(text, lit) }.
 * Sans navigateur (tests), la toile ne dessine rien.
 */
export function screenDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_W;
  canvas.height = SCREEN_H;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const setText = (text, lit = false) => {
    if (!g) return;
    g.fillStyle = lit ? '#123b2c' : '#1c2a30';
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    g.fillStyle = lit ? '#7dffa8' : '#5b7f8a';
    g.font = '900 58px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, SCREEN_W / 2, SCREEN_H / 2 + 3);
    texture.needsUpdate = true;
  };
  setText('⚖️');
  return { texture, setText };
}
