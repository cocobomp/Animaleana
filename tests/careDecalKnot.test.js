import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { conformDecal, DECAL_GRID } from '../src/game/care/decalFit.js';
import { knotGeometry, knotMaterial } from '../src/game/care/maneKnot.js';

/** Un « corps » bombé : une sphère de rayon 1, touchée par des rayons comme le maillage figé d'une scène de soin. */
function sphereProxy() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  return {
    hitAll(ray) {
      rc.ray.copy(ray);
      return rc.intersectObject(mesh, false).map((h) => ({ point: h.point.clone(), distance: h.distance }));
    },
  };
}

describe('taches posées sur le poil (pansage)', () => {
  it('la carte épouse le corps bombé : aucun sommet dedans, aucun qui flotte', () => {
    const n = new THREE.Vector3(0, 0, 1);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, DECAL_GRID, DECAL_GRID));
    mesh.scale.set(0.5, 0.35, 1);
    mesh.position.set(0, 0, 1.006);
    mesh.lookAt(0, 0, 2);
    const moved = conformDecal(mesh, n, sphereProxy(), 1);
    expect(moved).toBe(mesh.geometry.attributes.position.count);
    mesh.updateMatrixWorld(true);
    const p = mesh.geometry.attributes.position;
    const w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const r = w.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).length();
      expect(r).toBeGreaterThan(1.0);
      expect(r).toBeLessThan(1.01);
    }
  });
});

describe('nœuds des crins (peigne du pansage)', () => {
  it('des brins colorés, debout dans le sens des crins, sans facettes tirées au hasard', () => {
    const geo = knotGeometry();
    expect(geo.attributes.color).toBeTruthy();
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new THREE.Vector3());
    // (plus haut que large : les crins pendent ; brins échappés vers le bas)
    expect(size.y).toBeGreaterThan(size.x);
    expect(geo.boundingBox.min.y).toBeLessThan(-1.2);
    expect(knotGeometry().attributes.position.count).toBe(geo.attributes.position.count);
  });

  it('la couleur des crins, relevée sur les crins presque noirs (pas une tache noire dans la crinière du frison)', () => {
    const cream = knotMaterial(0xf3e6c4);
    expect(cream.color.getHex()).toBe(new THREE.Color(0xf3e6c4).getHex());
    const black = knotMaterial(0x0a0a0a);
    expect(black.color.r).toBeGreaterThan(new THREE.Color(0x0a0a0a).r * 3);
    expect(black.vertexColors).toBe(true);
  });
});
