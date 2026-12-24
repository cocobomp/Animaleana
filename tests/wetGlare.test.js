// Sol mouillé (src/game/wetGlare.js) : il renvoie le ciel sans virer au blanc.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

let calmWetGlare;
let terrainMaterial;
beforeAll(async () => {
  fakeDocument();
  ({ calmWetGlare } = await import('../src/game/wetGlare.js'));
  ({ terrainMaterial } = await import('../src/game/terrainMaterial.js'));
});

const standard = () => ({
  uniforms: {},
  vertexShader: THREE.ShaderLib.standard.vertexShader,
  fragmentShader: THREE.ShaderLib.standard.fragmentShader,
});

describe('reflets du sol mouillé', () => {
  it('freine les reflets du ciel et du soleil après tout le calcul des lumières', () => {
    const shader = standard();
    calmWetGlare(shader, 'gPool');
    const at = shader.fragmentShader.indexOf('float wetKept');
    expect(at).toBeGreaterThan(shader.fragmentShader.indexOf('#include <lights_fragment_end>'));
    expect(shader.fragmentShader).toContain('gPool), gWet)');
    expect(shader.fragmentShader).toContain('reflectedLight.indirectSpecular *= wetKept;');
    expect(shader.fragmentShader).toContain('reflectedLight.directSpecular *= wetKept;');
  });

  it('sous la pluie seulement, un reflet ne dépasse jamais la clarté d\'un ciel couvert (plus de flaques blanches)', () => {
    const shader = standard();
    calmWetGlare(shader, 'aPool');
    const [, brightest] = /mix\(1\.0, (0\.\d+) \* \(1\.0 - exp\(-wetLight \/ \1\)\) \/ wetLight, gWet\)/.exec(shader.fragmentShader);
    expect(Number(brightest)).toBeLessThan(0.25);
  });

  it('le sol de la ferme le reçoit, même sans ses photos', () => {
    const shader = standard();
    terrainMaterial({ high: false, dirt: new THREE.Color(0x8a6f4d), look: null }).onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('uniform float gWet;');
    expect(shader.fragmentShader).toContain('float wetKept');
  });
});
