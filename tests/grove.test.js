// Les bois de chaque pays (src/game/models/essences.js), leurs trois distances (grove.js), les silhouettes lointaines
// (treeFar.js) et la place des arbres et des herbes (treePlan.js).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { isBare, leavesOf, SPECIES, WOODS, woodsOf } from '../src/game/models/essences.js';
import { Grove, stillWoods } from '../src/game/models/grove.js';
import { CELLS, SIZE } from '../src/game/models/treeAtlas.js';
import { FAR_CELLS, FAR_SIZE, farCellOf, farTreeMaterial } from '../src/game/models/treeFar.js';
import { treeMaterial } from '../src/game/models/treeMaterial.js';
import { clumps, drifts, footSpots } from '../src/game/models/treePlan.js';
import { dappledShade } from '../src/game/models/treeShade.js';
import { PLACES } from '../src/sim/places.js';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const spots = (n, away) => Array.from({ length: n }, (_, i) => ({ x: Math.cos(i) * away, y: 0, z: Math.sin(i) * away, s: 1, r: i * 0.77 }));
const triangles = (m) => ((m.geometry.index?.count ?? 0) / 3) * m.count;
const shown = (g) => g.children.filter((m) => m.visible && m.count > 0);
const camera = (x, z) => {
  const c = new THREE.PerspectiveCamera(170, 1, 0.1, 900);
  c.position.set(x, 3, z);
  c.lookAt(0, 3, 0);
  c.updateMatrixWorld();
  return c;
};

describe('les bois des pays', () => {
  it('chaque lieu a ses bois, faits d\'essences connues', () => {
    for (const [id, p] of Object.entries(PLACES)) {
      const woods = WOODS[p.trees];
      expect(woods, id).toBeTruthy();
      for (const mix of [woods.mix, woods.far, woods.shrubs, woods.besides?.mix ?? {}]) {
        for (const key of Object.keys(mix)) expect(SPECIES[key], `${id} ${key}`).toBeTruthy();
      }
    }
  });

  it('le pays se reconnaît : oliviers et cyprès au sud, eucalyptus en Australie, pas de sapin où il n\'en pousse pas', () => {
    const treesOf = (id) => Object.keys({ ...woodsOf(PLACES[id].trees).mix, ...woodsOf(PLACES[id].trees).far, ...woodsOf(PLACES[id].trees).besides?.mix });
    expect(treesOf('andalousie')).toEqual(expect.arrayContaining(['olive', 'cypress']));
    expect(treesOf('australie')).toEqual(expect.arrayContaining(['gum', 'wattle']));
    expect(treesOf('japon')).toEqual(expect.arrayContaining(['cherry', 'redMaple', 'bamboo']));
    expect(treesOf('alpes')).toEqual(expect.arrayContaining(['spruce', 'larch']));
    for (const id of ['andalousie', 'australie', 'pampa', 'japon', 'bretagne', 'islande', 'kentucky']) {
      expect(treesOf(id).some((key) => SPECIES[key].form === 'spruce'), id).toBe(false);
    }
  });

  it('l\'hiver, les chênes sont nus et les oliviers gardent leurs feuilles', () => {
    expect(isBare('oak', 'winter')).toBe(true);
    expect(leavesOf('oak', 'winter')).toBe(null);
    expect(leavesOf('olive', 'winter')).toBe('narrow');
    expect(leavesOf('cherry', 'spring')).not.toBe(leavesOf('cherry', 'summer'));
  });

  it('tout arbre a sa silhouette lointaine, dans l\'image et sans chevauchement', () => {
    for (const [key, { form, shapes }] of Object.entries(SPECIES)) {
      if (['heather', 'agave', 'pampas', 'tuft'].includes(form)) continue;
      for (const season of SEASONS) for (const shape of shapes) expect(FAR_CELLS[farCellOf(key, shape, season)], `${key} ${season}`).toBeTruthy();
    }
  });

  it('dans les deux images, aucune case ne déborde ni ne chevauche sa voisine', () => {
    for (const [boxes, size] of [[Object.values(FAR_CELLS).map((c) => c.at), FAR_SIZE], [Object.values(CELLS), [SIZE, SIZE]]]) {
      boxes.forEach(([x, y, w, h], i) => {
        expect(x + w).toBeLessThanOrEqual(size[0]);
        expect(y + h).toBeLessThanOrEqual(size[1]);
        for (const [a, b, c, d] of boxes.slice(i + 1)) expect(x < a + c && a < x + w && y < b + d && b < y + h).toBe(false);
      });
    }
  });
});

