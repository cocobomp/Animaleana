// 🪟 Le jardin vu de dedans, par la porte-fenêtre : ciel, collines, arbres, haie et pelouse, clairs et flous comme dehors
// quand on regarde dedans. Il suit la saison et le temps qu'il fait : blanc sous la neige, gris et mouillé sous la pluie,
// noyé dans le brouillard. Peint en petit puis agrandi : le flou ne coûte rien (le filtre « blur » des toiles manque à
// Safari).

import { canvasTex, rng } from './textures.js';

const SIZE = { w: 256, h: 512 };
const SMALL = { w: 80, h: 160 };
/** Hauteurs, de haut en bas (part de l'image). */
const AT = { hills: 0.36, trees: 0.42, hedge: 0.52, lawn: 0.6 };

const LOOKS = {
  spring: { sky: ['#bcdcf2', '#f5f3e4'], hills: ['#a9c4cc', '#93b89a'], tree: [104, 146, 84], hedge: [84, 124, 66], lawn: ['#9cc06c', '#7fa654'], shade: '40,74,40', sun: '236,244,176', dots: ['246,213,226', '255,244,176', '255,255,255', '231,166,204'] },
  summer: { sky: ['#b4d8f1', '#f7f1dc'], hills: ['#a4bfca', '#8aae8e'], tree: [88, 128, 70], hedge: [74, 110, 58], lawn: ['#98b768', '#7b9c50'], shade: '34,62,34', sun: '244,242,170', dots: ['244,194,194', '255,242,168', '255,255,255', '243,166,90'] },
  autumn: { sky: ['#c4d8e6', '#fbecd0'], hills: ['#b0bcc4', '#b39c74'], tree: [186, 122, 58], hedge: [104, 108, 58], lawn: ['#a5a866', '#86894c'], shade: '62,54,30', sun: '252,226,150', dots: ['217,138,58', '196,96,44', '233,184,78', '168,116,58'] },
  winter: { sky: ['#c3d3e0', '#efe9df'], hills: ['#b4c0ca', '#a3a894'], tree: [122, 112, 100], hedge: [88, 92, 70], lawn: ['#a3a27a', '#86865e'], shade: '58,58,44', sun: '244,230,190', dots: [] },
};
const SNOW = { sky: ['#c6d4e2', '#f0ede8'], hills: ['#dbe5ee', '#c3d0da'], tree: [128, 134, 142], hedge: [92, 104, 96], lawn: ['#eef3f8', '#dde6ef'], shade: '150,172,206', sun: '255,252,244', stone: '236,241,247', dots: [] };

/** Le jardin sans soleil : couleurs éteintes (k : leur clarté, grey : leur part de gris). */
const DULL = { tree: { k: 0.7, grey: 0.32 }, hedge: { k: 0.68, grey: 0.3 }, lawn: { k: 0.74, grey: 0.26 }, dots: { k: 0.8, grey: 0.3 } };
const DULL_SKY = ['#8d99a4', '#ced4d7'];
const DULL_HILLS = ['#a7b1b7', '#8b9890'];
const VEILS = { sunny: 'rgba(255,249,234,0.2)', dull: 'rgba(196,206,212,0.16)', foggy: 'rgba(206,212,215,0.34)' };
const FOG = '214,219,221';

const parsed = (v) => {
  if (Array.isArray(v)) return v;
  return v.startsWith('#') ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) : v.split(',').map(Number);
};
const dulled = (v, { k, grey }) => {
  const c = parsed(v);
  const luma = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  return c.map((x) => Math.round((x + (luma - x) * grey) * k));
};

/** Le même jardin sous un ciel couvert ; isWhite : la neige reste claire. */
function overcast(look, isWhite) {
  const base = { ...look, sky: DULL_SKY, hills: isWhite ? look.hills : DULL_HILLS, shade: isWhite ? '150,162,178' : '30,40,36', sun: '188,199,200' };
  if (isWhite) return base;
  return {
    ...base,
    stone: '150,153,152',
    tree: dulled(look.tree, DULL.tree),
    hedge: dulled(look.hedge, DULL.hedge),
    lawn: look.lawn.map((v) => `rgb(${dulled(v, DULL.lawn).join(',')})`),
    dots: look.dots.map((v) => dulled(v, DULL.dots).join(',')),
  };
}

const mix = (tint, k) => tint.map((v) => Math.round(Math.min(255, v * k))).join(',');

/** Une touche aux bords fondus : color « r,g,b », pleine au milieu. */
function dab(c, { x, y, r, color, alpha = 1, flat = 1 }) {
  c.save();
  c.translate(x, y);
  c.scale(1, flat);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(0.55, `rgba(${color},${alpha * 0.75})`);
  g.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}

function paintFar(c, r, look) {
  const { w, h } = SMALL;
  const sky = c.createLinearGradient(0, 0, 0, h * AT.trees);
  sky.addColorStop(0, look.sky[0]);
  sky.addColorStop(1, look.sky[1]);
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  look.hills.forEach((color, i) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) c.lineTo(x, h * (AT.hills + i * 0.045) + Math.sin(x * 0.07 + i * 2.1) * 4 + Math.sin(x * 0.19 + i) * 1.6);
    c.lineTo(w, h);
    c.fill();
  });
}

