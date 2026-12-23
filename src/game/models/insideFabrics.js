// Autres images peintes de l'intérieur (insideTextures.js) : osier et tissu des paniers, usure du parquet, fondu vers
// le noir au bout de la pièce, affiches de la clinique. Faites une fois, partagées par tous les bâtiments.

import { painted } from './insideTextures.js';

/** Osier tressé : des brins qui passent dessus, dessous (clair : la matière donne la teinte). */
export const wickerTexture = () => painted('wicker', 256, 128, (ctx, w, h, rnd) => {
  ctx.fillStyle = '#4a3a2a';
  ctx.fillRect(0, 0, w, h);
  const [sx, sy] = [16, 12.8];
  for (let j = 0; j < h / sy; j++) {
    for (let i = -1; i < w / sx; i++) {
      const x = (i + (j % 2 ? 0.5 : 0)) * sx;
      const l = 176 + rnd() * 60;
      const g = ctx.createLinearGradient(0, j * sy, 0, (j + 1) * sy);
      g.addColorStop(0, `rgb(${l * 0.72},${l * 0.66},${l * 0.56})`);
      g.addColorStop(0.35, `rgb(${l},${l * 0.95},${l * 0.86})`);
      g.addColorStop(1, `rgb(${l * 0.5},${l * 0.44},${l * 0.36})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x + 1, j * sy + 1, sx - 2, sy - 2, 5);
      ctx.fill();
    }
  }
}, { repeat: true });

/** Tissu bouclé d'un coussin : petites mailles douces. */
export const fabricTexture = () => painted('fabric', 128, 128, (ctx, w, h, rnd) => {
  ctx.fillStyle = '#e4dfd6';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(70,56,44,0.2)';
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}, { repeat: true });

const WEAR_ROWS = 100; // (lames sur la hauteur de l'image : 6,4 m de parquet)

/** Usure du parquet : des lames plus sombres, par zones, et de larges traces de passage (l'alpha dit la force). */
export const wearTexture = () => painted('wear', 512, 512, (ctx, w, h, rnd) => {
  const row = h / WEAR_ROWS;
  const zones = Array.from({ length: 9 }, () => [rnd() * w, rnd() * h, 60 + rnd() * 110, 0.35 + rnd() * 0.65]);
  for (let j = 0; j < WEAR_ROWS; j++) {
    for (let x = -rnd() * 40; x < w;) {
      const len = 18 + rnd() * 34;
      const near = zones.reduce((s, [zx, zy, r, k]) => Math.max(s, k * Math.max(0, 1 - Math.hypot(x + len / 2 - zx, j * row - zy) / r)), 0);
      ctx.fillStyle = `rgba(44,24,10,${rnd() * 0.1 + near * (0.06 + rnd() * 0.14)})`;
      ctx.fillRect(x, j * row, len, row + 0.3);
      x += len;
    }
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(30,18,10,${0.02 + rnd() * 0.035})`;
    ctx.beginPath();
    ctx.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 46, 6 + rnd() * 22, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}, { repeat: true });

/** Fondu vers le noir : rien en bas de l'image, plein en haut. */
export const fadeTexture = () => painted('fade', 4, 128, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = 1 - (y + 0.5) / h;
    const a = 255 * Math.min(1, v * 1.15) ** 0.8;
    for (let x = 0; x < w; x++) image.data.set([255, 255, 255, a], (y * w + x) * 4);
  }
  ctx.putImageData(image, 0, 0);
});

/** Les affiches de la clinique, côte à côte (4 × 1, en hauteur) : chien, vaccins, dents, radio. */
export const POSTERS = { dog: 0, vaccines: 1, cat: 2, xray: 3 };
export const posterTexture = () => painted('posters', 512, 192, (ctx) => {
  const sheet = (i, bg, draw) => {
    ctx.save();
    ctx.translate(i * 128, 0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 192);
    draw();
    ctx.restore();
  };
  const lines = (x, y, n, w, c = '#9aa7a4') => {
    ctx.fillStyle = c;
    for (let k = 0; k < n; k++) ctx.fillRect(x, y + k * 9, w * (k === n - 1 ? 0.6 : 1), 3.5);
  };
  const title = (c) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 128, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(14, 9, 74, 6);
  };
  const animal = (text) => {
    ctx.font = '78px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 82);
    ctx.strokeStyle = '#3d6f68';
    ctx.lineWidth = 1.6;
    for (const [x0, y0, x1, y1] of [[36, 62, 14, 40], [72, 78, 112, 46], [86, 108, 114, 124], [46, 112, 16, 126]]) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    lines(16, 144, 4, 96);
  };
  sheet(POSTERS.dog, '#f3f1e8', () => {
    title('#4f8796');
    animal('🐕');
  });
  sheet(POSTERS.cat, '#f1efe6', () => {
    title('#a8705a');
    animal('🐈');
  });
  sheet(POSTERS.vaccines, '#f7f5ee', () => {
    title('#5c8f6c');
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = c === 0 ? '#cdd8d2' : ['#e6e2d6', '#9cc3a6', '#e8c98a'][(r + c) % 3];
        ctx.fillRect(12 + c * 27, 36 + r * 24, 23, 18);
      }
    }
  });
  sheet(POSTERS.xray, '#0d1c28', () => {
    ctx.strokeStyle = '#cfe6f2';
    ctx.lineCap = 'round';
    ctx.shadowColor = '#8fc4e0';
    ctx.shadowBlur = 8;
    const bone = (x0, y0, x1, y1, w) => {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    // (une patte : deux os longs, le poignet, quatre doigts en éventail)
    bone(56, 180, 58, 118, 9);
    bone(72, 180, 70, 118, 7);
    for (const [x, y] of [[54, 108], [64, 105], [74, 108], [59, 98], [70, 98]]) bone(x, y, x + 1, y, 8);
    for (const a of [-0.42, -0.14, 0.14, 0.42]) {
      let [x, y] = [64 + a * 34, 90];
      for (const [len, w] of [[30, 6], [16, 5], [9, 5], [6, 3]]) {
        const [nx, ny] = [x + Math.sin(a) * len, y - Math.cos(a) * len];
        bone(x, y, nx, ny, w);
        [x, y] = [nx + Math.sin(a) * 6, ny - Math.cos(a) * 6];
      }
    }
  });
});
