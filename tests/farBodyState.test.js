// Quand une robe de loin est-elle à refaire ? (src/game/models/farBodyState.js) Dès que l'œil verrait la différence, et
// seulement alors : ni le souffle, ni la lumière du ciel n'y comptent.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { CoatState } from '../src/game/models/farBodyState.js';

const setup = () => {
  const uniforms = {
    hDirt: { value: 0 }, hTint: { value: new THREE.Color(0.5, 0.4, 0.3) }, cSpot: { value: [new THREE.Vector4(0, 0, 0, 0.1), new THREE.Vector4()] },
    hMap: { value: new THREE.Texture() }, hLegMud: { value: null }, cBreath: { value: 0 }, hRim: { value: new THREE.Color() }, roughness: { value: 1 },
  };
  const state = new CoatState(uniforms);
  return { uniforms, state };
};

describe('l\'état d\'une robe', () => {
  it('est à cuire tant qu\'il ne l\'a jamais été, puis tranquille', () => {
    const { state } = setup();
    expect(state.hasMoved()).toBe(true);
    state.take();
    expect(state.hasMoved()).toBe(false);
  });

  it('suit la boue, la teinte, une tache déplacée, une image changée, une robe mise', () => {
    const changes = [
      (u) => { u.hDirt.value = 0.2; },
      (u) => { u.hTint.value.setRGB(0.6, 0.4, 0.3); },
      (u) => { u.cSpot.value[0].x = 0.05; },
      (u) => { u.cSpot.value.push(new THREE.Vector4()); },
      (u) => { u.hMap.value = new THREE.Texture(); },
      (u) => { u.hMap.value.needsUpdate = true; },
      (u) => { u.hLegMud.value = new THREE.Vector4(1, 0, 0, 0); },
    ];
    for (const change of changes) {
      const { uniforms, state } = setup();
      state.take();
      change(uniforms);
      expect(state.hasMoved(), String(change)).toBe(true);
      state.take();
      expect(state.hasMoved(), String(change)).toBe(false);
    }
  });

  it('ne bouge ni pour un souffle, ni pour la lumière du ciel, ni pour un écart que l\'œil ne voit pas', () => {
    const { uniforms, state } = setup();
    state.take();
    uniforms.cBreath.value = 1;
    uniforms.hRim.value.setRGB(1, 1, 1);
    uniforms.roughness.value = 0.2;
    uniforms.hDirt.value = 0.02;
    uniforms.hTint.value.r += 0.005;
    expect(state.hasMoved()).toBe(false);
  });

  it('de petits écarts finissent par compter : ils se mesurent depuis la dernière cuisson', () => {
    const { uniforms, state } = setup();
    state.take();
    let steps = 0;
    while (!state.hasMoved()) {
      uniforms.hDirt.value += 0.01;
      steps++;
    }
    expect(steps).toBeGreaterThan(2);
    expect(steps).toBeLessThan(6);
  });
});
