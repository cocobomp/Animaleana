// La planche des fleurs des champs : quatre corolles vues d'en haut (marguerite, coquelicot, bleuet, bouton d'or), le
// cœur de la marguerite et une feuille.

const TAU = Math.PI * 2;

export const PLATE = 256;
/** Où est chaque dessin sur la planche : [x, y, côté] (la feuille : [x, y, largeur, hauteur]). */
export const PLOT = { daisy: [0, 0, 128], poppy: [128, 0, 128], cornflower: [0, 128, 128], buttercup: [128, 128, 64], heart: [128, 192, 64], leaf: [192, 128, 64, 128] };
/** La couleur derrière chaque dessin : celle de ses bords. */
const GROUND = { daisy: '#e9e5d6', poppy: '#b5301f', cornflower: '#4c5cae', buttercup: '#dba81f', heart: '#c98f1c', leaf: '#55752f' };

/** Une couronne de n pétales en goutte, chacun tourné et taché un peu autrement. */
function petals(c, { at: [x, y], n, from, to, half, tones, vein, r }) {
  for (let i = 0; i < n; i++) {
    c.save();
    c.translate(x, y);
    c.rotate((i / n) * TAU + (r() - 0.5) * 0.14);
    const len = to * (0.93 + r() * 0.07);
    const tone = c.createLinearGradient(from, 0, len, 0);
    tones.forEach((color, k) => tone.addColorStop(k / (tones.length - 1), color));
    c.fillStyle = tone;
    c.beginPath();
    c.moveTo(from, 0);
    c.bezierCurveTo(from + (len - from) * 0.3, -half * 1.15, len, -half * 1.1, len, 0);
    c.bezierCurveTo(len, half * 1.1, from + (len - from) * 0.3, half * 1.15, from, 0);
    c.fill();
    c.strokeStyle = vein;
    c.lineWidth = 0.7;
    for (const s of [-0.4, 0.1, 0.5]) {
      c.beginPath();
      c.moveTo(from + 4, s * half * 0.4);
      c.lineTo(len * 0.9, s * half);
      c.stroke();
    }
    c.restore();
  }
}

/** Une foule de petits points dans un rond : les étamines, le cœur d'une marguerite. */
function dots(c, { at: [x, y], n, radius, tones, size, r }) {
  for (let i = 0; i < n; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * radius;
    c.fillStyle = tones[Math.floor(r() * tones.length)];
    c.beginPath();
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, size * (0.6 + r() * 0.6), 0, TAU);
    c.fill();
  }
}

function cornflower(c, at, r) {
  // (des fleurons en trompette, au bord déchiqueté)
  for (let i = 0; i < 10; i++) {
    c.save();
    c.translate(...at);
    c.rotate((i / 10) * TAU + (r() - 0.5) * 0.2);
    const len = 52 + r() * 8;
    c.fillStyle = ['#4a5db8', '#5a6cc4', '#3f51a6'][i % 3];
    c.beginPath();
    c.moveTo(8, -2);
    c.lineTo(len * 0.62, -9);
    for (let k = 0; k <= 6; k++) c.lineTo(k % 2 ? len * 0.78 : len, -13 + k * 4.3);
    c.lineTo(len * 0.62, 9);
    c.lineTo(8, 2);
    c.fill();
    c.restore();
  }
  dots(c, { at, n: 60, radius: 17, tones: ['#6a4a9a', '#54397f', '#8a6cc0', '#2e2350'], size: 2.4, r });
}

function leaf(c, [x, y, w, h], r) {
  const tone = c.createLinearGradient(0, y, 0, y + h);
  tone.addColorStop(0, '#7f9a45');
  tone.addColorStop(1, '#46642a');
  c.fillStyle = tone;
  c.fillRect(x, y, w, h);
  for (let i = 0; i < 26; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(190,205,120,0.16)' : 'rgba(25,45,15,0.16)';
    c.fillRect(x + r() * w, y, 0.8 + r() * 1.6, h);
  }
}

/** Peint la planche entière. r : le tirage au sort. */
export function paintWildflowers(c, r) {
  const middle = ([x, y, s]) => [x + s / 2, y + s / 2];
  const at = middle(PLOT.daisy);
  petals(c, { at, n: 21, from: 12, to: 61, half: 7.5, tones: ['#cfcdb4', '#f1eee2', '#fbf9f0'], vein: 'rgba(130,125,95,0.35)', r });
  dots(c, { at, n: 120, radius: 16, tones: ['#e2ab22', '#c98f1c', '#f0c44a'], size: 2, r });
  const poppy = middle(PLOT.poppy);
  petals(c, { at: poppy, n: 4, from: 2, to: 62, half: 44, tones: ['#2a0f0c', '#a82a1a', '#c93a26', '#d84a30'], vein: 'rgba(90,10,5,0.35)', r });
  dots(c, { at: poppy, n: 46, radius: 13, tones: ['#1c1512', '#2c2420', '#0f0c0a'], size: 1.8, r });
  dots(c, { at: poppy, n: 16, radius: 4, tones: ['#7c8a52', '#93a060'], size: 2, r });
  cornflower(c, middle(PLOT.cornflower), r);
  const cup = middle(PLOT.buttercup);
  petals(c, { at: cup, n: 5, from: 1, to: 30, half: 15, tones: ['#b98a12', '#e2b124', '#f2cb45'], vein: 'rgba(150,100,10,0.3)', r });
  dots(c, { at: cup, n: 24, radius: 7, tones: ['#c79a1c', '#e8c040', '#8f9a35'], size: 1.3, r });
  const heart = middle(PLOT.heart);
  c.fillStyle = GROUND.heart;
  c.fillRect(PLOT.heart[0], PLOT.heart[1], PLOT.heart[2], PLOT.heart[2]);
  dots(c, { at: heart, n: 260, radius: 34, tones: ['#e2ab22', '#b97f15', '#f0c44a', '#cf9a20'], size: 2, r });
  leaf(c, PLOT.leaf, r);
}

/** Le fond de la planche. */
export function groundWildflowers(c) {
  for (const [name, [x, y, w, h = w]] of Object.entries(PLOT)) {
    c.fillStyle = GROUND[name];
    c.fillRect(x, y, w, h);
  }
}
