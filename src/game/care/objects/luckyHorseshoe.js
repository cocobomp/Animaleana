// Un fer porte-bonheur : usé, rouillé, cloué au mur, les branches en haut.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { horseshoeModel } from '../tackProps.js';
import { assembled } from './assembled.js';
import { forgedIron, nail } from './wallNail.js';

const SIZE = 0.074;
const HOLES = [[0.62, 0.52], [0.28, 0.72], [-0.1, 0.78], [0.62, -0.52], [0.28, -0.72], [-0.1, -0.78]].map(([x, y]) => ({ x, y }));

const rustTexture = () => canvasTex(128, 128, (c, w, h) => {
  const r = rng(81);
  c.fillStyle = '#6f5a4a';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    c.fillStyle = [`rgba(142,82,44,${r() * 0.5})`, `rgba(58,50,46,${r() * 0.5})`, `rgba(150,140,130,${r() * 0.3})`][Math.floor(r() * 3)];
    c.beginPath();
    c.arc(r() * w, r() * h, 0.8 + r() * 4, 0, Math.PI * 2);
    c.fill();
  }
}, { key: 'fer-rouillé' });

export function luckyHorseshoe(keep) {
  const { group: shoe } = horseshoeModel(keep, HOLES);
  const rust = keep(rustTexture());
  shoe.traverse((o) => {
    if (o.isMesh) Object.assign(o.material, { map: rust, roughness: 0.82, metalness: 0.35 });
  });
  shoe.scale.setScalar(SIZE);
  shoe.rotation.z = -Math.PI / 2;
  shoe.position.set(0, 0.082, 0.004);
  const g = assembled(keep, (b) => {
    const iron = forgedIron(keep);
    for (const s of [-1, 1]) nail(b, iron, [s * 0.0555, 0.1], 0.016);
  });
  g.add(shoe);
  return g;
}
