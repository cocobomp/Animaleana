// Images peintes de l'intérieur des bâtiments (insideShell.js, stableInterior.js) : lambris à rainures, jour des
// fenêtres, taches de lumière et d'ombre, petits cadres, paille. Faites une fois, partagées par tous les bâtiments.

import * as THREE from 'three';

const cache = new Map();

/** Une image peinte par draw(ctx, w, h, rnd), gardée en mémoire ; srgb : une couleur (sinon une donnée). */
export function painted(key, w, h, draw, { srgb = true, repeat = false } = {}) {
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  draw(canvas.getContext('2d'), w, h, rnd);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 4;
  tex.userData.shared = true;
  cache.set(key, tex);
  return tex;
}

const PANEL_BOARDS = 8;

/** Lambris peint : lames verticales à rainures, à peine veinées (blanc : la matière donne la teinte). */
export const panelTexture = () => painted('panel', 512, 512, (ctx, w, h, rnd) => {
  const bw = w / PANEL_BOARDS;
  for (let i = 0; i < PANEL_BOARDS; i++) {
    const l = 226 + rnd() * 22;
    ctx.fillStyle = `rgb(${l},${l - 2},${l - 6})`;
    ctx.fillRect(i * bw, 0, bw, h);
    for (let k = 0; k < 26; k++) {
      ctx.fillStyle = `rgba(90,70,50,${0.015 + rnd() * 0.035})`;
      ctx.fillRect(i * bw + rnd() * bw, rnd() * h, 1 + rnd() * 1.5, 60 + rnd() * 260);
    }
    // La rainure : un creux sombre, un chanfrein clair.
    const g = ctx.createLinearGradient(i * bw, 0, i * bw + 9, 0);
    g.addColorStop(0, 'rgba(40,30,22,0.62)');
    g.addColorStop(0.45, 'rgba(40,30,22,0.2)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(i * bw, 0, 9, h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect((i + 1) * bw - 3, 0, 2, h);
  }
  // (le bas se salit un peu)
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.7, 'rgba(70,52,36,0)');
  g.addColorStop(1, 'rgba(70,52,36,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}, { repeat: true });

/** Le dehors vu par une fenêtre, flou : ciel clair, lisière, pré. */
export const outdoorTexture = () => painted('outdoor', 64, 128, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#dbe9f4');
  g.addColorStop(0.55, '#f6f6ee');
  g.addColorStop(0.68, '#c9d2c2');
  g.addColorStop(0.78, '#a9b59c');
  g.addColorStop(1, '#c3c9b2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
});

/** Bord sombre d'une surface (creux le long de ses quatre côtés) : noir, l'alpha dit la force. */
export const edgeTexture = () => painted('edge', 128, 128, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  const near = (v) => Math.exp(-v * 9);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const v = (y + 0.5) / h;
      const open = (1 - near(u)) * (1 - near(1 - u)) * (1 - near(v)) * (1 - near(1 - v));
      image.data[(y * w + x) * 4 + 3] = 255 * (1 - open);
    }
  }
  ctx.putImageData(image, 0, 0);
}, { srgb: false });

/** Ombre douce sous un meuble : un rectangle flou. */
export const blotTexture = () => painted('blot', 64, 64, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  const ease = (v) => Math.min(1, Math.max(0, v)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, v)));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = 1 - Math.abs(((x + 0.5) / w) * 2 - 1);
      const v = 1 - Math.abs(((y + 0.5) / h) * 2 - 1);
      image.data[(y * w + x) * 4 + 3] = 255 * ease(u * 2.4) * ease(v * 2.4);
    }
  }
  ctx.putImageData(image, 0, 0);
}, { srgb: false });

