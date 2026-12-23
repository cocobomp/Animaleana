// Vue d'ensemble de la ferme : arbres nus de l'hiver, fleurs fanées, sable enneigé, fleurs des champs.
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../src/game/textureAssets.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sharedTexture: () => new THREE.Texture(), // (les photos « chargées »)
}));
vi.mock('../src/game/textures.js', async (importOriginal) => ({
  ...(await importOriginal()),
  terrainDetail: () => new THREE.Texture(), // (pas de canvas dans node)
}));

const { bareTreeGeometry, bareForest } = await import('../src/game/models/bareTree.js');
const { wiltPlants } = await import('../src/game/winterPlants.js');
const { arenaSandMaterial } = await import('../src/game/models/arenaSand.js');
const { terrainMaterial } = await import('../src/game/terrainMaterial.js');
const { gfx } = await import('../src/game/gfx.js');

const MAX_TREE_TRIANGLES = 6000;
const compile = (mat) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: mat.defines };
  mat.onBeforeCompile(sh, null);
  return sh;
};

describe("les arbres nus de l'hiver", () => {
  it('droits, branchus et ronds vus d\'en haut (pas un bâton couché)', () => {
    for (let v = 0; v < 3; v++) {
      const geo = bareTreeGeometry(v, 4);
      geo.computeBoundingBox();
      const b = geo.boundingBox;
      const h = b.max.y - b.min.y;
      expect(h).toBeGreaterThan(7);
      // (couronne large et centrée sur le tronc)
      expect(Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / h).toBeGreaterThan(0.45);
      const p = geo.attributes.position;
      let x = 0;
      let z = 0;
      let n = 0;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) < h * 0.5) continue;
        x += p.getX(i);
        z += p.getZ(i);
        n++;
      }
      expect(Math.hypot(x / n, z / n)).toBeLessThan(h * 0.15);
      expect(geo.index.count / 3).toBeLessThan(MAX_TREE_TRIANGLES);
    }
  });

  it('gris-brun, pas roux', () => {
    const c = bareTreeGeometry(0, 4).attributes.color;
    const col = new THREE.Color(c.getX(0), c.getY(0), c.getZ(0)).getHSL({}, THREE.SRGBColorSpace);
    expect(col.s).toBeLessThan(0.25);
  });

  it('moins de rameaux sur téléphone', () => {
    const spots = [{ x: 5, y: 0, z: 5, s: 1, r: 0.3 }];
    const tris = (q) => {
      gfx.quality = q;
      const im = bareForest(spots, false).children[0];
      return im.geometry.index.count;
    };
    const high = tris('high');
    const low = tris('low');
    gfx.quality = 'high';
    expect(low).toBeLessThan(high);
  });
});

describe("les fleurs l'hiver", () => {
  it('fanées en hiver, fleuries en été', () => {
    const make = () => {
      const bloom = new THREE.MeshStandardMaterial({ color: 0xd8343c });
      bloom.userData.plant = 'bloom';
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(), bloom));
      return { g, bloom };
    };
    const summer = make();
    wiltPlants(summer.g, 'summer');
    expect(summer.bloom.color.getHex()).toBe(0xd8343c);
    const winter = make();
    wiltPlants(winter.g, 'winter');
    const hsl = winter.bloom.color.getHSL({}, THREE.SRGBColorSpace);
    expect(hsl.s).toBeLessThan(0.3);
    expect(winter.bloom.userData.snow).toBeDefined();
  });
});

describe('le sable sous la neige', () => {
  it('le sable du paddock et de la carrière prend la neige', () => {
    const sh = compile(arenaSandMaterial(0xd2bb8c, { w: 20, d: 12 }));
    expect(sh.uniforms.gSnow).toBe(gfx.snowTop);
    expect(sh.fragmentShader).toContain('snowField(gSnow');
  });

  it('il connaît la taille de la carrière : la piste longe la barrière', () => {
    const sh = compile(arenaSandMaterial(0xd2bb8c, { w: 20, d: 12, raked: 1 }));
    expect(sh.uniforms.uArena.value.toArray()).toEqual([20, 12]);
    expect(sh.uniforms.uRaked.value).toBe(1);
  });
});

describe('les fleurs des champs', () => {
  it("semées dans l'herbe quand le sol en a", () => {
    const look = { mask: { texture: new THREE.DataTexture(new Uint8Array(4), 1, 1), rect: new THREE.Vector4(0, 0, 1, 1) }, leaves: 0, snow: 0, flowers: 0.45 };
    const m = terrainMaterial({ high: true, dirt: new THREE.Color(0x6f5339), look });
    expect(m.defines.GROUND_FLOWERS).toBe('');
    expect(compile(m).fragmentShader).toContain('flowerCover');
    const winter = terrainMaterial({ high: true, dirt: new THREE.Color(0x6f5339), look: { ...look, flowers: 0 } });
    expect(winter.defines?.GROUND_FLOWERS).toBeUndefined();
  });
});
