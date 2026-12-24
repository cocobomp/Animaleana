// Un petit crabe qui marche de côté, s'arrête, repart : sa carapace tachetée et dentelée, ses pinces, ses huit pattes pliées.

import * as THREE from 'three';

import { canvasTex, rng } from '../textures.js';
import { assembled } from './assembled.js';
import { taper, tendril } from './tendril.js';

const SHELL = { x: 0.043, y: 0.0175, z: 0.031 };
const WALK = { cycle: 6, go: 1.6, back: 3, span: 0.24 };

const shellTexture = () => canvasTex(128, 128, (c, w, h) => {
  const r = rng(19);
  const tone = c.createLinearGradient(0, 0, 0, h);
  tone.addColorStop(0, '#a4472a');
  tone.addColorStop(0.55, '#b85a34');
  tone.addColorStop(1, '#e0b48c');
  c.fillStyle = tone;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    c.fillStyle = r() < 0.6 ? `rgba(70,24,12,${r() * 0.45})` : `rgba(250,200,150,${r() * 0.4})`;
    c.beginPath();
    c.arc(r() * w, r() * h * 0.7, 0.5 + r() * 2.6, 0, Math.PI * 2);
    c.fill();
  }
}, { key: 'crabe' });

/** La carapace : un ovale large, plus étroit derrière, le dos bosselé, cinq dents de chaque côté devant. */
function carapace() {
  const geo = new THREE.SphereGeometry(1, 40, 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const rim = 1 - Math.abs(y);
    const teeth = z > 0 && Math.abs(Math.cos(a)) > 0.35 ? 0.06 * Math.max(0, Math.cos(a * 20)) * rim ** 3 : 0;
    const narrow = z < 0 ? 1 + z * 0.24 : 1;
    const bumps = y > 0 ? 0.06 * Math.sin(x * 6) * Math.cos(z * 7) : 0;
    p.setXYZ(i, x * (1 + teeth) * narrow * SHELL.x, (y > 0 ? y ** 0.8 : y * 0.7) * (1 + bumps) * SHELL.y, z * (1 + teeth) * SHELL.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Une pince du côté s : le bras, la main renflée, ses deux doigts. */
function claw(b, shell, tip, s) {
  b.add(tendril([[s * 0.03, 0.024, 0.016], [s * 0.05, 0.029, 0.024], [s * 0.049, 0.027, 0.04]], taper(0.0058, 0.0066), { segs: 7, sides: 8 }), shell);
  b.add(new THREE.SphereGeometry(0.0105, 14, 10), shell, [s * 0.042, 0.027, 0.047], [0, -s * 0.5, 0], [0.95, 0.75, 1.35]);
  for (const [out, bend] of [[0.007, 0.004], [-0.005, -0.004]]) {
    const at = (dx, z) => [s * (0.037 + dx), 0.027, z];
    b.add(tendril([at(out, 0.054), at(out + bend, 0.063), at(out * 0.2, 0.072)], taper(0.0046, 0.0008), { segs: 6, sides: 7 }), tip);
  }
}

export function crab(keep) {
  const shell = keep(new THREE.MeshStandardMaterial({ map: keep(shellTexture()), roughness: 0.45 }));
  const tip = keep(new THREE.MeshStandardMaterial({ color: 0x4e2a22, roughness: 0.4 }));
  const eye = keep(new THREE.MeshStandardMaterial({ color: 0x120e0c, roughness: 0.15 }));
  const body = assembled(keep, (b) => {
    b.add(carapace(), shell, [0, 0.027, 0]);
    for (const s of [-1, 1]) {
      claw(b, shell, tip, s);
      b.add(tendril([[s * 0.012, 0.033, 0.026], [s * 0.0135, 0.041, 0.03]], () => 0.0019, { segs: 2, sides: 6 }), shell);
      b.add(new THREE.SphereGeometry(0.0033, 10, 8), eye, [s * 0.0137, 0.0425, 0.0303]);
      for (let i = 0; i < 4; i++) {
        const z = 0.012 - i * 0.0115;
        const reach = 0.077 - Math.abs(i - 1) * 0.005;
        b.add(tendril([[s * 0.034, 0.022, z], [s * 0.055, 0.037, z * 1.6], [s * (reach - 0.006), 0.018, z * 2.1], [s * reach, 0.0005, z * 2.4]], taper(0.0045, 0.0007), { segs: 10, sides: 6 }), shell);
      }
    }
  });
  const g = new THREE.Group();
  g.add(body);
  let t = Math.random() * WALK.cycle;
  g.userData.step = (dt) => {
    t += dt;
    const k = t % WALK.cycle;
    const isWalking = k < WALK.go || (k > WALK.back && k < WALK.back + WALK.go);
    const along = k < WALK.back ? Math.min(1, k / WALK.go) : Math.max(0, 1 - (k - WALK.back) / WALK.go);
    body.position.x = (along - 0.5) * WALK.span;
    body.position.y = isWalking ? Math.abs(Math.sin(t * 18)) * 0.003 : 0;
    body.rotation.z = isWalking ? Math.sin(t * 18) * 0.05 : 0;
  };
  return g;
}