/** Le jour d'une fenêtre posé au sol : quatre carreaux flous, qui s'éteignent en s'éloignant du mur (vers le bas). */
export const sunPatchTexture = () => painted('sun', 128, 128, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  const ramp = (v, soft) => Math.min(1, Math.max(0, v / soft));
  // (deux carreaux par côté : clair entre a et b, bords plus flous loin de la fenêtre)
  const band = (v, soft) => [[0.08, 0.48], [0.54, 0.94]].reduce((s, [a, b]) => Math.max(s, ramp(v - a, soft) * ramp(b - v, soft)), 0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = (y + 0.5) / h;
      const soft = 0.05 + v * 0.07;
      const l = 255 * band((x + 0.5) / w, soft) * band(v, soft) * (1 - v * 0.55);
      image.data.set([l, l, l, 255], (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
}, { srgb: false });

/** Halo rond d'une lampe (blanc au centre, noir au bord : mélange additif). */
export const glowTexture = () => painted('glow', 128, 128, (ctx, w, h) => {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.18, '#9a9a9a');
  g.addColorStop(0.5, '#343434');
  g.addColorStop(1, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}, { srgb: false });

/** Rai de lumière oblique : clair au milieu, fondu sur les bords et en bas. */
export const shaftTexture = () => painted('shaft', 64, 64, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const across = Math.sin(((x + 0.5) / w) * Math.PI) ** 1.6;
      const along = (1 - (y + 0.5) / h) ** 1.3;
      const l = 255 * across * along;
      image.data.set([l, l, l, 255], (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
}, { srgb: false });

/** Case de chaque cadre dans l'image des cadres (4 × 2). */
export const PICTURES = { hills: [0, 0], paw: [1, 0], cross: [2, 0], heart: [3, 0], horse: [0, 1], clock: [1, 1], chart: [2, 1], dog: [3, 1] };

/** Petits tableaux et affiches, sur une seule image. */
export const pictureTexture = () => painted('pictures', 512, 256, (ctx) => {
  const cell = (name, bg, draw) => {
    const [cx, cy] = PICTURES[name];
    ctx.save();
    ctx.translate(cx * 128, cy * 128);
    ctx.beginPath();
    ctx.rect(0, 0, 128, 128);
    ctx.clip();
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);
    draw();
    ctx.restore();
  };
  const blob = (x, y, rx, ry, c, a = 0) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    ctx.fill();
  };
  const emoji = (text, size, y = 68) => {
    ctx.font = `${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, y);
  };
  cell('hills', '#bcd6e6', () => {
    blob(98, 30, 13, 13, '#fbe6a8');
    blob(30, 108, 72, 42, '#7f9f78');
    blob(104, 118, 66, 40, '#9db67a');
    blob(56, 136, 90, 34, '#c8b86a');
  });
  const paw = (c) => {
    blob(64, 78, 24, 19, c);
    for (const [x, y, a] of [[34, 54, -0.4], [52, 38, -0.1], [76, 38, 0.1], [94, 54, 0.4]]) blob(x, y, 9, 13, c, a);
  };
  cell('paw', '#f0e6d2', () => paw('#a8623c'));
  cell('cross', '#eef5f1', () => {
    ctx.fillStyle = '#2f9a63';
    ctx.fillRect(50, 26, 28, 76);
    ctx.fillRect(26, 50, 76, 28);
  });
  cell('heart', '#f7e3df', () => {
    ctx.fillStyle = '#c4574e';
    ctx.beginPath();
    ctx.moveTo(64, 100);
    ctx.bezierCurveTo(8, 60, 30, 22, 64, 48);
    ctx.bezierCurveTo(98, 22, 120, 60, 64, 100);
    ctx.fill();
  });
  cell('horse', '#e8dcc2', () => emoji('🐎', 76));
  cell('clock', '#7a5838', () => {
    blob(64, 64, 54, 54, '#f8f3e6');
    ctx.strokeStyle = '#3a2a1c';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const [x, y] of [[64, 28], [92, 72]]) {
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  });
  cell('chart', '#f6f3ea', () => {
    ['#c4574e', '#4f8796', '#7aa860', '#d8a640'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(18, 22 + i * 24, 26, 14);
      ctx.fillStyle = '#b8b2a4';
      ctx.fillRect(52, 24 + i * 24, 56 - (i % 2) * 16, 4);
      ctx.fillRect(52, 32 + i * 24, 44, 3);
    });
  });
  cell('dog', '#cfe0dc', () => emoji('🐕', 74));
});

/** Paille : des milliers de brins ; claire, pour être teintée par la matière. */
export const strawTexture = () => painted('straw', 512, 512, (ctx, w, h, rnd) => {
  ctx.fillStyle = '#b8a585';
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round';
  const TONES = ['#8a7556', '#c4b08c', '#e9dabd', '#fdf5e2', '#a48d68', '#d9c7a6'];
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const a = (rnd() - 0.5) * 2.2 + (rnd() > 0.75 ? Math.PI / 2 : 0);
    const l = 14 + rnd() * 46;
    ctx.strokeStyle = TONES[Math.floor(rnd() * (i < 2200 ? 2 : TONES.length))];
    ctx.globalAlpha = 0.55 + rnd() * 0.45;
    ctx.lineWidth = 1 + rnd() * 2;
    for (const [ox, oy] of [[0, 0], [-w, 0], [0, -h]]) {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}, { repeat: true });

/** Emballage d'un article : bandeau clair, patte et lignes de texte (blanc : la matière donne la couleur). */
export const packTexture = () => painted('pack', 128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#e6e2da';
  ctx.fillRect(0, 0, w, h);
  const shade = ctx.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, 'rgba(0,0,0,0.3)');
  shade.addColorStop(0.2, 'rgba(255,255,255,0.12)');
  shade.addColorStop(0.8, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(30,24,20,0.4)';
  ctx.fillRect(0, 0, w, 9);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(64, 56, 34, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a3a30';
  for (const [x, y, rx, ry] of [[64, 64, 13, 10], [47, 50, 5, 7], [58, 41, 5, 7], [71, 41, 5, 7], [82, 50, 5, 7]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(26, 96, 76, 7);
  ctx.fillRect(38, 109, 52, 5);
});

/** Tapis tissé : bordure à losanges et trame (blanc : la matière donne la couleur). */
export const rugTexture = () => painted('rug', 256, 256, (ctx, w, h, rnd) => {
  ctx.fillStyle = '#e8e2d6';
  ctx.fillRect(0, 0, w, h);
  const frame = (m, t, c) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = t;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  };
  frame(6, 12, '#6e5a50');
  frame(24, 4, '#fffaf0');
  frame(46, 3, '#8a7468');
  for (let k = 0; k < 14; k++) {
    for (const [x, y] of [[k * 16 + 24, 35], [k * 16 + 24, h - 35], [35, k * 16 + 24], [w - 35, k * 16 + 24]]) {
      ctx.fillStyle = k % 2 ? '#fff6e2' : '#9a8274';
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x - 6, y);
      ctx.fill();
    }
  }
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = `rgba(40,26,18,${0.05 + rnd() * 0.12})`;
    ctx.fillRect(0, y, w, 1);
  }
});
