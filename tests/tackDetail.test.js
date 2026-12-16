// Détails de la sellerie : grain de cuir projeté (tackSurface.js), surpiqûres (tackStitches.js), tapis matelassé
// avec son passepoil tout autour (gearModels.js).
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { leatherGrain, GRAIN_PER_M } from '../src/game/models/tackSurface.js';
import { stitchGeometry, plateStitchPath, resampleLine, STITCH } from '../src/game/models/tackStitches.js';
import { TACK_PARTS } from '../src/game/models/tackModels.js';

beforeAll(() => {
  globalThis.document = globalThis.document ?? { createElement: () => ({ getContext: () => null, style: {} }) };
});

const compile = (m) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(sh);
  return sh;
};

describe('grain du cuir projeté', () => {
  it('projeté sur trois plans dans le repère de la pièce, actif seulement avec la texture', () => {
    const m = leatherGrain(new THREE.MeshStandardMaterial({ color: 0x5a3418 }));
    const sh = compile(m);
    expect(sh.uniforms.tackScale.value).toBe(GRAIN_PER_M);
    expect(sh.fragmentShader).toContain('texture2D( tackGrain, tkP.xy )');
    expect(sh.fragmentShader).toContain('#ifdef TACK_GRAIN');
    // (sans texture — dans les tests, hors navigateur — rien n'est lu : la matière garde son grain peint)
    expect(m.defines?.TACK_GRAIN).toBeUndefined();
    // (la pièce liée au squelette : ses axes suivent le skinning)
    expect(sh.vertexShader).toContain('mat3( skinMatrix )');
  });

  it('cuir, bordure et daim de la sellerie passent par le grain', () => {
    for (const m of [TACK_PARTS.leatherMat(0x5a3418), TACK_PARTS.edgeMat(0x5a3418), TACK_PARTS.suedeMat(0x5a3418)]) {
      expect(m.userData.leatherUniforms).toBeTruthy();
    }
    expect(TACK_PARTS.suedeMat(0x5a3418).userData.leatherUniforms.tackScale.value).toBeGreaterThan(GRAIN_PER_M);
  });
});

describe('surpiqûres', () => {
  it('points réguliers le long de la ligne', () => {
    const pts = resampleLine([[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0]], 0.01);
    expect(pts.length).toBe(21);
    for (let i = 1; i < pts.length; i++) expect(pts[i].distanceTo(pts[i - 1])).toBeLessThanOrEqual(0.0101);
  });

  it('un tiret de fil par pas, fin (moins de 2 mm d’épaisseur), quelques centaines de triangles pour un quartier', () => {
    const outline = (v) => [-0.1 - 0.02 * v, 0.12];
    const map = (s, t) => [s, -t, 0];
    const path = plateStitchPath(outline, 0.4, map);
    // (un U ouvert en haut : il part du haut à gauche et finit en haut à droite)
    expect(path[0][1]).toBeGreaterThan(-0.05);
    expect(path[path.length - 1][1]).toBeGreaterThan(-0.05);
    expect(path[0][0]).toBeGreaterThan(-0.1 + STITCH.inset - 0.01);
    const g = stitchGeometry(path);
    g.computeBoundingBox();
    const tris = g.index.count / 3;
    expect(tris).toBeGreaterThan(200);
    expect(tris).toBeLessThan(1500);
    expect(g.boundingBox.max.z - g.boundingBox.min.z).toBeLessThan(0.002);
  });
});

describe('tapis de selle matelassé', () => {
  it('losanges en relief sur le tapis porté', () => {
    const m = TACK_PARTS.padQuiltMat(0xe9e2d4);
    expect(m.map).toBeTruthy();
    expect(m.bumpMap).toBe(m.map);
    expect(m.map.repeat.x).toBeGreaterThan(m.map.repeat.y);
  });
});
