// La médaille du collier, gravée au nom de l'animal (src/game/models/nameMedal.js) : une image par médaille, libérée avec
// le collier ; le collier du magasin et celui que porte l'animal.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

let engraveWorn;
let engraveMedal;
let tackModel;
let written;

beforeAll(async () => {
  const ctx = new Proxy({}, {
    get: (_, k) => {
      if (k === 'measureText') return (s) => ({ width: s.length * 22 });
      if (k === 'fillText') return (s) => written.push(s);
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set: () => true,
  });
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }), addEventListener() {}, documentElement: {} };
  ({ engraveWorn, engraveMedal } = await import('../src/game/models/nameMedal.js'));
  ({ tackModel } = await import('../src/game/models/tackModels.js'));
}, 60000);

const medal = () => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.002, 14), new THREE.MeshStandardMaterial());
  m.userData.collarMedal = true;
  return m;
};
const isFreed = (material) => {
  let isGone = false;
  material.map.addEventListener('dispose', () => { isGone = true; });
  material.dispose();
  return isGone;
};

describe('la médaille gravée', () => {
  it('le nom est écrit, sur une matière à elle ; l’image part avec la matière', () => {
    written = [];
    const collar = tackModel('collar', 'red');
    const before = collar.children[1].material;
    const material = engraveMedal(collar, 'Rosie');
    expect(written).toContain('Rosie');
    expect(collar.children[1].material).toBe(material);
    expect(material).not.toBe(before);
    expect(material.userData.shared).toBeFalsy();
    expect(before.map).toBeFalsy();
    expect(isFreed(material)).toBe(true);
  });

  it('collier du chien : libérée avec lui ; du chat : la pièce liée au squelette', () => {
    written = [];
    const ring = new THREE.Group();
    ring.userData.dispose = [];
    const m = medal();
    ring.add(m);
    engraveWorn({ userData: { meshes: [ring] } }, 'Rosie');
    expect(ring.userData.dispose).toContain(m.material);
    const piece = medal();
    engraveWorn({ userData: { meshes: [new THREE.Group(), piece] } }, 'Minou');
    expect(piece.material.map).toBeTruthy();
    expect(written).toEqual(expect.arrayContaining(['Rosie', 'Minou']));
  });

  it('sans collier ou sans nom, rien ne change', () => {
    expect(engraveMedal(new THREE.Group(), 'Rosie')).toBe(null);
    const m = medal();
    const { material } = m;
    engraveWorn({ userData: { meshes: [m] } }, '');
    expect(m.material).toBe(material);
    expect(() => engraveWorn(null, 'Rosie')).not.toThrow();
  });
});
