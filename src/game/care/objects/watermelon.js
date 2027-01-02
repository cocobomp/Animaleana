// Une tranche de pastèque : une demi-lune épaisse, la chair rouge et ses pépins noirs, le blanc puis l'écorce verte
// rayée. La friandise du cheval, l'été (src/ui/minigames/treat3d.js).

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';

const SLICE = { R: 0.058, thick: 0.022 };

/** Une face de la tranche (le disque entier, dont on ne voit que la moitié) : la chair, les pépins, le blanc, le vert. */
const faceTexture = () => canvasTex(256, 256, (c, w, h) => {
  const r = rng(211);
  const R = w / 2;
  const flesh = c.createRadialGradient(R, R, 0, R, R, R);
  flesh.addColorStop(0, '#e8474f');
  flesh.addColorStop(0.72, '#e34a4e');
  flesh.addColorStop(0.8, '#f08a7e');
  flesh.addColorStop(0.86, '#eef0c8');
  flesh.addColorStop(0.92, '#a9c47a');
  flesh.addColorStop(0.95, '#3f7a34');
  flesh.addColorStop(1, '#2d5e28');
  c.fillStyle = flesh;
  c.fillRect(0, 0, w, h);
  // (la chair grenue)
  for (let i = 0; i < 700; i++) {
    const a = r() * Math.PI * 2;
    const d = R * 0.76 * Math.sqrt(r());
    c.fillStyle = r() < 0.5 ? `rgba(255,140,140,${r() * 0.3})` : `rgba(170,30,40,${r() * 0.25})`;
    c.fillRect(R + Math.cos(a) * d, R + Math.sin(a) * d, 1.5, 1.5);
  }
  // (les pépins, en arc, la pointe vers le centre)
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + (i + 0.5) * (Math.PI / 14) + (r() - 0.5) * 0.1;
    const d = R * (0.46 + r() * 0.16);
    c.save();
    c.translate(R + Math.cos(a) * d, R + Math.sin(a) * d);
    c.rotate(a);
    c.fillStyle = '#1d1612';
    c.beginPath();
    c.ellipse(0, 0, 5.5, 3.2, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}, { key: 'pastèque-tranche', repeat: false });

/** L'écorce : vert sombre, rayée de vert clair. */
const rindTexture = () => canvasTex(256, 32, (c, w, h) => {
  const r = rng(223);
  c.fillStyle = '#2f6a2c';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 18; i++) {
    c.fillStyle = `rgba(130,180,90,${0.45 + r() * 0.3})`;
    const x = (i / 18) * w + r() * 4;
    c.beginPath();
    c.moveTo(x, 0);
    for (let y = 0; y <= h; y += 4) c.lineTo(x + Math.sin(y * 0.6 + i) * 2.5, y);
    c.lineTo(x + 6, h);
    c.lineTo(x + 6, 0);
    c.fill();
  }
}, { key: 'pastèque-écorce' });

/** Une tranche couchée à plat (ses faces vers ±y), la coupe droite le long de x, l'arrondi vers -z ; l'origine au milieu. */
export function watermelon(keep) {
  const { R, thick } = SLICE;
  const std = (look) => keep(new THREE.MeshStandardMaterial(look));
  const g = assembled(keep, (b) => {
    const face = std({ map: keep(faceTexture()), roughness: 0.55 });
    const z0 = R * 0.42; // (le milieu de la demi-lune, à peu près : 4R/3π)
    // (les deux faces : des demi-disques, l'arrondi vers -z)
    b.add(new THREE.CircleGeometry(R, 32, 0, Math.PI), face, [0, thick / 2, z0], [-Math.PI / 2, 0, 0]);
    b.add(new THREE.CircleGeometry(R, 32, 0, Math.PI), face, [0, -thick / 2, z0], [Math.PI / 2, 0, Math.PI]);
    // (l'écorce, tout le long de l'arrondi)
    b.add(new THREE.CylinderGeometry(R, R, thick, 32, 1, true, Math.PI / 2, Math.PI), std({ map: keep(rindTexture()), roughness: 0.4 }), [0, 0, z0]);
    // (la coupe droite : la chair)
    b.add(new THREE.PlaneGeometry(R * 2, thick), std({ color: 0xe0464c, roughness: 0.6 }), [0, 0, z0]);
  });
  g.name = 'pastèque';
  return g;
}