/** Un feuillage : des touches serrées, sombres en bas, claires du côté du soleil ; la neige se pose dessus. */
function paintCrown(c, r, { x, y, size, tint, isWhite, isBare }) {
  for (let i = 0; i < size * 7; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * size;
    const dx = Math.cos(a) * d;
    const dy = Math.sin(a) * d * 0.85;
    const light = 0.5 - (dy + dx * 0.5) / (size * 2.4) + (r() - 0.5) * 0.35; // (0 : à l'ombre, 1 : au soleil)
    const color = isWhite && light > 0.62 ? '240,245,250' : mix(tint, 0.62 + light * 0.75);
    dab(c, { x: x + dx, y: y + dy, r: 1.6 + r() * 2.2, color, alpha: isBare ? 0.34 : 0.8 });
  }
}

function paintTrees(c, r, look, { isWhite, isBare }) {
  const { w, h } = SMALL;
  for (let k = 0; k < 7; k++) {
    const x = ((k + 0.2 + r() * 0.6) / 7) * w;
    const size = 9 + r() * 6;
    const y = h * (AT.trees + 0.02) - r() * 5;
    c.fillStyle = `rgba(${mix(isBare ? look.tree : [92, 74, 58], 0.8)},0.7)`;
    c.fillRect(x - 0.7, y, 1.4, h * AT.lawn - y);
    paintCrown(c, r, { x, y, size, tint: look.tree, isWhite, isBare });
  }
  for (let x = -2; x < w + 4; x += 4.5) paintCrown(c, r, { x, y: h * (AT.hedge + 0.035), size: 5.2 + r() * 1.4, tint: look.hedge, isWhite, isBare: false });
}

function paintLawn(c, r, look) {
  const { w, h } = SMALL;
  const top = h * AT.lawn;
  const lawn = c.createLinearGradient(0, top, 0, h);
  lawn.addColorStop(0, look.lawn[0]);
  lawn.addColorStop(1, look.lawn[1]);
  c.fillStyle = lawn;
  c.fillRect(0, top, w, h - top);
  // l'ombre des arbres, longue et molle, et les taches de soleil entre elles
  for (let i = 0; i < 22; i++) {
    const depth = r();
    dab(c, { x: r() * w, y: top + depth * (h - top), r: 9 + depth * 16, color: i % 3 ? look.shade : look.sun, alpha: i % 3 ? 0.3 : 0.45, flat: 0.26 });
  }
  // quelques pas japonais, qui partent de la porte
  for (let k = 0; k < 5; k++) {
    const near = 1 - k / 5;
    const y = top + (h - top) * (0.12 + 0.8 * near * near);
    const x = w * (0.42 + 0.05 * Math.sin(k * 1.7));
    dab(c, { x: x + 0.6, y: y + 1, r: 5 + 7 * near, color: look.shade, alpha: 0.45, flat: 0.36 });
    dab(c, { x, y, r: 4.6 + 6.6 * near, color: look.stone ?? '212,206,192', alpha: 1, flat: 0.32 });
  }
  for (let i = 0; i < 60 && look.dots.length; i++) dab(c, { x: r() * w, y: h * (AT.lawn - 0.012 + r() * 0.045), r: 1.1 + r() * 1.1, color: look.dots[Math.floor(r() * look.dots.length)] });
}

/** Le brouillard : tout s'efface au loin, la pelouse devant la porte reste visible. */
function paintFog(c) {
  const { w, h } = SMALL;
  const veil = c.createLinearGradient(0, 0, 0, h);
  veil.addColorStop(0, `rgba(${FOG},0.97)`);
  veil.addColorStop(AT.hedge, `rgba(${FOG},0.8)`);
  veil.addColorStop(AT.lawn + 0.1, `rgba(${FOG},0.45)`);
  veil.addColorStop(1, `rgba(${FOG},0.1)`);
  c.fillStyle = veil;
  c.fillRect(0, 0, w, h);
}

/**
 * L'image du jardin. season : 'spring' | 'summer' | 'autumn' | 'winter' ; isWhite : la neige tient au sol ; mood :
 * 'sunny' | 'dull' (couvert, pluie, orage, neige) | 'foggy' ; seed : un autre jardin.
 */
export function gardenView({ season = 'summer', isWhite = false, mood = 'sunny', seed = 9 } = {}) {
  const clear = isWhite ? SNOW : LOOKS[season] ?? LOOKS.summer;
  const look = mood === 'sunny' ? clear : overcast(clear, isWhite);
  return canvasTex(SIZE.w, SIZE.h, (c) => {
    const small = document.createElement('canvas');
    small.width = SMALL.w;
    small.height = SMALL.h;
    const s = small.getContext('2d');
    const r = rng(seed);
    paintFar(s, r, look);
    paintTrees(s, r, look, { isWhite, isBare: isWhite || season === 'winter' });
    paintLawn(s, r, look);
    if (mood === 'foggy') paintFog(s);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(small, 0, 0, SIZE.w, SIZE.h);
    c.fillStyle = VEILS[mood]; // (la lumière du dehors, qui baigne tout)
    c.fillRect(0, 0, SIZE.w, SIZE.h);
  }, { key: `garden-view|${isWhite ? 'snow' : season}|${mood}|${seed}`, repeat: false });
}
