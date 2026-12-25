// Un animal qui arrive en pleine partie est préparé avant d'être montré (src/game/objectWarmup.js, AnimalEntity.comeIn) : ses
// programmes attendus sans bloquer, un maillage par image dans un pixel, puis il paraît ; son ancien modèle le remplace.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import { AnimalEntity } from '../src/game/AnimalEntity.js';
import { ObjectWarmer } from '../src/game/objectWarmup.js';

/** Un faux WebGLRenderer : un programme par matière, prêt au bout de quelques essais. */
function fakeRenderer({ readyAfter = 2 } = {}) {
  const programs = new Map();
  const drawn = [];
  const target = { now: null };
  return {
    isWebGLRenderer: true, drawn, programs, shadowMap: { autoUpdate: true, needsUpdate: true }, info: { programs: [] }, initTexture() {},
    properties: { get: (m) => ({ currentProgram: programs.get(m) }) },
    compile(object) {
      object.traverse((o) => {
        if (!o.isMesh || programs.has(o.material)) return;
        let polls = 0;
        programs.set(o.material, { program: {}, isReady: () => ++polls >= readyAfter });
      });
    },
    render(scene) {
      const seen = [];
      scene.traverseVisible((o) => o.isMesh && seen.push(o.name));
      drawn.push({ seen, target: target.now, shadows: this.shadowMap.autoUpdate });
    },
    getRenderTarget: () => target.now, setRenderTarget: (t) => { target.now = t; },
    getSize: (v) => v.set(800, 600), setScissorTest() {}, setScissor() {}, setViewport() {},
  };
}

const mesh = (name, material = new THREE.MeshBasicMaterial()) => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), material), { name });

function setup(options) {
  const renderer = fakeRenderer(options);
  const scene = new THREE.Scene().add(mesh('grange'));
  const body = new THREE.Group().add(mesh('corps'), mesh('œil'));
  scene.add(body);
  return { renderer, scene, body, warmer: new ObjectWarmer({ renderer, scene, camera: new THREE.PerspectiveCamera(), target: () => 'finition' }) };
}

describe('ObjectWarmer', () => {
  it('un maillage par image, seul, dans la cible de la ferme, sans toucher aux ombres ; puis tout est remis', async () => {
    const { renderer, body, warmer } = setup();
    body.visible = false;
    await warmer.warm(body);
    expect(renderer.drawn).toEqual([{ seen: ['corps'], target: 'finition', shadows: false }, { seen: ['œil'], target: 'finition', shadows: false }]);
    expect(body.visible).toBe(false);
    expect(renderer.getRenderTarget()).toBeNull();
    expect(renderer.shadowMap).toEqual({ autoUpdate: true, needsUpdate: true });
  });

  it('un deuxième animal pareil : rien à préparer, il se montre tout de suite', async () => {
    const { renderer, body, scene, warmer } = setup();
    await warmer.warm(body);
    const twin = new THREE.Group().add(mesh('jumeau', body.children[0].material));
    scene.add(twin);
    expect(warmer.warm(twin)).toBeNull();
    expect(renderer.drawn).toHaveLength(2);
  });

  it('les programmes de la ferme déjà préparée sont connus', () => {
    const { renderer, body, warmer } = setup();
    renderer.compile(body);
    renderer.info.programs = [...renderer.programs.values()];
    warmer.learn();
    expect(warmer.warm(body)).toBeNull();
  });

  it('des bêtes arrivées l\'une après l\'autre se préparent ensemble, une fois la dernière là', async () => {
    const { renderer, body, scene, warmer } = setup();
    let more = true;
    warmer.isMoreComing = () => more;
    const first = warmer.warm(body);
    expect(renderer.programs.size).toBe(0);
    const last = new THREE.Group().add(mesh('dernière'));
    scene.add(last);
    more = false;
    expect(warmer.warm(last)).toBe(first);
    await first;
    expect(renderer.drawn.map((d) => d.seen[0])).toEqual(['corps', 'œil', 'dernière']);
    expect(warmer.warm(last)).toBeNull();
  });

  it('une puce lente met dix secondes : il n\'est pas dessiné avant', async () => {
    vi.useFakeTimers();
    try {
      const { renderer, body, warmer } = setup({ readyAfter: 600 }); // (un essai toutes les 16 ms)
      const ready = warmer.warm(body);
      await vi.advanceTimersByTimeAsync(9000);
      expect(renderer.drawn).toEqual([]);
      await vi.advanceTimersByTimeAsync(12000);
      await ready;
      expect(renderer.drawn).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('parti pendant l\'attente, ou programme libéré : on ne l\'attend plus', async () => {
    const { renderer, body, warmer } = setup({ readyAfter: 1e9 });
    const ready = warmer.warm(body);
    body.removeFromParent();
    for (const program of renderer.programs.values()) program.program = undefined;
    await ready;
    expect(renderer.drawn).toHaveLength(0);
  });
});

describe('AnimalEntity.comeIn', () => {
  /** Ce qu'il faut d'un animal pour arriver : sa racine, son modèle, et la ferme qui prépare. */
  function newcomer() {
    let done;
    const ready = new Promise((r) => { done = r; });
    const e = Object.create(AnimalEntity.prototype);
    Object.assign(e, { root: new THREE.Group(), scaleGroup: new THREE.Group(), waitingReal: false, isWarming: false, world: { warmModel: () => ready } });
    e.root.add(e.scaleGroup);
    return { e, finish: async () => { done(); await ready; await null; } };
  }

  it('caché le temps de la préparation, puis montré', async () => {
    const { e, finish } = newcomer();
    e.comeIn();
    expect([e.scaleGroup.visible, e.isComing]).toEqual([false, true]);
    await finish();
    expect([e.scaleGroup.visible, e.isComing]).toEqual([true, false]);
  });

  it('refait en pleine partie : son ancien modèle reste là en attendant', async () => {
    const { e, finish } = newcomer();
    const old = new THREE.Group();
    e.comeIn(old);
    expect([old.parent, e.scaleGroup.visible, e.isComing]).toEqual([e.root, false, false]);
    await finish();
    expect([old.parent, e.scaleGroup.visible]).toEqual([null, true]);
  });

  it('son ancien modèle n\'est rendu qu\'une fois remplacé : ses programmes servent encore', async () => {
    const { e, finish } = newcomer();
    const dispose = vi.fn();
    e.oldModels = [{ root: new THREE.Group(), dispose }];
    e.comeIn(new THREE.Group());
    expect(dispose).not.toHaveBeenCalled();
    await finish();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('rien à préparer, ou rangé dans la maison : il ne change pas', () => {
    const { e } = newcomer();
    e.world = { warmModel: () => null };
    e.comeIn();
    expect([e.scaleGroup.visible, e.isComing]).toEqual([true, false]);
    e.world = { warmModel: () => { throw new Error('appelé'); } };
    e.root.visible = false;
    e.comeIn();
    expect(e.scaleGroup.visible).toBe(true);
  });
});
