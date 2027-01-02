// Une poire : un tour (le profil d'une poire, ventrue en bas, le cou fin en haut, un peu penché), la peau jaune-vert
// piquetée de roux, sa joue, sa queue. La friandise du cheval (src/ui/minigames/treat3d.js).

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { taper, tendril } from './tendril.js';

/** Le profil (rayon, hauteur en m), du dessous (l'œil) à la queue ; lissé ensuite. */
const PROFILE = [[0, -0.043], [0.013, -0.041], [0.025, -0.035], [0.032, -0.025], [0.0345, -0.012], [0.0335, 0], [0.029, 0.012], [0.0235, 0.022], [0.019, 0.031], [0.0162, 0.04], [0.0125, 0.047], [0.006, 0.0515], [0, 0.0525]];
/** Le cou penche un peu de côté (m, au sommet). */
const LEAN = 0.006;

const skinTexture = () => canvasTex(256, 128, (c, w, h) => {
  const r = rng(191);
  const tone = c.createLinearGradient(0, h, 0, 0);
  tone.addColorStop(0, '#c9b94a');
  tone.addColorStop(0.55, '#c2bd52');
  tone.addColorStop(1, '#a9a847');
  c.fillStyle = tone;
  c.fillRect(0, 0, w, h);
  // (sa joue, du côté du soleil)
  const cheek = c.createRadialGradient(w * 0.35, h * 0.32, 6, w * 0.35, h * 0.32, w * 0.3);
  cheek.addColorStop(0, 'rgba(196,112,52,0.55)');
  cheek.addColorStop(1, 'rgba(196,112,52,0)');
  c.fillStyle = cheek;
  c.fillRect(0, 0, w, h);
  // (les petits points roux de la peau, plus serrés vers la queue)
  for (let i = 0; i < 900; i++) {
    const y = h * r() ** 0.8;
    c.globalAlpha = 0.25 + r() * 0.45;
    c.fillStyle = r() < 0.7 ? '#8a6a2e' : '#6e5424';
    c.beginPath();
    c.arc(r() * w, h - y, 0.4 + r() * 0.8, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  // (le roux autour de la queue, en haut de l'image, et de l'œil, en bas)
  for (const [from, to, a] of [[h, h * 0.86, 0.9], [0, h * 0.1, 0.8]]) {
    const ring = c.createLinearGradient(0, from, 0, to);
    ring.addColorStop(0, `rgba(122,92,44,${a})`);
    ring.addColorStop(1, 'rgba(122,92,44,0)');
    c.fillStyle = ring;
    c.fillRect(0, 0, w, h);
  }
}, { key: 'poire', repeat: false });

/** Le fruit : le profil lissé, tourné autour de y, le cou un peu penché. */
function fruit() {
  const curve = new THREE.SplineCurve(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)));
  const pts = curve.getPoints(34);
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;
  const geo = new THREE.LatheGeometry(pts, 30);
  const p = geo.attributes.position;
  const [y0, y1] = [PROFILE[0][1], PROFILE.at(-1)[1]];
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, (p.getY(i) - y0) / (y1 - y0) - 0.45) / 0.55;
    p.setX(i, p.getX(i) + LEAN * k * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Une poire, l'origine au milieu du fruit, la queue vers +y. */
export function pear(keep) {
  const std = (look) => keep(new THREE.MeshStandardMaterial(look));
  const g = assembled(keep, (b) => {
    b.add(fruit(), std({ map: keep(skinTexture()), roughness: 0.48 }), [0, -0.004, 0]);
    b.add(tendril([[LEAN, 0.046, 0], [LEAN + 0.002, 0.058, 0], [LEAN + 0.007, 0.068, 0.001]], taper(0.0016, 0.0012), { segs: 6, sides: 7 }), std({ color: 0x5a4226, roughness: 0.9 }));
  });
  g.name = 'poire';
  return g;
}
