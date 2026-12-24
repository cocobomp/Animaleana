// Battement de paupières (eyeBlink.js) : bref, irrégulier, et peint par le shader sur le globe.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { BLINK_TIME, blinkEyes, giveLid, lidShut } from '../src/game/models/eyeBlink.js';

const globes = () => new THREE.SphereGeometry(0.02, 12, 8).translate(0.1, 1.3, 0.9);

/** Bête d'essai dont les yeux ont une paupière. */
function beast(more = {}) {
  const root = new THREE.Group();
  const geo = globes();
  const mat = giveLid(new THREE.MeshStandardMaterial(), { coat: 0xffffff, geo });
  root.add(new THREE.Mesh(geo, mat));
  return { model: { root }, stage: 'adult', shut: () => mat.userData.lid.eyeShut.value, mat, ...more };
}

describe('battement de paupières', () => {
  it('se ferme et se rouvre sans saut, en un quart de seconde', () => {
    expect(BLINK_TIME).toBeLessThan(0.3);
    expect(lidShut(-1)).toBe(0);
    expect(lidShut(0)).toBe(0);
    expect(lidShut(0.09)).toBe(1);
    expect(lidShut(BLINK_TIME)).toBe(0);
    for (let t = 0; t < BLINK_TIME; t += 0.001) expect(Math.abs(lidShut(t + 0.001) - lidShut(t))).toBeLessThan(0.03);
  });

  it('bat de temps en temps, jamais à intervalle fixe', () => {
    const e = beast();
    const starts = [];
    let wasShut = false;
    for (let t = 0; t < 120; t += 1 / 60) {
      blinkEyes(e, 1 / 60);
      const isShut = e.shut() > 0.5;
      if (isShut && !wasShut) starts.push(t);
      wasShut = isShut;
    }
    expect(starts.length).toBeGreaterThan(15);
    expect(starts.length).toBeLessThan(60);
    const gaps = starts.slice(1).map((t, i) => t - starts[i]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(1.5);
  });

  it('dort les yeux fermés, et laisse les petits et les bêtes sans paupière tranquilles', () => {
    const asleep = beast({ sleeping: true });
    blinkEyes(asleep, 1 / 60);
    expect(asleep.shut()).toBe(1);
    const baby = beast({ stage: 'baby', sleeping: true });
    blinkEyes(baby, 1 / 60);
    expect(baby.shut()).toBe(0);
    const cat = { model: { root: new THREE.Group() } };
    blinkEyes(cat, 1 / 60);
    expect(cat.model.lid).toBeNull();
  });

  it('garde les retouches du matériau et peint la paupière après elles', () => {
    const mat = new THREE.MeshStandardMaterial();
    mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n// iris'); };
    mat.customProgramCacheKey = () => 'iris';
    giveLid(mat, { coat: 0x000000, geo: globes(), mask: 'eGlobe' });
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(sh);
    expect(mat.customProgramCacheKey()).toContain('iris');
    expect(sh.fragmentShader.indexOf('// iris')).toBeLessThan(sh.fragmentShader.indexOf('float lidOn'));
    expect(sh.fragmentShader.indexOf('float lidOn')).toBeLessThan(sh.fragmentShader.indexOf('mix(outgoingLight, totalDiffuse, lidOn)'));
    expect(sh.fragmentShader).toContain('* eGlobe;');
    expect(sh.uniforms.eyeSpan.value.x).toBeCloseTo(1.3, 3);
    expect(sh.uniforms.eyeSpan.value.y).toBeCloseTo(0.02, 3);
  });
});
