// Les petits paysages des cadres : un ciel, des crêtes qui bleuissent au loin, un premier plan, comme à la gouache.

const TAU = Math.PI * 2;

/** Chaque tableau : le ciel (haut, bas), l'astre [x, y, rayon, couleur], les crêtes du fond vers nous, le sol, et ce qui l'habite. */
export const VIEWS = [
  { sky: ['#6f9cc4', '#e8dcc2'], sun: [0.7, 0.3, 0.05, '#fff3d0'], ridges: ['#9fb3c4', '#7f98a8', '#5f7d72'], ground: ['#8fa552', '#5b7434'], thing: 'poplars' },
  { sky: ['#53648e', '#eab07c'], sun: [0.34, 0.46, 0.06, '#ffdf9a'], ridges: ['#8a7f9c', '#665f80', '#474763'], ground: ['#6d7f92', '#2f4258'], thing: 'lake' },
  { sky: ['#8fb6d6', '#f1ece0'], sun: [0.8, 0.2, 0.04, '#ffffff'], ridges: ['#cfd8e0', '#a9b9c6', '#6d8792'], ground: ['#a3a562', '#6e7a3c'], thing: 'chalet' },
];

function ridge(c, [w, h], { base, tall, color, r }) {
  const waves = [[2.1, 1], [5.3, 0.42], [11, 0.2], [23, 0.09]].map(([f, a]) => ({ f, a, at: r() * TAU }));
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w; x += 2) {
    let y = 0;
    for (const { f, a, at } of waves) y += a * Math.abs(Math.sin((x / w) * f + at));
    c.lineTo(x, base * h - (y / 1.7) * tall * h);
  }
  c.lineTo(w, h);
  c.fill();
}

const THINGS = {
  poplars(c, [w, h], r) {
    for (const [x, y, s] of [[0.13, 0.78, 0.36], [0.2, 0.77, 0.3], [0.26, 0.76, 0.25], [0.31, 0.755, 0.2], [0.35, 0.75, 0.16]]) {
      for (let i = 0; i < 60; i++) {
        const k = r();
        c.fillStyle = ['#3f5a2c', '#54723a', '#6f8a46'][Math.floor(r() * 3)];
        c.beginPath();
        c.ellipse(x * w + (r() - 0.5) * s * w * 0.16 * Math.sin(Math.PI * (0.12 + k * 0.85)), y * h - k * s * h, 2.6, 3.8, 0, 0, TAU);
        c.fill();
      }
    }
  },
  lake(c, [w, h], r) {
    for (let i = 0; i < 90; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(255,216,160,0.3)' : 'rgba(30,45,70,0.3)';
      const near = r();
      c.fillRect((0.34 + (r() - 0.5) * (0.12 + near * 0.8)) * w, (0.7 + near * 0.3) * h, 4 + near * 16, 1);
    }
  },
  chalet(c, [w, h], r) {
    const [x, y] = [0.3 * w, 0.8 * h];
    c.fillStyle = '#6a4a30';
    c.fillRect(x, y - 15, 32, 15);
    c.fillStyle = '#e4dcc8';
    c.fillRect(x, y - 5, 32, 5);
    c.fillStyle = '#4a342a';
    c.beginPath();
    c.moveTo(x - 6, y - 14);
    c.lineTo(x + 16, y - 27);
    c.lineTo(x + 38, y - 14);
    c.fill();
    c.fillStyle = '#e8d49a';
    for (const dx of [6, 14, 22]) c.fillRect(x + dx, y - 12, 4, 5);
    for (let i = 0; i < 7; i++) {
      const [px, tall] = [(0.55 + i * 0.065 + r() * 0.03) * w, (0.13 + r() * 0.09) * h];
      c.fillStyle = ['#2f4a3a', '#3b5a44'][i % 2];
      c.beginPath();
      c.moveTo(px - tall * 0.28, y);
      c.lineTo(px, y - tall);
      c.lineTo(px + tall * 0.28, y);
      c.fill();
    }
  },
};

/** Peint le tableau view (VIEWS) sur toute la toile. */
export function paintLandscape(c, [w, h], view, r) {
  const sky = c.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, view.sky[0]);
  sky.addColorStop(1, view.sky[1]);
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const [sx, sy, size, color] = view.sun;
  const halo = c.createRadialGradient(sx * w, sy * h, 0, sx * w, sy * h, size * w * 5);
  halo.addColorStop(0, color);
  halo.addColorStop(0.18, `${color}aa`);
  halo.addColorStop(1, `${color}00`);
  c.fillStyle = halo;
  c.fillRect(0, 0, w, h);
  view.ridges.forEach((tone, i) => ridge(c, [w, h], { base: 0.66 + i * 0.045, tall: 0.36 - i * 0.1, color: tone, r }));
  const ground = c.createLinearGradient(0, h * 0.72, 0, h);
  ground.addColorStop(0, view.ground[0]);
  ground.addColorStop(1, view.ground[1]);
  c.fillStyle = ground;
  c.fillRect(0, h * 0.73, w, h * 0.27);
  THINGS[view.thing](c, [w, h], r);
  // (les coups de pinceau, puis le grain de la toile)
  for (let i = 0; i < 1300; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(255,250,235,${r() * 0.09})` : `rgba(30,25,30,${r() * 0.09})`;
    c.fillRect(r() * w, r() * h, 3 + r() * 9, 1 + r());
  }
}
