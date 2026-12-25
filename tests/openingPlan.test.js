// Ce que la ferme prépare avant de s'ouvrir, et ce qui attend (src/game/openingPlan.js).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { planOpening } from '../src/game/openingPlan.js';

const VIEW = { eye: { x: 0, z: 0 }, yaw: 0 }; // (elle regarde vers +z)
const lit = () => new THREE.MeshStandardMaterial();

function mesh(name, z, material = lit()) {
  const m = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), material), { name });
  m.position.z = z;
  return m;
}
const names = (scene) => Object.fromEntries(Object.entries(planOpening(scene, VIEW)).map(([k, list]) => [k, list.map((o) => o.name)]));

describe('planOpening', () => {
  it('devant ou tout près : tout de suite ; loin derrière : à part ; caché : plus tard', () => {
    const room = new THREE.Group().add(mesh('lit', 5));
    room.visible = false;
    const scene = new THREE.Scene().add(mesh('devant', 60), mesh('près', -8), mesh('derrière', -40), room);
    expect(names(scene)).toEqual({ now: ['devant', 'près'], aside: ['derrière'], hidden: ['lit'] });
  });

  it('une bête est prête en entier, même derrière elle, avec ses corps de rechange', () => {
    const horse = new THREE.Group().add(mesh('robe', -40), Object.assign(mesh('robe de loin', -40), { visible: false }));
    horse.userData.entity = {};
    expect(names(new THREE.Scene().add(horse))).toEqual({ now: ['robe', 'robe de loin'], aside: [], hidden: [] });
  });

  it('dans une pièce cachée, le vendeur attend avec le reste', () => {
    const seller = Object.assign(new THREE.Group(), { name: 'avatarBody' }).add(mesh('vendeur', -40));
    const room = Object.assign(new THREE.Group(), { visible: false }).add(seller);
    expect(names(new THREE.Scene().add(room)).hidden).toEqual(['vendeur']);
  });

  it('une matière déjà vue est prête pour tous ses objets ; un petit programme n\'attend jamais', () => {
    const wood = lit();
    const ring = Object.assign(mesh('cercle', 3, new THREE.MeshBasicMaterial()), { visible: false });
    const scene = new THREE.Scene().add(mesh('barrière', 5, wood), mesh('barrière du fond', -60, wood), ring);
    expect(names(scene)).toEqual({ now: ['barrière', 'cercle', 'barrière du fond'], aside: [], hidden: [] });
  });

  it('un grand décor qui déborde dans la vue n\'est pas derrière elle', () => {
    const barn = mesh('grange', -20);
    barn.scale.setScalar(30);
    expect(names(new THREE.Scene().add(barn)).now).toEqual(['grange']);
  });
});
