// Les programmes du décor demandés avant que les animaux soient construits (src/game/farmWarmup.js askShaders).
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import { askShaders } from '../src/game/farmWarmup.js';

const box = (name, z) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  Object.assign(mesh, { name });
  mesh.position.set(0, 0, z);
  return mesh;
};

function ask({ canTell, opening }) {
  const flush = vi.fn();
  const asked = [];
  const renderer = {
    extensions: { has: () => canTell },
    getContext: () => ({ flush }),
    compile: (object) => object.traverse((o) => o.isMesh && asked.push(o.name)),
  };
  const scene = new THREE.Scene();
  scene.add(box('devant', 5), box('derrière', -60));
  askShaders(renderer, scene, new THREE.PerspectiveCamera(), opening);
  expect(flush).toHaveBeenCalledTimes(1);
  return asked;
}

const opening = { view: { eye: new THREE.Vector3(), yaw: 0 } };

describe('askShaders', () => {
  it('demande ce qui est devant ; le reste aussi si le téléphone ne sait pas dire où il en est', () => {
    expect(ask({ canTell: true, opening })).toEqual(['devant']);
    expect(ask({ canTell: false, opening })).toEqual(['devant', 'derrière']);
  });

  it('demande tout sur un ordinateur', () => {
    expect(ask({ canTell: true })).toEqual(['devant', 'derrière']);
  });
});
