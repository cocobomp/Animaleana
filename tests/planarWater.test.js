// Le vrai miroir de l'eau la plus proche (src/game/planarWater.js) : géométrie juste, jeu laissé intact, ordinateur seulement.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

let planar;
let still;
let gfx;
let gfxModule;
beforeAll(async () => {
  fakeDocument();
  planar = await import('../src/game/planarWater.js');
  still = await import('../src/game/stillWater.js');
  gfxModule = await import('../src/game/gfx.js');
  ({ gfx } = gfxModule);
});

const HEIGHT = 0.5;

function fakeGame() {
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 5000);
  camera.position.set(0, 3, 6);
  camera.lookAt(0, HEIGHT, 0);
  camera.updateMatrixWorld();
  const scene = new THREE.Scene();
  const drawn = [];
  const clear = { color: new THREE.Color(0x123456), alpha: 1 };
  const renderer = {
    drawn, clear, target: null, shadowMap: { autoUpdate: true },
    getRenderTarget() { return this.target; },
    setRenderTarget(target) { this.target = target; },
    getClearColor: (color) => color.copy(clear.color),
    getClearAlpha: () => clear.alpha,
    setClearColor(color, alpha) { clear.color.set(color); clear.alpha = alpha; },
    render(sc, eye) { drawn.push({ target: this.target, eye, isClear: clear.alpha === 0 && !sc.background, hidden: sc.children.filter((o) => !o.visible) }); },
  };
  return { camera, scene, renderer, quality: 'high', world: { group: new THREE.Group(), ground: null }, beforeDraw: [] };
}

function pool(game, { z = 0 } = {}) {
  const water = still.stillWater({ half: [1.5, 1] });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 2).rotateX(-Math.PI / 2), water);
  mesh.position.set(0, HEIGHT, z);
  game.scene.add(mesh);
  mesh.updateMatrixWorld();
  return { water, mesh, see: () => water.onBeforeRender(null, null, null, null, mesh) };
}

/** Une bête au bord de l'eau : un corps à squelette, et sa crinière. */
function animal(game, x = 1) {
  const body = Object.assign(new THREE.Mesh(), { isSkinnedMesh: true });
  const mane = new THREE.Mesh(undefined, gfxModule.keepFrameAlpha(new THREE.MeshStandardMaterial()));
  const root = new THREE.Group().add(body, mane);
  root.position.set(x, 0, -2);
  game.scene.add(root);
  root.updateMatrixWorld();
  return { root, mane };
}

describe('vrai miroir d\'eau', () => {
  let game;
  let mirror;
  let horse;
  beforeEach(() => {
    game = fakeGame();
    horse = animal(game);
    mirror = new planar.PlanarWater();
    gfx.fine.value = 1;
  });
  afterEach(() => { still.waterWatch.seen = null; });

  it('un objet se reflète là où son image tombe sur l\'eau', () => {
    const { water, see } = pool(game);
    see();
    mirror.update(game);
    const { uPlane, uPlanar } = water.userData.basin;
    expect(uPlanar.value).toBe(1);
    const thing = new THREE.Vector3(0.2, 1.4, -0.9);
    // (l'image de l'objet sous l'eau, et l'endroit où le regard qui y va traverse la surface)
    const image = new THREE.Vector3(thing.x, 2 * HEIGHT - thing.y, thing.z);
    const eye = game.camera.position;
    const spot = eye.clone().lerp(image, (eye.y - HEIGHT) / (eye.y - image.y));
    const [a, b] = [thing, spot].map((p) => new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(uPlane.value));
    expect(a.x / a.w).toBeCloseTo(b.x / b.w, 4);
    expect(a.y / a.w).toBeCloseTo(b.y / b.w, 4);
    expect(b.x / b.w).toBeGreaterThan(0);
    expect(b.x / b.w).toBeLessThan(1);
  });

  it('ce qui est sous l\'eau n\'est pas dessiné', () => {
    pool(game).see();
    mirror.update(game);
    const [{ eye }] = game.renderer.drawn;
    const clip = (y) => new THREE.Vector4(0, y, 0, 1).applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix);
    const [above, below] = [clip(HEIGHT + 0.4), clip(HEIGHT - 0.4)];
    expect(above.z).toBeGreaterThan(-above.w);
    expect(below.z).toBeLessThan(-below.w);
  });

  it('seuls les vivants y sont dessinés, sur un fond transparent, crinière comprise', () => {
    const { mesh, see } = pool(game);
    const wall = new THREE.Mesh();
    game.scene.add(wall);
    game.scene.background = new THREE.Color(0xffffff);
    const alphas = [];
    const { render } = game.renderer;
    game.renderer.render = function draw(...a) { alphas.push(horse.mane.material.blendSrcAlpha); render.apply(this, a); };
    see();
    mirror.update(game);
    const [{ hidden, isClear }] = game.renderer.drawn;
    expect(hidden).toEqual([mesh, wall]);
    expect(isClear).toBe(true);
    expect(alphas).toEqual([THREE.OneFactor]);
    expect(horse.mane.material.blendSrcAlpha).toBe(THREE.ZeroFactor);
    expect(game.scene.background.getHex()).toBe(0xffffff);
  });

  it('personne au bord : aucun dessin', () => {
    horse.root.position.x = 40;
    horse.root.updateMatrixWorld();
    const { water, see } = pool(game);
    see();
    mirror.update(game);
    expect(game.renderer.drawn).toHaveLength(0);
    expect(water.userData.basin.uPlanar.value).toBe(0);
  });

  it('une image sur deux, seulement l\'eau proche et à l\'écran, rien quand les effets fins sont éteints', () => {
    const { water, see } = pool(game);
    for (let i = 0; i < 4; i++) { see(); mirror.update(game); }
    expect(game.renderer.drawn.length).toBeLessThanOrEqual(3);
    mirror.update(game); // (elle n'est plus à l'écran)
    expect(water.userData.basin.uPlanar.value).toBe(0);
    const count = game.renderer.drawn.length;
    pool(game, { z: -40 }).see();
    mirror.update(game);
    gfx.fine.value = 0;
    see();
    mirror.update(game);
    expect(game.renderer.drawn).toHaveLength(count);
  });

  it('remet le jeu comme il était, même si le dessin échoue', () => {
    const { mesh, see } = pool(game);
    const aim = () => {};
    game.scene.onBeforeRender = aim;
    game.renderer.render = () => { throw new Error('carte graphique perdue'); };
    see();
    expect(() => mirror.update(game)).toThrow();
    expect(mesh.visible).toBe(true);
    expect(game.renderer.target).toBe(null);
    expect(game.renderer.clear.alpha).toBe(1);
    expect(horse.mane.material.blendSrcAlpha).toBe(THREE.ZeroFactor);
    expect(game.renderer.shadowMap.autoUpdate).toBe(true);
    expect(game.scene.matrixWorldAutoUpdate).toBe(true);
    expect(game.scene.onBeforeRender).toBe(aim);
  });

  it('jamais sur un téléphone', () => {
    still.waterWatch.seen = null;
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    planar.mirrorWaters(game);
    expect(game.beforeDraw).toHaveLength(0);
    expect(still.waterWatch.seen).toBe(null);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    planar.mirrorWaters({ ...game, quality: 'low' });
    expect(game.beforeDraw).toHaveLength(0);
    planar.mirrorWaters(game);
    expect(game.beforeDraw).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});
