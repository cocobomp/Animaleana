// Les bois de chaque pays (src/game/models/essences.js), leurs trois distances (grove.js), les silhouettes lointaines
// (treeFar.js) et la place des arbres et des herbes (treePlan.js).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { barkMaterial } from '../src/game/models/barkMaterial.js';
import { barkRun } from '../src/game/models/barkRun.js';
import { broadGeometry } from '../src/game/models/broadTrees.js';
import { farTintOf, isBare, leavesOf, SPECIES, tintOf, TRUE_COLORS, WOODS, woodsOf } from '../src/game/models/essences.js';
import { Grove } from '../src/game/models/grove.js';
import { stillWoods } from '../src/game/models/stillWoods.js';
import { CELLS, SIZE } from '../src/game/models/treeAtlas.js';
import { fadeByInstance, fadeCode } from '../src/game/models/treeFade.js';
import { FAR_CELLS, FAR_SIZE, farCellOf, farTreeMaterial } from '../src/game/models/treeFar.js';
import { sunThrough, treeMaterial } from '../src/game/models/treeMaterial.js';
import { lookOf } from '../src/game/models/treeMeshes.js';
import { clumps, drifts, firstSight, footSpots, openArrival } from '../src/game/models/treePlan.js';
import { treeShade } from '../src/game/models/treeShade.js';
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

  it('fleuri, un arbre garde une couleur de loin (la silhouette n\'en a pas : il y serait tout blanc)', () => {
    for (const [key, { shapes }] of Object.entries(SPECIES)) {
      for (const season of SEASONS) {
        if (!leavesOf(key, season) || !FAR_CELLS[farCellOf(key, shapes[0], season)]) continue;
        expect(farTintOf(key, tintOf(key, season, 0.5)), `${key} ${season}`).not.toBe(TRUE_COLORS);
      }
    }
  });

  it('un arbuste de haie se voit de loin sur ses tiges, un buisson de pays touffu jusqu\'au sol', () => {
    expect(farCellOf('hazel', 0, 'summer')).toBe('bush0');
    expect(farCellOf('hazel', 0, 'winter')).toBe('bareBush0');
    expect(farCellOf('oleander', 0, 'summer')).toBe('clump0');
  });

  it('dans les deux images, aucune case ne déborde ni ne chevauche sa voisine', () => {
    for (const [boxes, size] of [[Object.values(FAR_CELLS).map((c) => c.at), FAR_SIZE], [Object.values(CELLS), SIZE]]) {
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
    const near = grafted(fadeByInstance(treeMaterial({ capped: true })), 'standard');
    for (const word of ['vTree = color', 'uSway.x', 'vTreeAt = position', 'treeTint = shownTint', 'vShown =', 'vLight =', 'vThrough =']) expect(near.vertexShader).toContain(word);
    for (const word of ['fall * vTree.g', 'edgeOn', '(vLight + vThrough', 'float grain']) expect(near.fragmentShader).toContain(word);
    expect(near.fragmentShader).not.toContain('<lights_fragment_'); // (la lumière est faite aux coins des cartes)
    const bark = grafted(fadeByInstance(barkMaterial(true)), 'standard');
    expect(bark.vertexShader).toContain('vColor.xyz *= shownTint.xyz');
    const far = grafted(fadeByInstance(farTreeMaterial({ capped: true })), 'standard');
    for (const word of ['treeRight.x * position.x', 'vMapUv = aCell.xy', 'normalMatrix * objectNormal', 'vTint = shownTint', 'vShown =']) expect(far.vertexShader).toContain(word);
    for (const word of ['tree.b', 'mipUv', 'float grain']) expect(far.fragmentShader).toContain(word);
    // (à contre-jour, le soleil traverse aussi les arbres lointains : ils ne noircissent pas en s'éloignant)
    expect(far.fragmentShader).toContain(sunThrough('normal'));
    expect(near.vertexShader).toContain(sunThrough('vNormal'));
  });

  it('l\'ombre est tachetée sous les feuilles, un demi-jour sous les rameaux nus, franche sous le fût', () => {
    const sunny = { leaves: '< gap * vLeaf', twigs: '* gap) discard', bark: '* vThin) discard' };
    for (const [kind, word] of Object.entries(sunny)) {
      const shade = grafted(treeShade(new THREE.BoxGeometry(), kind), 'depth');
      for (const part of ['uniform vec4 uCrown', 'vRay = ', 'vThin = ', 'vLeaf = ']) expect(shade.vertexShader).toContain(part);
      expect(shade.fragmentShader).toContain(word);
      expect(shade.fragmentShader).toContain('ivec2(gl_FragCoord.xy) & 1'); // (la trame tient dans le filtre des ombres : aucun grain au sol)
    }
  });

  it('nu et dessiné en cartes, un arbre garde l’ombre franche de son bois : seuls ses rameaux laissent passer le soleil', () => {
    const bare = broadGeometry(0, 'mid', { leaves: null, bark: 'bark' });
    const shade = grafted(treeShade(bare, 'twigs'), 'depth');
    const limit = Number(shade.vertexShader.match(/step\(([\d.]+), uv\.x\)/)[1]);
    const across = Array.from({ length: bare.attributes.uv.count }, (_, i) => bare.attributes.uv.getX(i));
    const isIn = (name) => (u) => u * SIZE[0] >= CELLS[name][0] && u * SIZE[0] <= CELLS[name][0] + CELLS[name][2];
    expect(across.filter((u) => u >= limit).every(isIn('brushwood'))).toBe(true);
    expect(across.filter((u) => u < limit).every(isIn('bark'))).toBe(true);
    expect(across.some((u) => u >= limit) && across.some((u) => u < limit)).toBe(true);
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
    expect(sum(mid)).toBeLessThan(sum(near) / 2);
    expect(far.length).toBe(1);
    expect(triangles(far[0])).toBe(12);
  });

  it('sur un téléphone à l’aise, un arbre à 55 m a son ombre ; s’il peine, seulement les arbres proches', () => {
    gfx.quality = 'low';
    const woods = grow(spots(6, 55));
    const hasShadow = () => shown(woods.group).some((m) => m.castShadow);
    expect(hasShadow()).toBe(true);
    woods.setDetail(0.6);
    expect(hasShadow()).toBe(false);
    woods.setDetail(1);
    expect(hasShadow()).toBe(true);
  });

  it('un arbre simplifié hors de l’image garde son ombre sans être dessiné', () => {
    gfx.quality = 'low';
    const woods = grow([...spots(1, 55), { x: -55, y: 0, z: 0, s: 1, r: 0 }]);
    const eye = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
    eye.position.set(0, 3, 0);
    eye.lookAt(55, 3, 0);
    eye.updateMatrixWorld();
    woods.frame(eye);
    const drawn = shown(woods.group).filter((m) => m.castShadow).map((m) => m.userData.drawn);
    expect(drawn.length).toBeGreaterThan(0);
    for (const { seen, all } of drawn) expect(all).toBeGreaterThan(seen);
  });

  it('un ordinateur, dont la carte s’arrête aux arbres entiers, ne change pas', () => {
    gfx.quality = 'high';
    const mid = shown(grow(spots(6, 100)).group);
    gfx.quality = 'low';
    expect(mid.length).toBeGreaterThan(0);
    expect(mid.some((m) => m.castShadow)).toBe(false);
  });

  it('la caméra avance : à toute distance, un arbre se dessine, une forme fondue dans la suivante', () => {
    const g = grow([{ x: 0, y: 0, z: 0, s: 1, r: 1 }]);
    const forms = new Set();
    for (let [d, now] = [5, 0]; d < 220; [d, now] = [d + 3, now + 1000]) {
      g.frame(camera(0, d), now);
      expect(shown(g.group).length, `${d} m`).toBeGreaterThan(0);
      const wasFading = g.isFading;
      const both = shown(g.group).length;
      g.frame(camera(0, d), now + 900); // (un tiers de seconde plus tard, il n'en reste qu'une, entière)
      expect(g.isFading).toBe(false);
      if (wasFading) expect(shown(g.group).length).toBeLessThan(both);
      forms.add(shown(g.group)[0].uuid);
    }
    expect(forms.size).toBe(3);
  });

  it('sur un téléphone qui peine, l\'image à plat arrive plus tôt, en fondu ; à l\'aise, l\'arbre reprend sa forme', () => {
    const g = grow([{ x: 0, y: 0, z: 0, s: 1, r: 1 }]);
    const formAt = (now) => {
      g.frame(camera(0, 50), now);
      return shown(g.group);
    };
    const [full] = formAt(0);
    g.setDetail(0, 1000);
    expect(formAt(1100).length).toBeGreaterThan(1);
    expect(formAt(2000)).toEqual([g.far]);
    g.setDetail(1, 3000);
    formAt(4000);
    expect(shown(g.group)).toContain(full);
    expect(shown(g.group)).not.toContain(g.far);
  });

  it('les deux formes d\'un fondu se partagent les points de l\'écran', () => {
    expect(fadeCode(1)).toBe(0);
    expect(fadeCode(0, true)).toBe(0);
    for (const part of [0.1, 0.35, 0.5, 0.8, 0.99]) {
      const [come, go] = [fadeCode(part), fadeCode(part, true)].map((code) => (code / 8 - 16) / 16);
      expect(come).toBeCloseTo(-go);
      expect(come).toBeGreaterThan(0);
    }
  });

  it('un changement de lieu ou une photo prise de loin : pas de fondu', () => {
    const g = grow([{ x: 0, y: 0, z: 0, s: 1, r: 1 }]);
    g.frame(camera(0, 10), 0);
    g.frame(camera(0, 60), 16);
    expect(g.isFading).toBe(false);
  });

  it('un arbre proche derrière la caméra ne se dessine plus que dans la carte d\'ombre', () => {
    const g = grow([{ x: 0, y: 0, z: 0, s: 1, r: 1 }, { x: 0, y: 0, z: 40, s: 1, r: 1 }]);
    const eye = new THREE.PerspectiveCamera(50, 0.5, 0.1, 900);
    const look = (z) => {
      eye.position.set(0, 2, 20);
      eye.lookAt(0, 2, z);
      eye.updateMatrixWorld();
      g.frame(eye, 1e6);
    };
    look(0);
    const near = g.group.children.filter((m) => m.castShadow && m.visible);
    expect(near.length).toBeGreaterThan(0);
    for (const m of near) {
      expect(m.count).toBe(1);
      m.onBeforeShadow();
      expect(m.count).toBe(2);
      m.onAfterShadow();
      expect(m.count).toBe(1);
    }
    // (mêmes arbres en vue : rien ne repart vers la carte graphique ; demi-tour : l'autre arbre passe devant)
    const sent = near.map((m) => m.instanceMatrix.version);
    look(-1);
    expect(near.map((m) => m.instanceMatrix.version)).toEqual(sent);
    look(40);
    expect(near.every((m) => m.count === 1 && m.instanceMatrix.array[14] === 40)).toBe(true);
  });

  it('des essences de même allure partagent leurs maillages, chacune à sa teinte', () => {
    expect(lookOf('oak', 0, 'winter')).toBe(lookOf('beech', 0, 'winter'));
    expect(lookOf('spruce', 1, 'summer')).toBe(lookOf('larch', 1, 'summer'));
    expect(lookOf('oak', 0, 'winter')).not.toBe(lookOf('oak', 0, 'summer'));
    expect(lookOf('oak', 1, 'summer')).not.toBe(lookOf('olive', 1, 'summer'));
    const g = new Grove({ season: 'summer', capped: true });
    g.plant('alpine', spots(12, 15), { spruce: 1, larch: 1 });
    g.grow();
    const near = shown(g.group);
    expect(near.length).toBe(2); // (deux formes d'épicéa, prêtées au mélèze)
    expect(new Set(near.flatMap((m) => Array.from({ length: m.count }, (_, i) => m.instanceColor.getY(i).toFixed(3)))).size).toBeGreaterThan(4);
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

  it('la première image montre les essences du pays, la plus typique d\'abord, dans le champ d\'un téléphone debout', () => {
    const list = firstSight({ species: Object.keys(WOODS.groves.mix), isFree: () => true, heightAt });
    expect(list.slice(0, 2).map((p) => p.species)).toEqual(['olive', 'cypress']);
    const seen = list.filter((p) => Math.abs(Math.atan2(p.x, p.z + 12)) < (13 * Math.PI) / 180);
    expect(seen.length).toBeGreaterThan(3);
    expect(firstSight({ species: ['oak'], isFree: (x) => x > 0, heightAt }).every((p) => p.x > 0)).toBe(true);
  });

  it('en descendant du van, aucun arbre là où se met la caméra, derrière elle ou de côté avec son cheval', () => {
    const all = Array.from({ length: 900 }, (_, i) => ({ x: (i % 30) - 15, z: Math.floor(i / 30) - 15, s: 1 }));
    const left = openArrival(all, { x: 0, z: 0, turn: 0 }); // (elle regarde vers +z)
    const camera = (away, aside) => ({ x: Math.sin(aside) * away, z: -Math.cos(aside) * away });
    for (const c of [camera(7, 0), camera(9, 0), camera(8, 0.55), camera(8, -0.55)]) {
      expect(left.every((p) => Math.hypot(p.x - c.x, p.z - c.z) > 1)).toBe(true);
    }
    expect(left.some((p) => p.z > 3 && Math.abs(p.x) < 1)).toBe(true); // (devant elle, le paysage ne change pas)
    expect(openArrival(all, undefined)).toBe(all);
  });

  it('l\'écorce ne s\'étire nulle part : l\'image avance à chaque anneau', () => {
    const run = barkRun([0, 0.2, 0.55, 1.6, 2.7, 3.8].map((y) => new THREE.Vector3(0, y, 0)), 0.8);
    run.slice(1).forEach((v, i) => expect(Math.abs(v - run[i])).toBeGreaterThan(0.1));
    expect(Math.min(...run)).toBeGreaterThan(0);
    expect(Math.max(...run)).toBeLessThan(1);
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
