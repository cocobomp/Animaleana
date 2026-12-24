// La pierre des rochers (src/game/models/rockFace.js) : sa greffe trouve sa place dans les codes de three, avec la neige.
import * as THREE from 'three';
import { expect, it } from 'vitest';

import { rockFace } from '../src/game/models/rockFace.js';
import { snowCap } from '../src/game/models/snowCap.js';

it('le rocher a sa pierre, puis la neige par-dessus', () => {
  const bare = rockFace(new THREE.MeshStandardMaterial());
  const snowy = snowCap(rockFace(new THREE.MeshStandardMaterial()), { threshold: 0.4 });
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const sh = { uniforms: {}, vertexShader, fragmentShader };
  snowy.onBeforeCompile(sh, null);
  expect(sh.vertexShader).toContain('vRockAt = (instanceMatrix');
  expect(sh.fragmentShader.indexOf('float moss')).toBeGreaterThan(sh.fragmentShader.indexOf('float rockNoise'));
  expect(sh.fragmentShader.indexOf('float snowK')).toBeGreaterThan(sh.fragmentShader.indexOf('float moss'));
  expect(snowy.customProgramCacheKey()).not.toBe(bare.customProgramCacheKey());
});
