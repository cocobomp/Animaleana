// Une petite souris grise qui trottine, s'arrête, renifle et repart dans l'autre sens. ~0,07 m, sans la queue.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { taper, tendril } from './tendril.js';

const RUN = { cycle: 7, back: 3.5, time: 0.6 };

/** Le pelage : gris-brun sur le dos, le ventre plus clair (l'image fait le tour du corps). */
const furTexture = () => canvasTex(128, 128, (c, w, h) => {
  const r = rng(141);
  c.fillStyle = '#7d7268';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 4200; i++) {
    c.strokeStyle = r() < 0.55 ? `rgba(48,40,34,${r() * 0.5})` : `rgba(190,176,158,${r() * 0.45})`;
    c.lineWidth = 0.8;
    const [x, y] = [r() * w, r() * h];
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - 4 - r() * 4, y + (r() - 0.5) * 2);
    c.stroke();
  }
}, { key: 'poil-souris' });

/** Le museau, la tête, l'épaule, la croupe ronde. */
const bodyRadius = (k) => 0.0238 * Math.max(0.05, Math.sin(Math.PI * Math.min(1, 0.02 + k * 0.97)) ** 0.62 * (0.5 + 0.62 * k));

/** Une oreille : une coupelle mince. */
const ear = () => new THREE.SphereGeometry(0.0088, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).translate(0, -0.0062, 0);

export function mouse(keep) {
  const fur = keep(new THREE.MeshStandardMaterial({ map: keep(furTexture()), roughness: 0.98 }));
  const pink = keep(new THREE.MeshStandardMaterial({ color: 0xc79084, roughness: 0.72, side: THREE.DoubleSide }));
  const eye = keep(new THREE.MeshStandardMaterial({ color: 0x0d0a09, roughness: 0.12 }));
  const body = assembled(keep, (b) => {
    b.add(tendril([[0.05, 0.0135, 0], [0.034, 0.019, 0], [0.012, 0.021, 0], [-0.012, 0.0215, 0], [-0.03, 0.016, 0]], bodyRadius, { segs: 24, sides: 16 }), fur);
    b.add(new THREE.SphereGeometry(0.0021, 8, 6), pink, [0.0512, 0.0142, 0]);
    for (const s of [-1, 1]) {
      b.add(ear(), pink, [0.0245, 0.0365, s * 0.0092], [s * 0.45, 0, -0.95]);
      b.add(new THREE.SphereGeometry(0.0024, 10, 8), eye, [0.0372, 0.0238, s * 0.0082]);
      for (const x of [0.02, -0.016]) b.add(new THREE.SphereGeometry(0.0042, 8, 6), pink, [x + 0.003, 0.0022, s * 0.0092], null, [1.7, 0.5, 0.8]);
    }
    b.add(tendril([[-0.028, 0.0115, 0], [-0.046, 0.0045, 0.004], [-0.066, 0.0026, -0.006], [-0.086, 0.0022, 0.004]], taper(0.0023, 0.0006), { segs: 14, sides: 6 }), pink);
  }, { shadow: false });
  const g = new THREE.Group();
  g.add(body);
  let t = Math.random() * RUN.cycle;
  g.userData.step = (dt) => {
    t += dt;
    const k = t % RUN.cycle;
    const range = g.userData.range ?? 0.06;
    const isRunning = k < RUN.time || (k > RUN.back && k < RUN.back + RUN.time);
    const along = k < RUN.back ? Math.min(1, k / RUN.time) : Math.max(0, 1 - (k - RUN.back) / RUN.time);
    body.position.x = (along - 0.5) * 2 * range;
    body.position.y = isRunning ? Math.abs(Math.sin(t * 30)) * 0.003 : 0;
    body.rotation.y = k < RUN.back ? 0 : Math.PI;
    body.rotation.z = isRunning ? 0 : 0.035 + Math.sin(t * 9) * 0.02;
  };
  return g;
}
