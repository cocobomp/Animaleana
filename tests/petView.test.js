// L'animal vivant de « Mon vrai animal » (src/game/petView/petView.js), avec un vrai Jack Russell et un faux rendu : où le doigt
// se pose, où va la caméra, et l'échange d'un animal contre un autre.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildPetModel, loadPets } from './fixtures/petStage.js';

vi.mock('../src/game/care/stageFor.js', async (original) => ({ ...(await original()), stageModel: (a) => buildPetModel(a) }));

const SIZE = { w: 390, h: 304 };
const FRAME = 1 / 60;
let M;
let PetView;
let draft;
let onTouch;

const jack = (stage = 'adult') => draft.draftAnimal(draft.newDraft({ species: 'dog', mix: ['jack_russell'], isBreedKnown: true, stage }, () => 0.5));

beforeAll(async () => {
  M = await loadPets();
  ({ PetView } = await import('../src/game/petView/petView.js'));
  draft = await import('../src/sim/petDraft.js');
}, 60000);

beforeEach(() => {
  onTouch = vi.fn();
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

function viewOf(animal = jack(), o = {}) {
  const view = new PetView({ game: null, animal, onTouch, renderer: M.stage.headlessRenderer(), model: buildPetModel(animal), ...o });
  view.resize(SIZE.w, SIZE.h);
  view.stage.ready = true;
  run(view, 0.1);
  return view;
}
function run(view, seconds) {
  for (let t = 0; t < seconds; t += FRAME) {
    view.frame(FRAME);
    view.stage.scene.updateMatrixWorld();
  }
}
/** L'endroit de la toile (0 à 1) où se voit ce point du repère de l'animal. */
function seenAt(view, point) {
  const { stage } = view;
  const p = stage.holder.localToWorld(stage.holder.position.clone().fromArray(point).divide(stage.holder.scale));
  stage.camera.updateMatrixWorld();
  p.project(stage.camera);
  return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
}

describe('le doigt sur sa peau', () => {
  it("au milieu de l'image, c'est lui ; dans le coin, personne", () => {
    const view = viewOf();
    view.touch({ x: 0.5, y: 0.52 });
    expect(onTouch).toHaveBeenCalledTimes(1);
    expect(onTouch.mock.calls[0][0]).toMatchObject({ index: -1, at: [expect.any(Number), expect.any(Number), expect.any(Number)] });
    view.touch({ x: 0.02, y: 0.02 });
    expect(onTouch).toHaveBeenCalledTimes(1);
    view.dispose();
  });

  it("une tache posée est là où on la voit : on touche son milieu, c'est elle", () => {
    const view = viewOf();
    const mark = { zone: 'side', side: 'left', size: 'm', color: 0x1b1817 };
    view.setMarks({ ...view.stage.a.look, marks: [mark] });
    view.visit(mark);
    run(view, 1.5);
    view.touch(seenAt(view, view.centreOf(mark)));
    expect(onTouch.mock.lastCall[0]).toMatchObject({ zone: 'side', side: 'left', index: 0 });
    view.dispose();
  });
});

describe('aller voir une tache', () => {
  it('un petit a une grosse tête : on s\'en approche moins', () => {
    const ear = { zone: 'ear', side: 'left', size: 'm', color: 0x1b1817 };
    const [far, near] = ['baby', 'adult'].map((stage) => {
      const view = viewOf(jack(stage));
      view.visit(ear);
      run(view, 1.5);
      const { zoom } = view.orbit;
      view.dispose();
      return zoom;
    });
    expect(far).toBeGreaterThan(1.2);
    expect(far).toBeLessThan(near * 0.85);
  });

  it('en ouvrant, on le voit du côté de ses taches', () => {
    const animal = jack();
    animal.look.marks = [{ zone: 'side', side: 'right', size: 'm', color: 0x1b1817 }];
    for (const [a, side] of [[jack(), 'left'], [animal, 'right']]) {
      const view = viewOf(a);
      expect(view.orbit.seenSide).toBe(side);
      view.dispose();
    }
  });

  it("elle se place près du milieu, puis, sans rien faire, on revoit tout l'animal", () => {
    const view = viewOf();
    const ear = { zone: 'ear', side: 'right', size: 'm', color: 0x1b1817 };
    view.visit(ear);
    run(view, 2);
    expect(view.orbit.seenSide).toBe('right');
    const at = seenAt(view, view.centreOf(ear));
    expect(Math.abs(at.x - 0.5)).toBeLessThan(0.2);
    expect(Math.abs(at.y - 0.42)).toBeLessThan(0.25);
    run(view, 3);
    expect(view.orbit.zoom).toBeCloseTo(1, 1);
    view.dispose();
  });

  it("le doigt a pris la main : la caméra ne recule plus toute seule", () => {
    const view = viewOf();
    view.visit({ zone: 'back', side: 'both' });
    view.stay();
    run(view, 4);
    expect(view.orbit.zoom).toBeGreaterThan(1.1);
    view.dispose();
  });
});

describe('un autre animal à sa place', () => {
  it("l'ancien reste jusqu'à ce que le nouveau soit prêt ; plusieurs demandes : seule la dernière arrive", async () => {
    const view = viewOf();
    const { holder } = view.stage;
    const seat = vi.spyOn(view.stage, 'seat');
    const [first, second, last] = [jack('young'), jack('senior'), jack('baby')];
    const done = view.show(first);
    view.show(second);
    view.show(last);
    await done;
    expect(seat.mock.calls.map(([o]) => o.a)).toEqual([last]);
    expect(view.stage.a).toBe(last);
    expect(view.stage.scene.children).not.toContain(holder);
    expect(view.stage.holder.visible).toBe(true);
    run(view, 0.2);
    view.touch({ x: 0.5, y: 0.52 });
    expect(onTouch).toHaveBeenCalled();
    view.dispose();
  });

  it('fermé en plein échange : rien ne casse', async () => {
    const view = viewOf();
    const done = view.show(jack('baby'));
    view.dispose();
    view.dispose();
    await expect(done).resolves.not.toThrow();
  });
});
