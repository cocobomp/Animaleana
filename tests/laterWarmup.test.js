// Ce que la ferme garde pour après son ouverture (src/game/laterWarmup.js) : un programme à la fois, quand la vue est
// immobile, et jamais dessiné avant d'être prêt.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { warmScene } from '../src/game/farmWarmup.js';
import { LaterWarmup } from '../src/game/laterWarmup.js';
import { ObjectWarmer } from '../src/game/objectWarmup.js';

/** Un faux WebGLRenderer : un programme par matière, prêt quand on le dit ; render passe par renderBufferDirect comme three.js. */
function fakeRenderer({ isParallel = true } = {}) {
  const programs = new Map();
  const drawn = [];
  const state = { scissor: false, polls: 0 };
  const renderer = {
    isWebGLRenderer: true, drawn, programs, isDone: true, shadowMap: { autoUpdate: true, needsUpdate: false }, initTexture() {},
    info: { get programs() { return [...programs.values()]; } },
    properties: { get: (m) => ({ currentProgram: programs.get(m) }) },
    compile(object) {
      object.traverse((o) => {
        if (o.isMesh && !programs.has(o.material)) programs.set(o.material, { program: {}, asked: state.polls, isMade: false, isReady() { return this.isMade ||= renderer.isDone && ++state.polls - this.asked > 3; } });
      });
    },
    renderBufferDirect: (camera, scene, geometry, material, object) => drawn.push(object.name),
    render(scene, camera) {
      scene.traverseVisible((o) => o.isMesh && renderer.renderBufferDirect(camera, scene, o.geometry, o.material, o, null));
    },
    getContext: () => ({
      SIGNALED: 1, isContextLost: () => false, fenceSync: () => ({}), flush() {}, deleteSync() {}, getSyncParameter: () => (isParallel ? 1 : 0),
    }),
    getRenderTarget: () => null, setRenderTarget() {}, getSize: (v) => v.set(8, 8), setScissor() {}, setViewport() {},
    getScissorTest: () => state.scissor, setScissorTest: (on) => { state.scissor = on; },
  };
  return renderer;
}

const mesh = (name, z = 0) => {
  const m = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), { name });
  m.position.z = z;
  return m;
};

function setup(options) {
  const renderer = fakeRenderer(options);
  const room = Object.assign(new THREE.Group(), { visible: false }).add(mesh('lit'), mesh('table'));
  const scene = new THREE.Scene().add(mesh('cour', 5), mesh('grange du fond', -80), room);
  const camera = new THREE.PerspectiveCamera();
  const later = new LaterWarmup(new ObjectWarmer({ renderer, scene, camera }), () => scene.getObjectByName('héroïne'));
  const open = () => warmScene(renderer, scene, camera, { opening: { later, view: { eye: { x: 0, z: 0 }, yaw: 0 } } });
  const play = (seconds, move = () => {}) => {
    for (let s = 0; s < seconds; s += 0.1) {
      move();
      later.frame(0.1);
    }
  };
  const look = () => {
    renderer.drawn.length = 0;
    renderer.render(scene, camera);
    return [...renderer.drawn];
  };
  return { renderer, room, scene, camera, later, open, play, look };
}

describe('LaterWarmup', () => {
  it('à l\'ouverture, ni la pièce fermée ni la grange du fond ne sont préparées ; puis tout l\'est, au calme', async () => {
    const { renderer, later, open, play, look } = setup();
    await open();
    expect([renderer.programs.size, later.pending.size]).toEqual([1, 3]);
    expect(look()).toEqual(['cour']); // (la grange n'est pas dessinée avant d'être prête)
    play(6);
    expect([renderer.programs.size, later.pending.size]).toEqual([4, 0]);
    expect(look()).toEqual(['cour', 'grange du fond']);
  });

  it('une carte graphique qui ne sait pas faire les deux à la fois : la grange du fond est prête avant d\'ouvrir', async () => {
    const { later, open, look } = setup({ isParallel: false });
    await open();
    expect(later.pending.size).toBe(2);
    expect(look()).toEqual(['cour', 'grange du fond']);
  });

  it('vue qui bouge : rien ne se prépare, sauf ce qu\'une image a demandé', async () => {
    const { renderer, room, camera, later, open, play, look } = setup({ isParallel: false });
    await open();
    const walk = () => { camera.position.x += 0.5; };
    play(4, walk);
    expect(later.pending.size).toBe(2);
    room.visible = true;
    expect(look()).not.toContain('lit');
    play(4, walk);
    expect(later.pending.size).toBe(0);
    expect(look()).toContain('lit');
    expect(renderer.programs.size).toBe(4);
  });

  it('un seul programme demandé à la fois, jamais dessiné avant d\'être prêt', async () => {
    const { renderer, room, later, open, play, look } = setup({ isParallel: false });
    await open();
    renderer.isDone = false;
    room.visible = true;
    look();
    play(3);
    expect(renderer.programs.size).toBe(3); // (la cour, la grange, et un seul meuble)
    expect(look()).toEqual(['cour', 'grange du fond']);
    expect(later.isWaiting(room)).toBe(true); // (le voile de la porte reste)
  });

  it('préparé, un objet caché reste caché, et le rendu retrouve sa fonction d\'origine', async () => {
    const { renderer, room, open, play } = setup();
    const plain = renderer.renderBufferDirect;
    await open();
    expect(renderer.renderBufferDirect).not.toBe(plain);
    play(6);
    expect(renderer.renderBufferDirect).toBe(plain);
    expect(room.visible).toBe(false);
  });

  it('ferme quittée : plus rien n\'attend ; objet parti : on l\'oublie', async () => {
    const { renderer, room, later, open, play } = setup();
    await open();
    room.clear();
    play(6);
    expect([renderer.programs.size, later.pending.size]).toEqual([2, 0]);
    later.hold([mesh('neuf')]);
    later.clear();
    expect(later.pending.size).toBe(0);
  });

  it('une visiteuse arrive avant la fin : pas dessinée avant d\'être prête ; l\'enfant, elle, l\'est toujours', async () => {
    const { scene, camera, open, play, look } = setup();
    await open();
    scene.add(mesh('visiteuse'), Object.assign(new THREE.Group(), { name: 'héroïne' }).add(mesh('manteau')));
    expect(look()).toEqual(['cour', 'manteau']);
    play(4, () => { camera.position.x += 0.5; }); // (demandée par une image : elle n'attend pas le calme)
    expect(look()).toContain('visiteuse');
  });
});
