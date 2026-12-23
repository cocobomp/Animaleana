// Neige en épaisseur sur les toits, finition d'image qui s'efface sans saut, carte d'ombre resserrée au soleil bas.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

let edges;
let snowCapMod;
let facadeMod;
let worldMod;
let finishMod;
beforeAll(async () => {
  fakeDocument();
  edges = await import('../src/game/models/snowEdges.js');
  snowCapMod = await import('../src/game/models/snowCap.js');
  facadeMod = await import('../src/game/models/facade.js');
  worldMod = await import('../src/game/World.js');
  finishMod = await import('../src/game/imageFinish.js');
});

describe('neige en épaisseur', () => {
  it('les bourrelets suivent la gouttière et le faîte, les glaçons pendent dessous, et le tout reste léger', () => {
    const g = edges.roofSnowEdges({ half: 5.5, reach: 4, low: -0.2, high: 2.3 });
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    expect(max.y).toBeGreaterThan(2.35);
    expect(max.x).toBeCloseTo(5.5, 0);
    expect(min.y).toBeLessThan(-0.35);
    expect(min.y).toBeGreaterThan(-0.9);
    expect(g.index.count / 3).toBeLessThan(3500);
    const ice = Array.from({ length: g.attributes.uv.count }, (_, i) => g.attributes.uv.getX(i));
    expect(ice.some((v) => v === 1)).toBe(true);
  });

  it("un toit reçoit la couche épaisse, un rebord garde les plaques", () => {
    const code = (opts) => {
      const m = snowCapMod.snowCap(new THREE.MeshStandardMaterial(), opts);
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(sh, null);
      return { sh, key: m.customProgramCacheKey() };
    };
    const span = { value: new THREE.Vector2(3, 5) };
    const roof = code({ roof: span });
    const ledge = code({});
    expect(roof.sh.uniforms.uRoofSpan).toBe(span);
    expect(roof.sh.fragmentShader).toContain('float keeps');
    expect(ledge.sh.fragmentShader).not.toContain('uRoofSpan');
    expect(roof.key).not.toBe(ledge.key);
  });

  it('un toit posé connaît les hauteurs de sa gouttière et de son faîte', () => {
    const m = new THREE.MeshStandardMaterial();
    Object.assign(m.userData, { roofSpan: { value: new THREE.Vector2(0, -1) }, rise: 2 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), m);
    roof.position.y = 5;
    const root = new THREE.Group();
    root.add(roof);
    facadeMod.groundFacades(root);
    expect(m.userData.roofSpan.value.toArray()).toEqual([4, 6]);
  });
});

describe("finition d'image", () => {
  it("s'efface et revient en fondu, sans jamais sauter", () => {
    const finish = new finishMod.ImageFinish({});
    expect(finish.fadeTo(true, false, 0)).toBe(true);
    let last = finish.amount;
    let now = 0;
    while (finish.fadeTo(false, true, now += 16)) {
      expect(last - finish.amount).toBeLessThan(0.02);
      last = finish.amount;
    }
    expect(now).toBeGreaterThan(1000);
    expect(finish.isLight).toBe(true);
    expect(finish.fadeTo(true, false, now + 16)).toBe(true);
    expect(finish.amount).toBeLessThan(0.02);
  });
});

describe('ombres au soleil bas', () => {
  it("la carte se resserre par paliers, jusqu'à toute la zone quand le soleil est haut", () => {
    expect(worldMod.shadowBand(0.1)).toBe(12);
    expect(worldMod.shadowBand(0.13)).toBe(15);
    expect(worldMod.shadowBand(0.14)).toBe(15);
    expect(worldMod.shadowBand(1)).toBe(30);
  });
});
