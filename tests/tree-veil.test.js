// 🌳 L'arbre qui cache le personnage s'efface (src/game/models/treeVeil.js, grove.js) : en douceur, par la trame de ses
// fondus, sans dessin en plus, et il revient quand il ne gêne plus.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { Grove } from '../src/game/models/grove.js';

const FRAME = 16;
const CODE = 8; // (treeFade.js : le fondu voyage au-dessus de la teinte, dans le rouge de l'instance)
const PERSON = new THREE.Vector3(0, 1.3, 0);
const WIDE = 0.15;

/** Un bouleau (son fût est nu jusqu'à 3 m) au point (x, z), et la caméra à 7 m derrière le personnage, qui le regarde. */
function scene(x, z, camera = [0, 2.8, 7]) {
  const grove = new Grove({ season: 'summer', capped: true });
  grove.plant('bocage', [{ x, y: 0, z, s: 1, r: 1 }], { birch: 1 });
  grove.grow();
  const eye = new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 500);
  eye.position.set(...camera);
  eye.lookAt(PERSON);
  eye.updateMatrixWorld();
  const near = grove.group.children.filter((m) => m.castShadow);
  let now = 1000;
  return {
    near,
    eye,
    /** Passe ms millisecondes ; rend la part montrée de l'arbre (1 : entier). */
    pass(ms, subject = { at: PERSON, wide: WIDE }) {
      for (let t = 0; t < ms; t += FRAME) grove.frame(eye, now += FRAME, subject);
      const code = Math.floor(near[0].instanceColor.getX(0) / CODE);
      return code ? (code - 16) / 16 : 1;
    },
  };
}

describe('🌳 l\'arbre devant le personnage', () => {
  it('son fût passe entre la caméra et elle : il s\'efface en un quart de seconde, puis revient', () => {
    const { pass, near } = scene(0, 3.5);
    pass(FRAME, null); // (arrivée : la vue vient de se poser)
    const half = pass(130);
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.8);
    expect(pass(200)).toBeCloseTo(0.2, 1);
    expect(near.every((m) => m.visible && m.count === 1)).toBe(true); // (ni retiré, ni dessiné deux fois)
    pass(130, null);
    expect(pass(200, null)).toBe(1);
  });

  it('un fût à côté du chemin du regard, ou juste derrière elle, reste entier', () => {
    expect(scene(2.6, 3.5).pass(600)).toBe(1);
    expect(scene(0, -1.5).pass(600)).toBe(1);
    expect(scene(0.9, 0.2).pass(600)).toBe(1);
  });

  it('la caméra dans ses branches : il s\'efface', () => {
    expect(scene(1.6, 7, [0, 6, 7]).pass(600)).toBeCloseTo(0.2, 1);
    expect(scene(1.6, 7).pass(600)).toBe(1); // (sous les branches, à côté du fût : on le voit)
  });

  it('au premier regard (arrivée dans un lieu), déjà effacé : aucun arbre plein devant l\'image', () => {
    const { eye, pass } = scene(40, 3.5, [40, 2.8, 7]);
    const at = new THREE.Vector3(40, 1.3, 0);
    eye.lookAt(at);
    eye.updateMatrixWorld();
    expect(pass(FRAME, { at, wide: WIDE })).toBeCloseTo(0.2, 1);
  });

  it('une fois effacé, plus rien ne repart vers la carte graphique', () => {
    const { pass, near } = scene(0, 3.5);
    pass(600);
    const sent = near.map((m) => m.instanceColor.version);
    pass(600);
    expect(near.map((m) => m.instanceColor.version)).toEqual(sent);
  });

  it('un grand sujet (à cheval) a besoin de plus de place autour de lui', () => {
    const at = PERSON;
    const beside = [0.9, 2.2];
    expect(scene(...beside).pass(600, { at, wide: WIDE })).toBe(1);
    expect(scene(...beside).pass(600, { at, wide: 1.2 })).toBeCloseTo(0.2, 1);
  });
});