describe('les matières', () => {
  /** Les codes d'une matière après ses greffes, sur ceux de three. */
  const grafted = (m, kind) => {
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib[kind].vertexShader, fragmentShader: THREE.ShaderLib[kind].fragmentShader };
    m.onBeforeCompile(sh, null);
    return sh;
  };

  it('chaque greffe trouve sa place dans les codes de three', () => {
    const band = { value: new THREE.Vector4(0, 1, 20, 24) };
    const near = grafted(treeMaterial({ capped: true, band }), 'standard');
    for (const word of ['vTree = color', 'uSway.x', 'vTreeAt = position', 'vShown =']) expect(near.vertexShader).toContain(word);
    for (const word of ['gSnowTop * vTree.g', 'edgeOn', 'vec3 glow', 'float grain']) expect(near.fragmentShader).toContain(word);
    expect(near.fragmentShader).toContain('float faceDirection = 1.0');
    const far = grafted(farTreeMaterial({ capped: true, band }), 'standard');
    for (const word of ['treeRight.x * position.x', 'vMapUv = aCell.xy', 'normalMatrix * objectNormal', 'vShown =']) expect(far.vertexShader).toContain(word);
    for (const word of ['tree.b', 'mipUv', 'float grain']) expect(far.fragmentShader).toContain(word);
    const shade = grafted(dappledShade(new THREE.BoxGeometry()), 'depth');
    for (const word of ['uniform vec4 uCrown', 'vRay = ']) expect(shade.vertexShader).toContain(word);
    expect(shade.fragmentShader).toContain('discard');
  });

  it('sans mouvement demandé (gfx.calm), les branches ne bougent pas', () => {
    const swayOf = () => grafted(treeMaterial({ capped: false }), 'standard').uniforms.uSway.value;
    expect(swayOf().length()).toBeGreaterThan(0);
    gfx.calm = true;
    expect(swayOf().length()).toBe(0);
    gfx.calm = false;
  });
});

describe('les distances', () => {
  const grow = (list) => {
    const g = new Grove({ season: 'summer', capped: true });
    g.plant('bocage', list, { oak: 1 });
    return g.grow();
  };

  it('entiers et ombrés de près, plus simples ensuite, une seule image à plat au loin', () => {
    gfx.quality = 'low';
    const near = shown(grow(spots(6, 15)).group);
    const mid = shown(grow(spots(6, 55)).group);
    const far = shown(grow(spots(6, 160)).group);
    const sum = (list) => list.reduce((n, m) => n + triangles(m), 0);
    expect(near.every((m) => m.castShadow)).toBe(true);
    expect(mid.some((m) => m.castShadow)).toBe(false);
    expect(sum(mid)).toBeLessThan(sum(near) / 2);
    expect(far.length).toBe(1);
    expect(triangles(far[0])).toBe(12);
  });

  it('la caméra avance : à toute distance, un arbre se dessine', () => {
    const g = grow([{ x: 0, y: 0, z: 0, s: 1, r: 1 }]);
    for (let d = 5; d < 220; d += 3) {
      g.frame(camera(0, d));
      expect(shown(g.group).length, `${d} m`).toBeGreaterThan(0);
    }
  });

  it('un bois immobile (soins, route) : simple au-delà de la limite, sans ombre', () => {
    const near = stillWoods('deciduous', spots(8, 5), 'summer', { capped: false, lodFrom: 60 });
    const far = stillWoods('deciduous', spots(8, 90), 'summer', { capped: false, lodFrom: 60 });
    expect(near.children.some((m) => m.castShadow)).toBe(true);
    expect(far.children.some((m) => m.castShadow)).toBe(false);
  });
});

describe('la place des arbres et des herbes', () => {
  const heightAt = () => 0;

  it('des bosquets hors des places prises, les fûts espacés', () => {
    const list = clumps({ count: 26, seed: 5, isFree: (x) => x > -20, heightAt });
    expect(list.length).toBeGreaterThan(20);
    expect(list.every((p) => p.x > -20)).toBe(true);
    list.forEach((p, i) => list.slice(i + 1).forEach((o) => expect(Math.hypot(o.x - p.x, o.z - p.z)).toBeGreaterThan(4)));
  });

  it('l\'herbe haute suit la clôture et entoure les fûts, jamais sur un chemin', () => {
    const fences = [{ x: 0, z: 10, hw: 8, hd: 0.1 }];
    const list = footSpots({ fences, trees: [{ x: 40, z: 0, s: 1 }], seed: 3, reach: 60, grows: (x) => Math.abs(x) > 2, heightAt });
    expect(list.filter((p) => Math.abs(p.z - 10) < 0.4).length).toBeGreaterThan(8);
    expect(list.some((p) => Math.hypot(p.x - 40, p.z) < 1)).toBe(true);
    expect(list.every((p) => Math.abs(p.x) > 2)).toBe(true);
  });

  it('des fleurs par plaques d\'une même espèce', () => {
    const list = drifts({ count: 40, seed: 9, near: 10, far: 60, grows: () => true, heightAt });
    expect(list.length).toBe(40);
    const kinds = new Set(list.map((p) => p.r));
    expect(kinds.size).toBeLessThan(9);
  });
});
