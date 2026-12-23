// Le décor des intérieurs : robes cuites (coatBake.js), couchages, ensembles peints, décor de soin fusionné, refuge et
// clinique où l'on voit l'essentiel en entrant.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

const any = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
  set: () => true,
});
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => any }) };

let bake;
let pets;
let care;
let shop;
let fuse;
beforeAll(async () => {
  bake = await import('../src/game/coatBake.js');
  pets = await import('../src/game/models/petFurniture.js');
  care = await import('../src/game/models/careInteriors.js');
  shop = await import('../src/game/models/shopInteriors.js');
  fuse = await import('../src/game/care/fuseStill.js');
});

describe('la robe cuite', () => {
  it('donne à chaque triangle sa case, sans chevauchement, et lit à l\'intérieur de ce qu\'elle peint', () => {
    const { geo, size } = bake.atlasGeometry(new THREE.IcosahedronGeometry(1, 2));
    const at = geo.attributes.bakeAt;
    const uv = geo.attributes.bakeUv;
    const area = (a, i) => (a.getX(i + 1) - a.getX(i)) * (a.getY(i + 2) - a.getY(i)) - (a.getX(i + 2) - a.getX(i)) * (a.getY(i + 1) - a.getY(i));
    const seen = new Set();
    for (let i = 0; i < at.count; i += 3) {
      expect(area(at, i)).toBeGreaterThan(0); // (tous dans le même sens : le relief ne s'inverse pas)
      expect(area(uv, i)).toBeGreaterThan(0);
      expect(area(uv, i)).toBeLessThan(area(at, i));
      const mid = [0, 1].map((k) => Math.round(((at.array[i * 2 + k] + at.array[i * 2 + 2 + k] + at.array[i * 2 + 4 + k]) / 3) * size));
      expect(seen.has(mid.join())).toBe(false);
      seen.add(mid.join());
      for (let k = 0; k < 3; k++) for (const v of [at.getX(i + k), at.getY(i + k)]) expect(v >= 0 && v <= 1).toBe(true);
    }
  });

  it('sans carte graphique capable, l\'animal garde sa robe et reste visible', () => {
    const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const holder = new THREE.Group();
    const { material } = mesh;
    bake.bakeCoat({ renderer: {}, scene: null, camera: null }, { coatMesh: mesh }, holder)();
    expect(mesh.material).toBe(material);
    expect(holder.visible).toBe(true);
  });
});

describe('les couchages', () => {
  it('le coussin est dans le panier, et l\'animal se couche dessus', () => {
    const g = new THREE.Group();
    const { rims, cushions } = pets.petBeds(g, [{ at: [2, 0.14, -1], scale: 1.1 }]);
    const [rim, pad] = [rims, cushions].map((m) => new THREE.Box3().setFromObject(m));
    for (const k of ['x', 'z']) {
      expect(pad.min[k]).toBeGreaterThan(rim.min[k]);
      expect(pad.max[k]).toBeLessThan(rim.max[k]);
    }
    expect(pad.max.y).toBeLessThan(rim.max.y);
    expect(0.14 + pets.BED_TOP * 1.1).toBeLessThanOrEqual(pad.max.y);
    expect(g.children.length).toBe(2); // (deux appels de dessin, quel que soit le nombre de paniers)
  });

  it('les six paniers se bâtissent à toutes les tailles, et on s\'y couche au-dessus du sol', async () => {
    const { buildPetBeds } = await import('../src/game/models/petBedModels.js');
    const { BED_MODELS } = await import('../src/sim/petBeds.js');
    const list = Object.keys(BED_MODELS).flatMap((model) => [0.34, 0.86, 1.5].map((w) => ({ model, color: 'rose', w, d: w * 0.76 })));
    const { group, tops } = buildPetBeds(list);
    expect(group.children.length).toBeLessThanOrEqual(4); // (quatre appels de dessin, quel que soit le nombre de paniers)
    expect(tops).toHaveLength(list.length);
    tops.forEach((y, i) => {
      expect(y, list[i].model).toBeGreaterThan(0.02);
      expect(y, list[i].model).toBeLessThan(0.3);
    });
  });
});

describe('ce qu\'on voit en entrant', () => {
  it('le chenil s\'ouvre largement sur l\'accueil', () => {
    const [kennels] = care.refugeRooms();
    expect(kennels.door.gap).toBeGreaterThan(5);
  });
});

describe('le décor de soin fusionné', () => {
  it('dessine un maillage par matière et garde les pièces pour qui les cherche', () => {
    const root = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial();
    const pieces = [0, 1, 2].map((x) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(), wood);
      m.position.x = x * 2;
      m.castShadow = true;
      root.add(m);
      return m;
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(), wood);
    root.add(plate);
    fuse.fuseStill(root, (x) => x, [plate]);
    const camera = new THREE.PerspectiveCamera();
    const drawn = root.children.filter((o) => o.layers.test(camera.layers));
    expect(drawn).toHaveLength(2); // la fusion, et la plaque
    expect(pieces.every((m) => m.parent === root && m.visible)).toBe(true);
    const box = new THREE.Box3().setFromObject(drawn.find((o) => o.userData.fused));
    expect([box.min.x, box.max.x]).toEqual([-0.5, 4.5]);
  });
});
