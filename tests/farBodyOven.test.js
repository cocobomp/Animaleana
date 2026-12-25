// Le four des robes de loin (src/game/models/farBodyOven.js) : une bête par image au plus, la première servie d'abord, le
// rendu remis comme il était, et la préparation avant la première image (farBodyWarmup.js).
import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { FarBodyOven, watchFarBodies } from '../src/game/models/farBodyOven.js';
import { LAYER, farPaint } from '../src/game/models/farBodyShader.js';
import { warmFarBodies } from '../src/game/models/farBodyWarmup.js';
import { loadBeasts } from './fixtures/beasts.js';

/** Un faux rendu : note ce qui se dessine, et où ; dessiner une robe la fait connaître de la carte graphique. */
function fakeRenderer() {
  const canvas = new EventTarget();
  Object.assign(canvas, { width: 780, height: 1688 });
  const now = { target: null, scissor: false, color: new THREE.Color(0.2, 0.3, 0.4), alpha: 1 };
  const log = [];
  return {
    domElement: canvas, log, autoClear: true, outputColorSpace: THREE.SRGBColorSpace,
    getRenderTarget: () => now.target, setRenderTarget: (t) => { now.target = t; }, getScissorTest: () => now.scissor, setScissorTest: (on) => { now.scissor = on; },
    getClearColor: (c) => c.copy(now.color), getClearAlpha: () => now.alpha, setClearColor: (c, a) => { now.color.set(c); now.alpha = a; }, clear() {},
    renderBufferDirect: (camera, scene, geometry, material, object) => log.push({ paint: object, layer: farPaint.value.x, target: now.target }),
    render(object, camera) {
      if (!object.isScene) return;
      object.onBeforeRender(this, object, camera);
      object.traverseVisible((o) => o.isMesh && o.material.onBeforeRender(this, object, camera, o.geometry, o, null));
      log.push({ image: true });
      object.onAfterRender(this, object, camera);
    },
  };
}

