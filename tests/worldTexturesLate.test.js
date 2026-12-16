// Réseau lent : la ferme n'attend les photos du décor que WORLD_TEX_WAIT_MS ; elle s'ouvre avec le sol peint, puis le
// sol passe aux photos quand elles arrivent (World.refreshGroundPhotos), sans rien reconstruire d'autre.
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

const state = vi.hoisted(() => ({ loaded: false }));
vi.mock('../src/game/textureAssets.js', async (importOriginal) => {
  const THREE_ = await import('three');
  return { ...(await importOriginal()), sharedTexture: () => (state.loaded ? new THREE_.Texture() : null) };
});

const { WORLD_TEX_WAIT_MS } = await import('../src/game/textureAssets.js');
const { terrainMaterial } = await import('../src/game/terrainMaterial.js');
const { World } = await import('../src/game/World.js');

const mask = () => ({ texture: new THREE.DataTexture(new Uint8Array(4), 1, 1), rect: new THREE.Vector4(0, 0, 1, 1) });

describe('les photos du décor arrivent en retard', () => {
  it('la ferme ne les attend que quelques secondes', () => {
    expect(WORLD_TEX_WAIT_MS).toBeGreaterThan(0);
    expect(WORLD_TEX_WAIT_MS).toBeLessThanOrEqual(3000);
  });

  it('le sol peint passe aux photos dès qu\'elles sont là, une seule fois', () => {
    state.loaded = false;
    const look = { mask: mask(), leaves: 0, snow: 0 };
    const dirt = new THREE.Color(0x8a6a4a);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), terrainMaterial({ high: false, dirt, look }));
    const world = { ground: { mesh, high: false, dirt, look } };
    const painted = mesh.material;
    expect(painted.userData.photo).toBe(false);
    expect(World.prototype.refreshGroundPhotos.call(world)).toBe(false); // (toujours rien)
    expect(mesh.material).toBe(painted);
    state.loaded = true;
    expect(World.prototype.refreshGroundPhotos.call(world)).toBe(true);
    expect(mesh.material.userData.photo).toBe(true);
    expect(World.prototype.refreshGroundPhotos.call(world)).toBe(false); // (déjà en photos)
  });
});
