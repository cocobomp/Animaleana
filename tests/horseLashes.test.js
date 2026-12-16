// Cils du cheval réaliste (horseLashes.js) : posés sur la marge de la paupière supérieure, liés au squelette.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { lashGeometry, LASH } from '../src/game/models/horseLashes.js';

/** Un œil (sphère, axe du regard vers +x) sous une paupière (demi-coque du pelage au-dessus, rayon 1,1 r). */
function fakeHead(r = 0.02) {
  const eye = new THREE.SphereGeometry(r, 12, 8).translate(0.08, 1.5, 0.7);
  const n = eye.attributes.position.count;
  const axis = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) axis.set([1, 0, 0], i * 3);
  eye.setAttribute('eyeAxis', new THREE.BufferAttribute(axis, 3));
  const coat = new THREE.SphereGeometry(r * 1.1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.08, 1.5, 0.7);
  const m = coat.attributes.position.count;
  coat.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(m * 4).fill(3), 4));
  coat.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(m * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  return { eye, coat, r };
}

describe('cils du cheval réaliste', () => {
  it('une frange au-dessus de l’œil, devant le globe, qui suit l’os de la paupière', () => {
    const { eye, coat, r } = fakeHead();
    const g = lashGeometry(coat, eye);
    expect(g).toBeTruthy();
    const pos = g.attributes.position;
    let above = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 1.5) above++;
    expect(above / pos.count).toBeGreaterThan(0.8);
    g.computeBoundingBox();
    expect(g.boundingBox.max.x).toBeGreaterThan(0.08 + r * 0.5); // (devant le globe, vers le regard : des cils courts et fins)
    expect(g.boundingBox.max.x - g.boundingBox.min.x).toBeLessThan(r * (1.2 + LASH.len));
    expect([...g.attributes.skinIndex.array].every((v) => v === 3)).toBe(true);
    expect(g.userData.shared).toBe(true);
  });

  it('pas de cils sans paupière trouvée', () => {
    const { eye } = fakeHead();
    const far = new THREE.SphereGeometry(0.02, 8, 6).translate(1, 0, 0);
    const m = far.attributes.position.count;
    far.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(m * 4), 4));
    far.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(m * 4), 4));
    expect(lashGeometry(far, eye)).toBeNull();
  });
});