describe('le four des robes de loin', () => {
  const { quality } = gfx;
  let build;
  const made = [];
  beforeAll(async () => {
    gfx.quality = 'low';
    build = await loadBeasts();
  }, 120000);
  afterAll(() => { gfx.quality = quality; });
  afterEach(() => { for (const model of made.splice(0)) model.dispose(); });

  function farm(species = ['horse', 'cat']) {
    const renderer = fakeRenderer();
    const scene = new THREE.Scene();
    const models = species.map((s) => build(s, { horse: 'selle_francais', cat: 'europeen', dog: 'golden' }[s]));
    for (const model of models) scene.add(model.root);
    made.push(...models);
    const camera = new THREE.PerspectiveCamera(60, 0.46, 0.1, 100);
    camera.position.set(0, 1.5, 20);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    const oven = watchFarBodies(renderer, scene);
    return { renderer, scene, camera, oven, models, image: () => renderer.render(scene, camera) };
  }

  it('cuit une bête par image, après l\'image ; elles portent ensuite leur robe de loin', () => {
    const { models, image } = farm();
    const baked = () => models.filter(({ far }) => far.isBaked).length;
    image();
    expect(baked()).toBe(1);
    image();
    expect(baked()).toBe(2);
    image();
    for (const { far } of models) expect(far.isShown).toBe(true);
  });

  it('peint les trois couches avec la robe calculée elle-même, puis rend le rendu comme il était', () => {
    const { renderer, image, models: [model] } = farm(['horse']);
    image();
    const painted = renderer.log.filter((o) => o.paint);
    expect(new Set(painted.map((o) => o.layer))).toEqual(new Set([LAYER.color, LAYER.relief, LAYER.kept]));
    for (const { paint } of painted) expect(paint).toBe(model.coatMesh);
    expect(farPaint.value.x).toBe(LAYER.none);
    expect([renderer.getRenderTarget(), renderer.autoClear, renderer.getClearAlpha()]).toEqual([null, true, 1]);
    expect(renderer.getClearColor(new THREE.Color()).r).toBeCloseTo(0.2);
  });

  it('une bête jamais cuite passe avant une robe à refaire', () => {
    const { models: [horse, cat], oven, image } = farm();
    image();
    image();
    horse.far.isAsking = true;
    cat.far.spoil();
    cat.far.show(false);
    for (const { mesh } of cat.far.pieces) cat.far.pieces.find((p) => p.mesh === mesh).drawn = mesh.geometry;
    expect(oven.next()).toBe(cat.far);
  });

  it('une bête d\'une autre scène, ou jamais dessinée, attend', () => {
    const { oven, models: [horse] } = farm(['horse']);
    expect(oven.next()).toBeUndefined(); // (aucune image encore : ses sommets ne sont pas dans la carte graphique)
    const stranger = build('cat', 'europeen');
    made.push(stranger);
    expect(oven.bodies()).toEqual([horse.far]);
  });

  it('garde ce que la scène faisait déjà avant et après une image', () => {
    const renderer = fakeRenderer();
    const scene = new THREE.Scene();
    const seen = [];
    scene.onBeforeRender = () => seen.push('avant');
    scene.onAfterRender = () => seen.push('après');
    const oven = watchFarBodies(renderer, scene);
    expect(watchFarBodies(renderer, scene)).toBe(oven);
    renderer.render(scene, new THREE.PerspectiveCamera());
    expect(seen).toEqual(['avant', 'après']);
  });

  it('une cuisson ratée : la bête garde sa robe calculée, le jeu continue', () => {
    const { renderer, image, models: [model] } = farm(['horse']);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderer.renderBufferDirect = () => { throw new Error('essai'); };
    image();
    image();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    expect([model.far.isBroken, model.coatMesh.visible, renderer.getRenderTarget()]).toEqual([true, true, null]);
  });

  it('un programme refusé par la carte graphique : la bête garde sa robe calculée', () => {
    const { renderer, image, models: [model] } = farm(['horse']);
    image();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const asked = vi.fn(() => false);
    Object.assign(renderer, { properties: { get: () => ({ currentProgram: { program: model } }) }, getContext: () => ({ LINK_STATUS: 1, getProgramParameter: asked }) });
    image();
    image();
    expect([asked, warn].map((f) => f.mock.calls.length)).toEqual([1, 1]);
    warn.mockRestore();
    expect([model.far.isBroken, model.far.isShown, model.coatMesh.visible]).toEqual([true, false, true]);
  });

  it('un programme encore en fabrication n\'est pas interrogé (cela figerait l\'image)', () => {
    const { renderer, image, models: [model] } = farm(['horse']);
    image();
    const asked = vi.fn(() => true);
    let isMade = false;
    const currentProgram = { program: model, isReady: () => isMade };
    Object.assign(renderer, { properties: { get: () => ({ currentProgram }) }, getContext: () => ({ LINK_STATUS: 1, getProgramParameter: asked }) });
    image();
    expect(asked).not.toHaveBeenCalled();
    isMade = true;
    image();
    expect(asked).toHaveBeenCalledOnce();
  });

  it('contexte graphique rendu : tout se recuit', () => {
    const { renderer, image, models } = farm();
    for (let i = 0; i < 3; i++) image();
    renderer.domElement.dispatchEvent(new Event('webglcontextrestored'));
    for (const { far } of models) expect([far.isBaked, far.isShown]).toEqual([false, false]);
    for (let i = 0; i < 3; i++) image();
    for (const { far } of models) expect(far.isShown).toBe(true);
  });

  it('les feuilles communes sont rendues au repos', () => {
    const { oven, image } = farm(['horse']);
    image();
    expect(oven.sheets.size).toBe(3);
    for (let i = 0; i < 700; i++) image();
    expect(oven.sheets.size).toBe(0);
  });

  it('avant la première image : toutes cuites, chaque robe de loin dessinée une fois, puis cachée', async () => {
    const { renderer, scene, camera, models } = farm(['horse', 'cat', 'dog']);
    renderer.render(scene, camera); // (la préparation de la ferme a déjà dessiné tout le monde)
    const drawn = [];
    const draw = (meshes) => {
      drawn.push(...meshes.filter((o) => o.visible));
      renderer.setScissorTest(true);
      renderer.render(scene, camera);
      renderer.setScissorTest(false);
    };
    await warmFarBodies(scene, { draw, stopped: () => false });
    for (const { far } of models) {
      expect(far.isBaked).toBe(true);
      for (const { twin } of far.pieces) {
        expect(drawn).toContain(twin);
        expect(twin.visible).toBe(false);
      }
    }
    await warmFarBodies(new THREE.Scene(), { draw, stopped: () => false }); // (une scène sans four : rien à faire)
    expect(FarBodyOven.of(new THREE.Scene())).toBeNull();
  });
});
