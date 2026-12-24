// Textures peintes du cabinet vétérinaire en 3D (src/game/care/clinic.js) : les carreaux émaillés, le granito du sol,
// le tapis en caoutchouc, et les petits écrans (peints à la demande).

import * as THREE from 'three';
import { canvasTex, rng } from './textures.js';

const TILE_PX = 512;
const TILES = { cols: 4, rows: 8 }; // (des carreaux « métro », deux fois plus larges que hauts, en quinconce)

/** Un carreau émaillé : sa nuance, son bord biseauté clair en haut et sombre en bas. */
function glazedTile(c, { x, y, w, h, tone }) {
  const face = c.createLinearGradient(0, y, 0, y + h);
  const rgb = (k) => `rgb(${Math.round(214 * k)},${Math.round(218 * k)},${Math.round(206 * k)})`;
  face.addColorStop(0, rgb(tone * 1.02));
  face.addColorStop(1, rgb(tone * 0.965));
  c.fillStyle = face;
  c.fillRect(x + 2, y + 2, w - 4, h - 4);
  c.fillStyle = 'rgba(255,255,255,0.45)';
  c.fillRect(x + 4, y + 3, w - 8, 3);
  c.fillStyle = 'rgba(70,80,72,0.22)';
  c.fillRect(x + 4, y + h - 6, w - 8, 3);
}

/** Le carrelage du bas des murs : des carreaux crème, chacun sa nuance, aux joints gris. */
export function tileTexture() {
  return canvasTex(TILE_PX, TILE_PX, (c) => {
    const r = rng(31);
    const [w, h] = [TILE_PX / TILES.cols, TILE_PX / TILES.rows];
    c.fillStyle = '#9fa49a';
    c.fillRect(0, 0, TILE_PX, TILE_PX);
    for (let j = 0; j < TILES.rows; j++) {
      const tones = Array.from({ length: TILES.cols }, () => 0.93 + r() * 0.09);
      // (une rangée sur deux, décalée : le carreau coupé au bord se retrouve de l'autre côté)
      const shift = j % 2 ? -0.5 : 0;
      for (let i = 0; i <= TILES.cols; i++) glazedTile(c, { x: (i + shift) * w, y: j * h, w, h, tone: tones[i % TILES.cols] });
    }
  }, { key: 'clinic-metro' });
}

/** Le sol : un granito clair, semé d'éclats de pierre. */
export function terrazzoTexture() {
  return canvasTex(512, 512, (c) => {
    const r = rng(37);
    c.fillStyle = '#b9b4a7';
    c.fillRect(0, 0, 512, 512);
    const chips = ['#8f8a7e', '#d8d2c4', '#a77f63', '#7d8f86', '#c9b998', '#6f6c66'];
    for (let i = 0; i < 1500; i++) {
      const [x, y, size, turn] = [r() * 512, r() * 512, 1.5 + r() ** 3 * 9, r() * 3];
      c.fillStyle = chips[Math.floor(r() * chips.length)];
      c.globalAlpha = 0.55 + r() * 0.4;
      // (les éclats du bord se finissent de l'autre côté)
      for (const [dx, dy] of [[0, 0], [x > 490 ? -512 : 0, y > 490 ? -512 : 0]]) {
        c.beginPath();
        for (let k = 0; k < 5; k++) c.lineTo(x + dx + Math.cos(turn + k * 1.257) * size, y + dy + Math.sin(turn + k * 1.257) * size * 0.7);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }, { key: 'clinic-terrazzo' });
}

/** Tapis antidérapant : un caoutchouc ardoise à petits plots ronds, éclairés d'un côté. */
export function rubberTexture() {
  return canvasTex(128, 128, (c) => {
    c.fillStyle = '#46545c';
    c.fillRect(0, 0, 128, 128);
    for (let y = 8; y < 128; y += 16) {
      for (let x = 8; x < 128; x += 16) {
        for (const [d, radius, color] of [[1.6, 4.6, 'rgba(14,20,24,0.5)'], [0, 4.4, '#53626b'], [-1, 2.6, 'rgba(190,206,214,0.3)']]) {
          c.fillStyle = color;
          c.beginPath();
          c.arc(x + d, y + d, radius, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }, { key: 'clinic-rubber' });
}

/** Les écrans : taille (px), écriture, couleurs du fond et du texte (éteint, allumé), et ce qu'ils montrent au repos. */
const SCREENS = {
  scale: { w: 256, h: 112, font: '900 58px system-ui, sans-serif', off: ['#1c2a30', '#5b7f8a'], lit: ['#123b2c', '#7dffa8'], rest: '⚖️' },
  thermo: { w: 192, h: 74, font: '700 60px ui-monospace, Menlo, monospace', off: ['#8f9a8a', '#5f6a5c'], lit: ['#a9cfae', '#13251b'], rest: '--.-' },
};

/**
 * Un petit écran (la balance, le thermomètre) : une toile qu'on repeint. Renvoie { texture, setText(text, lit) }.
 * Sans navigateur (tests), la toile ne dessine rien.
 */
export function screenDisplay(kind = 'scale') {
  const { w, h, font, off, lit: on, rest } = SCREENS[kind];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const setText = (text, lit = false) => {
    if (!g) return;
    const [paper, ink] = lit ? on : off;
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.fillStyle = ink;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3);
    texture.needsUpdate = true;
  };
  setText(rest);
  return { texture, setText };
}
