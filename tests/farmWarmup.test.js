// Préparer la ferme avant sa première image (src/game/farmWarmup.js) : shaders, puis textures par lots, puis images dans un
// seul pixel ; la barre avance jusqu'au bout, la scène est rendue telle qu'elle était, et une partie quittée arrête
// tout. Et l'éclairage du ciel recalculé dans la même cible (src/game/World.js reusingPmrem).
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { canWarm, sceneTextures, warmScene } from '../src/game/farmWarmup.js';
import { reusingPmrem } from '../src/game/World.js';

/** Un faux WebGLRenderer : note ce qu'on lui demande ; ses programmes deviennent prêts au bout de quelques essais. */
function fakeRenderer({ readyAfter = 3 } = {}) {
  const log = [];
  let polls = 0;
  const program = { isReady: () => ++polls >= readyAfter };
  return {
    isWebGLRenderer: true,
    log,
    info: { programs: [program, { isReady: () => true }] },
    compile: () => log.push('compile'),
    initTexture: (t) => log.push(`texture:${t.name}`),
    render: (scene) => {
      const seen = [];
      scene.traverseVisible((o) => o.isMesh && seen.push(`${o.name}${o.frustumCulled ? '' : '*'}`));
      log.push(`render:${seen.join(',')}`);
    },
    getContext: () => ({ isContextLost: () => false }),
    getSize: (v) => v.set(800, 600),
    setScissorTest() {},
    setScissor() {},
    setViewport: (...a) => log.push(`viewport:${a.join(',')}`),
  };
}

function farm(n = 6) {
  const scene = new THREE.Scene();
  for (let i = 0; i < n; i++) {
    const map = new THREE.Texture();
    map.name = `t${i}`;
    const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map }));
    m.name = `m${i}`;
    scene.add(m);
  }
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: Object.assign(new THREE.Texture(), { name: 'cachée' }) }));
  hidden.name = 'cachée';
  hidden.visible = false;
  scene.add(hidden);
  return scene;
}

describe('préparer la ferme', () => {
  it('seulement avec un vrai rendu (pas le faux des tests du jeu)', () => {
    expect(canWarm(null)).toBe(false);
    expect(canWarm({ headless: true, render() {} })).toBe(false);
    expect(canWarm(fakeRenderer())).toBe(true);
  });

  it('les textures des objets visibles, pas celles des objets cachés', () => {
    const names = [...sceneTextures(farm(3))].map((t) => t.name);
    expect(names).toEqual(['t0', 't1', 't2']);
  });

  it('shaders, puis textures, puis géométries dans un pixel ; la barre va jusqu\'au bout sans reculer', async () => {
    const r = fakeRenderer();
    const scene = farm(8);
    const parts = [];
    await warmScene(r, scene, new THREE.PerspectiveCamera(), { onProgress: (p) => parts.push(p) });
    const first = (prefix) => r.log.findIndex((x) => x.startsWith(prefix));
    expect(first('compile')).toBe(0);
    expect(first('texture:')).toBeGreaterThan(first('compile'));
    expect(first('render:')).toBeGreaterThan(r.log.findLastIndex((x) => x.startsWith('texture:')));
    expect(r.log.filter((x) => x.startsWith('texture:')).length).toBe(8);
    expect(r.log).not.toContain('texture:cachée');
    // (chaque maillage rendu une fois, par paquets, sans tri par la vue ; jamais le caché)
    const drawn = r.log.filter((x) => x.startsWith('render:')).flatMap((x) => x.slice(7).split(','));
    expect(drawn.sort()).toEqual(['m0*', 'm1*', 'm2*', 'm3*', 'm4*', 'm5*', 'm6*', 'm7*']);
    expect(r.log.at(-1)).toBe('viewport:0,0,800,600'); // (la vraie taille rendue)
    expect(parts.at(-1)).toBe(1);
    for (let i = 1; i < parts.length; i++) expect(parts[i]).toBeGreaterThanOrEqual(parts[i - 1]);
    // la scène est rendue comme elle était
    const meshes = scene.children;
    expect(meshes.filter((m) => m.visible).length).toBe(8);
    expect(meshes.every((m) => m.frustumCulled)).toBe(true);
  });

  it('partie quittée pendant la préparation : plus rien n\'est envoyé', async () => {
    const r = fakeRenderer({ readyAfter: 1e9 });
    let quit = false;
    setTimeout(() => (quit = true), 30);
    await warmScene(r, farm(4), new THREE.PerspectiveCamera(), { isCancelled: () => quit });
    expect(r.log).toEqual(['compile']);
  });
});

describe('éclairage du ciel', () => {
  it('même taille : la même cible, recalculée sur place ; autre taille : une neuve', () => {
    const pmrem = reusingPmrem({ compile() {} }); // (un faux rendu : rien n'est dessiné ici)
    pmrem._setSize(64);
    const a = pmrem._allocateTargets();
    pmrem.reuse = a;
    expect(pmrem._allocateTargets()).toBe(a);
    pmrem._setSize(128);
    const b = pmrem._allocateTargets();
    expect(b).not.toBe(a);
    pmrem.reuse = null;
    pmrem._setSize(128);
    expect(pmrem._allocateTargets()).not.toBe(b);
  });
});
