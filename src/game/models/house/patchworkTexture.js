// Le patchwork de la couette : des carrés de tissus différents (uni, pois, rayures, carreaux, petites fleurs), cousus.

import { painted } from '../insideTextures.js';

const GRID = { u: 11, v: 8 };
const PATCH = 64; // (points de l'image, par carré)
const CLOTHS = ['#5b7590', '#d8cdb6', '#81917d', '#a2624c', '#c6a768', '#465b70', '#b98f7c', '#e6dfd0'];
const INKS = ['#e8e0cf', '#8f5a48', '#e6dfd0', '#ecd9bd', '#7a5a34', '#c8d0d4', '#f0e6d8', '#6f8296'];

const dots = (c, r) => {
  for (let y = 5; y < PATCH; y += 9) {
    for (let x = (y % 2) * 4 + 4; x < PATCH; x += 9) {
      c.beginPath();
      c.arc(x, y, 1.7 + r() * 0.3, 0, Math.PI * 2);
      c.fill();
    }
  }
};
const stripes = (c) => {
  for (let x = 3; x < PATCH; x += 8) c.fillRect(x, 0, 2.4, PATCH);
};
const checks = (c) => {
  c.globalAlpha = 0.4;
  for (let k = 0; k < PATCH; k += 16) {
    c.fillRect(k, 0, 8, PATCH);
    c.fillRect(0, k, PATCH, 8);
  }
  c.globalAlpha = 1;
};
const flowers = (c, r) => {
  for (let i = 0; i < 14; i++) {
    const [x, y] = [4 + r() * (PATCH - 8), 4 + r() * (PATCH - 8)];
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.arc(x + Math.cos(k * 1.257) * 2.6, y + Math.sin(k * 1.257) * 2.6, 1.6, 0, Math.PI * 2);
      c.fill();
    }
  }
};
const PRINTS = [null, dots, stripes, checks, flowers];

export const patchworkTexture = () => painted('patchwork', GRID.u * PATCH, GRID.v * PATCH, (c, w, h, r) => {
  let last = -1;
  for (let v = 0; v < GRID.v; v++) {
    for (let u = 0; u < GRID.u; u++) {
      let k = Math.floor(r() * CLOTHS.length);
      if (k === last) k = (k + 3) % CLOTHS.length;
      last = k;
      c.save();
      c.translate(u * PATCH, v * PATCH);
      c.beginPath();
      c.rect(0, 0, PATCH, PATCH);
      c.clip();
      c.fillStyle = CLOTHS[k];
      c.fillRect(0, 0, PATCH, PATCH);
      c.fillStyle = INKS[k];
      PRINTS[Math.floor(r() * PRINTS.length)]?.(c, r);
      // la couture : le bord se creuse, un point tous les 6
      const puff = c.createRadialGradient(PATCH / 2, PATCH / 2, PATCH * 0.3, PATCH / 2, PATCH / 2, PATCH * 0.72);
      puff.addColorStop(0, 'rgba(30,20,14,0)');
      puff.addColorStop(1, 'rgba(30,20,14,0.42)');
      c.fillStyle = puff;
      c.fillRect(0, 0, PATCH, PATCH);
      c.strokeStyle = 'rgba(245,238,224,0.7)';
      c.setLineDash([4, 3]);
      c.strokeRect(4.5, 4.5, PATCH - 9, PATCH - 9);
      c.restore();
    }
  }
  for (let y = 0; y < h; y += 2) {
    c.fillStyle = `rgba(20,14,10,${r() * 0.09})`;
    c.fillRect(0, y, w, 1);
  }
});
