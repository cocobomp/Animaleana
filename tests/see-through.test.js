// 🎥 Un mur ou un toit devant le personnage (src/game/seeThrough.js) : il s'efface en douceur, garde son ombre, et rien
// n'est refait à chaque image.
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { SeeThrough } from '../src/game/seeThrough.js';

const FRAME = 1 / 60;

/** Le personnage à l'origine, la caméra 7 m derrière lui, et ce qu'on pose dans le lieu. */
function scene(...meshes) {
  const group = new THREE.Group().add(...meshes);
  group.updateMatrixWorld(true);
  const camera = { position: new THREE.Vector3(0, 2.7, -7) };
  return { view: { camera, player: { position: new THREE.Vector3(), eyeHeight: 1.5 }, world: { group } }, see: new SeeThrough() };
}
function panel({ z = -3, size = 2, part = undefined, material = new THREE.MeshStandardMaterial() } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, 0.2), material);
  mesh.position.set(0, 1.5, z);
  mesh.castShadow = true;
  if (part !== undefined) mesh.userData.noOccluder = part;
  return mesh;
}
const run = (see, view, s) => { for (let i = 0; i < Math.round(s / FRAME); i++) see.frame(FRAME, view); };

describe('ce qui cache le personnage', () => {
  it('s\'efface en un quart de seconde, sans saut, et garde son ombre', () => {
    const wall = panel();
    const { see, view } = scene(wall);
    const solid = wall.material;
    const seen = [];
    for (let i = 0; i < 30; i++) {
      see.frame(FRAME, view);
      seen.push(wall.material === solid ? 1 : wall.material.opacity);
      expect(wall.castShadow).toBe(true);
    }
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i] - seen[i - 1])).toBeLessThan(0.08);
    expect(seen.at(-1)).toBeCloseTo(0.18, 2);
    expect(see.faded.has(wall)).toBe(true);
  });

  it('redevient plein quand plus rien ne gêne, avec sa matière d\'origine', () => {
    const wall = panel();
    const { see, view } = scene(wall);
    const solid = wall.material;
    run(see, view, 1);
    view.player.position.set(30, 0, 0);
    view.camera.position.set(30, 2.7, -7);
    run(see, view, 0.1);
    expect(wall.material).not.toBe(solid);
    run(see, view, 1);
    expect(wall.material).toBe(solid);
    expect(see.faded.size).toBe(0);
  });

  it('un toit s\'efface en entier ; un lot de décor de tout le lieu, jamais', () => {
    const [roof, ridge] = [panel({ part: false }), panel({ part: false, z: 20 })];
    const batch = panel({ size: 30 });
    const { see, view } = scene(roof, ridge, batch);
    run(see, view, 1);
    expect([roof, ridge].map((o) => see.faded.has(o))).toEqual([true, true]);
    expect(see.faded.has(batch)).toBe(false);
  });
});

describe('ce que ça coûte', () => {
  it('dix regards par seconde au plus, et une seule matière par objet', () => {
    const material = new THREE.MeshStandardMaterial();
    const copied = vi.spyOn(material, 'clone');
    const { see, view } = scene(panel({ material }));
    const looks = vi.spyOn(see.ray, 'intersectObjects');
    run(see, view, 3);
    expect(looks.mock.calls.length).toBeLessThanOrEqual(31);
    expect(copied).toHaveBeenCalledTimes(1);
  });

  it('rien ne gêne : aucune matière n\'est touchée', () => {
    const material = new THREE.MeshStandardMaterial();
    const copied = vi.spyOn(material, 'clone');
    const { see, view } = scene(panel({ material, z: 4 }));
    run(see, view, 1);
    expect(copied).not.toHaveBeenCalled();
  });

  it('par ses yeux ou en photo : tout redevient plein aussitôt', () => {
    const wall = panel();
    const { see, view } = scene(wall);
    const solid = wall.material;
    run(see, view, 1);
    see.frame(FRAME, { ...view, isOn: false });
    expect(wall.material).toBe(solid);
  });
});

describe('avant une balade', () => {
  it('les murs au bord du chemin sont préparés, pas les autres, et rien ne se voit', () => {
    const [near, far] = [panel(), panel({ z: 60 })];
    const solid = near.material;
    const compiled = [];
    const { see, view } = scene(near, far);
    const renderer = { compile: (o) => compiled.push([o, o.material.transparent]) };
    see.plan({ ...view, renderer }, [{ x: 0, z: 0 }, { x: 0, z: 10 }]).forEach((work) => work());
    expect(compiled).toEqual([[near, true]]);
    expect(near.material).toBe(solid);
    run(see, view, 1);
    expect(near.material).toBe(near.userData.fadeMat); // (la même matière sert ensuite)
  });
});
