// 🌲 Le sol foulé d'une balade (src/game/trail/tread.js) : tout redevient comme avant à la fin.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { snowMap } from '../src/game/groundSnow.js';
import { drawnGround } from '../src/game/trail/drawnGround.js';
import { tread } from '../src/game/trail/tread.js';

describe('le sol d\'une balade', () => {
  it('se foule, puis s\'efface', () => {
    const { data } = snowMap().image;
    const before = Uint8Array.from(data);
    const back = tread([{ x: 10, z: 5 }, { x: 10.4, z: 6 }, { x: 159.9, z: 0 }], 0.8);
    const changed = data.reduce((n, v, i) => n + (v !== before[i] ? 1 : 0), 0);
    expect(changed).toBeGreaterThan(3);
    back();
    expect(Uint8Array.from(data)).toEqual(before);
  });

  it('se lit sur le terrain dessiné, triangle par triangle', () => {
    const geometry = new THREE.PlaneGeometry(20, 20, 8, 8).rotateX(-Math.PI / 2);
    const { position } = geometry.attributes;
    const height = (x, z) => Math.sin(x) * 0.5 + z * 0.1;
    for (let i = 0; i < position.count; i++) position.setY(i, height(position.getX(i), position.getZ(i)));
    const mesh = new THREE.Mesh(geometry);
    mesh.updateMatrixWorld();
    const ground = drawnGround({ ground: { mesh }, heightAt: () => 99 });
    const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    for (const [x, z] of [[0.3, 0.4], [-7.1, 3.3], [4.9, -8.2], [2.4, 2.6]]) {
      down.ray.origin.set(x, 50, z);
      expect(ground(x, z)).toBeCloseTo(down.intersectObject(mesh)[0].point.y, 5);
    }
    expect(drawnGround({ heightAt: () => 3 })(0, 0)).toBe(3); // (sans terrain dessiné : la courbe)
  });
});
