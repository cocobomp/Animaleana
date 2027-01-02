// Des biscuits pour chevaux : deux petits pavés aux coins arrondis, dorés, pleins de flocons d'avoine, un fer à cheval
// pressé dessus. La friandise du cheval (src/ui/minigames/treat3d.js).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';

const SIZE = { w: 0.042, h: 0.02, d: 0.036 };

/** La pâte : dorée, grumeleuse, des flocons d'avoine, un fer à cheval pressé au milieu (chaque face a toute l'image). */
const doughTexture = () => canvasTex(128, 128, (c, w, h) => {
  const r = rng(199);
  c.fillStyle = '#b98542';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(120,74,30,${0.15 + r() * 0.3})` : `rgba(226,180,110,${0.15 + r() * 0.35})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5);
  }
  for (let i = 0; i < 26; i++) {
    c.fillStyle = `rgba(236,214,160,${0.5 + r() * 0.4})`;
    c.beginPath();
    c.ellipse(r() * w, r() * h, 2 + r() * 3, 1.2 + r() * 1.5, r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  // (le fer à cheval, en creux : un trait sombre, un trait clair)
  for (const [dy, color] of [[1.5, 'rgba(230,190,120,0.7)'], [0, 'rgba(92,56,22,0.7)']]) {
    c.strokeStyle = color;
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(w / 2, h / 2 + dy, w * 0.2, Math.PI * 0.78, Math.PI * 2.22);
    c.stroke();
  }
}, { key: 'biscuit-cheval', repeat: false });

/** Deux biscuits, posés l'un contre l'autre, l'origine au milieu, à plat (fer à cheval vers +y). */
export function biscuit(keep) {
  const g = assembled(keep, (b) => {
    const mat = keep(new THREE.MeshStandardMaterial({ map: keep(doughTexture()), roughness: 0.92 }));
    b.add(new RoundedBoxGeometry(SIZE.w, SIZE.h, SIZE.d, 3, 0.006), mat, [-0.012, 0, -0.004], [0, 0.35, 0]);
    b.add(new RoundedBoxGeometry(SIZE.w, SIZE.h, SIZE.d, 3, 0.006), mat, [0.016, 0.006, 0.01], [0.05, -0.4, 0.22]);
  });
  g.name = 'biscuit';
  return g;
}
