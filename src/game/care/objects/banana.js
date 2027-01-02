// Une banane : un tube courbé à cinq pans à peine marqués, jaune, tachetée de brun, la queue verte et le bout noir. La
// friandise du cheval (src/ui/minigames/treat3d.js).

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';

const BANANA = { len: 0.17, radius: 0.0165, bend: 0.03, segs: 28, sides: 15 };

/** La peau, dépliée : la longueur en largeur (de la queue au bout), le tour en hauteur. */
const peelTexture = () => canvasTex(256, 64, (c, w, h) => {
  const r = rng(197);
  const tone = c.createLinearGradient(0, 0, w, 0);
  tone.addColorStop(0, '#6f7a2c');
  tone.addColorStop(0.1, '#b9b83c');
  tone.addColorStop(0.22, '#efd24a');
  tone.addColorStop(0.85, '#f1d452');
  tone.addColorStop(0.95, '#8d6a2a');
  tone.addColorStop(1, '#2c2114');
  c.fillStyle = tone;
  c.fillRect(0, 0, w, h);
  // (les arêtes, le long de la banane)
  for (let i = 0; i < 5; i++) {
    c.fillStyle = 'rgba(160,130,40,0.22)';
    c.fillRect(w * 0.12, (h * (i + 0.5)) / 5 - 1, w * 0.8, 2);
  }
  // (les petites taches brunes d'une banane bien mûre)
  for (let i = 0; i < 46; i++) {
    c.globalAlpha = 0.25 + r() * 0.45;
    c.fillStyle = '#6b4a1e';
    c.beginPath();
    c.ellipse(w * (0.2 + r() * 0.68), r() * h, 0.8 + r() * 2, 0.6 + r() * 1.2, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}, { key: 'banane', repeat: false });

/** Le tube : couché le long de x (la queue vers -x), courbé vers +y aux deux bouts, à cinq pans. */
function body() {
  const { len, radius, bend, segs, sides } = BANANA;
  const at = (k) => new THREE.Vector3((k - 0.5) * len, bend * (2 * k - 1) ** 2, 0);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8)));
  const geo = new THREE.TubeGeometry(curve, segs, 1, sides, false);
  const { position, normal } = geo.attributes;
  const c = new THREE.Vector3();
  for (let j = 0; j <= segs; j++) {
    const k = j / segs;
    curve.getPointAt(k, c);
    // (la queue fine, le ventre, le bout arrondi ; cinq pans)
    const stem = k < 0.02 ? 0.12 + (k / 0.02) * 0.2 : k < 0.1 ? 0.32 + ((k - 0.02) / 0.08) * 0.13 : Math.min(1, 0.45 + (k - 0.1) * 3.2);
    const r = radius * stem * (k > 0.86 ? Math.sqrt(Math.max(0.0004, 1 - ((k - 0.86) / 0.14) ** 2)) : 1);
    for (let i = 0; i <= sides; i++) {
      const v = j * (sides + 1) + i;
      const ridge = 1 + 0.07 * Math.cos((i / sides) * Math.PI * 2 * 5);
      position.setXYZ(v, c.x + normal.getX(v) * r * ridge, c.y + normal.getY(v) * r * ridge, c.z + normal.getZ(v) * r * ridge);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Une banane, couchée le long de x, l'origine au milieu (le creux de la courbe). */
export function banana(keep) {
  const g = assembled(keep, (b) => {
    b.add(body(), keep(new THREE.MeshStandardMaterial({ map: keep(peelTexture()), roughness: 0.5 })));
  });
  g.name = 'banane';
  return g;
}
