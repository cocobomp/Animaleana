import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { GEAR } from '../src/sim/gear.js';
import { CLASSIC_GEAR } from '../src/sim/classicGear.js';
import { WESTERN_GEAR } from '../src/sim/westernGear.js';
import { helmetModel, tackModel, tackMount } from '../src/game/models/tackModels.js';

// (les toiles des matières : vides ici)
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null }) };

const boxOf = (o) => new THREE.Box3().setFromObject(o);

describe('les modèles posés du western et des nouveautés', () => {
  const ids = Object.keys({ ...WESTERN_GEAR, ...CLASSIC_GEAR });

  it.each(ids)('%s : un vrai modèle dans chaque couleur, à la bonne place', (id) => {
    for (const color of GEAR[id].colors) {
      const g = tackModel(id, color, { lite: true });
      const box = boxOf(g);
      const size = box.getSize(new THREE.Vector3());
      expect(g.children.length, `${id} ${color}`).toBeGreaterThan(0);
      expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(0.1);
      expect(Math.max(size.x, size.y, size.z)).toBeLessThan(1.4);
      // (pendu sous son crochet, posé sur l'étagère)
      if (tackMount(id) === 'hook') expect(box.max.y).toBeLessThan(0.08);
      if (tackMount(id) === 'shelf' && GEAR[id].type !== 'helmet') expect(box.min.y).toBeGreaterThan(-0.02);
    }
  });

  it('les chapeaux n\'ont pas de jugulaire, le casque western en a une', () => {
    expect(helmetModel('hatFelt', 'sand').userData.noStraps).toBe(true);
    expect(helmetModel('hatStraw', 'straw').userData.noStraps).toBe(true);
    const helmet = helmetModel('helmetWestern', 'tan');
    expect(helmet.userData.noStraps).toBeFalsy();
    expect(helmet.userData.harness).toHaveLength(2);
  });
});
