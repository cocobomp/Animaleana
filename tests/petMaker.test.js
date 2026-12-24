// L'écran de « Mon vrai animal » (src/ui/petMaker.js), joué sans navigateur : ce qu'il écrit, ce qu'il touche, ce qu'il annule.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeEl, installFakeDom } from './helpers/fakeDom.js';

installFakeDom({ width: 390, height: 750 });
Object.assign(FakeEl.prototype, {
  prepend(...nodes) { this.replaceChildren(...nodes, ...this.children); },
  contains(node) { return node === this || this.children.some((c) => c.contains?.(node)); },
  querySelector(selector) { return selector.startsWith('.') ? this.findAll(selector.slice(1))[0] ?? null : null; },
  blur() {},
  focus() {},
});
globalThis.ResizeObserver = class { observe() {} disconnect() {} };

const view = {
  canvas: null, orbit: { seenSide: 'left' }, open: vi.fn(async () => {}), resize: vi.fn(), setMarks: vi.fn(), show: vi.fn(), visit: vi.fn(), portrait: vi.fn(() => null), dispose: vi.fn(),
};
const openPetView = vi.fn(async () => view);
vi.mock('../src/game/petView/openPetView.js', () => ({ openPetView: (o) => openPetView(o) }));
vi.mock('../src/game/thumbScenes.js', () => ({ thumb: (_, spec) => Object.assign(new FakeEl('img'), { spec }), lookSig: JSON.stringify }));

const { fixPet, makePet } = await import('../src/ui/openPetMaker.js');
const { setLang, t } = await import('../src/i18n.js');
const { MARK_COLOURS } = await import('../src/sim/ownMarks.js');
const { resolveLook } = await import('../src/sim/baseLook.js');
const { ICON_SHAPES } = await import('../src/ui/iconShapes.js');

const JACK = { species: 'dog', mix: ['jack_russell'], isBreedKnown: true };

function fakeUi() {
  const ui = {
    game: { welcomePet: vi.fn(() => ({ id: 'nova' })), repaintPet: vi.fn() }, prompt: vi.fn(async () => 'Nova'), closePanel: vi.fn(() => ui.panel.onClose?.()),
    openPanel: (panel) => { ui.panel = panel; }, setPanelTitle: vi.fn(),
  };
  return ui;
}

/** L'écran ouvert, et de quoi s'en servir comme un enfant. */
async function opened(pet = JACK, o = {}) {
  const ui = fakeUi();
  await makePet(ui, pet, o);
  return { ui, ...driverOf(ui.panel.petMaker) };
}

function driverOf(maker) {
  const byKey = (key) => {
    const walk = (n) => [n, ...(n.children ?? []).flatMap(walk)];
    return walk(maker.root).find((n) => n.attrs?.['data-key'] === key) ?? null;
  };
  const press = (key) => byKey(key).listeners.click[0]({ stopPropagation() {} });
  const write = (words) => {
    const form = maker.root.findAll('mk-ask')[0];
    byKey('words').value = words;
    form.listeners.submit[0]({ preventDefault() {} });
  };
  const says = () => maker.root.findAll('mk-say').at(-1)?.textContent ?? '';
  const marks = () => maker.draft.marks.map(({ zone, side, color }) => [zone, side, color]);
  return { maker, byKey, press, write, says, marks };
}

beforeEach(() => {
  setLang('fr');
  vi.clearAllMocks();
  view.orbit.seenSide = 'left';
  view.canvas = new FakeEl('canvas');
});

describe('« tu as oublié une tache noire sur l\'oreille »', () => {
  it("la tache est là tout de suite, sans refaire l'animal, et on va la voir", async () => {
    const { write, marks, says } = await opened();
    write("tu as oublié une tache noire sur l'oreille");
    expect(marks()).toEqual([['ear', 'left', MARK_COLOURS.black]]);
    expect(view.setMarks).toHaveBeenCalledTimes(1);
    expect(view.show).not.toHaveBeenCalled();
    expect(view.visit.mock.lastCall[0]).toMatchObject({ zone: 'ear', side: 'left' });
    expect(says()).toMatch(/noire.*oreille/);
  });

  it("l'oreille dont il parle est celle qu'il voit", async () => {
    view.orbit.seenSide = 'right';
    const { write, marks } = await opened();
    write("une tache noire sur l'oreille");
    expect(marks()[0][1]).toBe('right');
  });

  it('sans la couleur : le jeu la demande, une pastille répond', async () => {
    const { write, press, marks, maker } = await opened();
    write('une tache sur le dos');
    expect(marks()).toEqual([]);
    expect(maker.message).toBe(t('mk_noColour'));
    const black = maker.root.findAll('mk-dots')[0].children.find((dot) => dot.attrs['aria-label'] === t('mk_black'));
    black.listeners.click[0]({});
    expect(marks()).toEqual([['back', 'both', expect.any(Number)]]);
    press('undo');
    expect(marks()).toEqual([]);
  });

  it("sans l'endroit : le jeu dit de toucher, le doigt répond, avec la couleur dite", async () => {
    const { write, marks, maker } = await opened();
    write('une tache blanche');
    expect(maker.message).toBe(t('mk_noPlace'));
    maker.touch({ zone: 'thigh', side: 'left', at: [0, 0.1, 0], index: -1 });
    expect(marks()).toEqual([['thigh', 'left', expect.any(Number)]]);
  });

  it('« il est noir et blanc » : le noir est fait, et le jeu demande où est le blanc', async () => {
    const { maker, write, says, marks } = await opened();
    write('il est noir et blanc');
    expect(maker.draft.look.coat).toBe(MARK_COLOURS.black);
    expect(says()).toBe(t('mk_restPlace', { colour: t('mk_white') }));
    maker.touch({ index: -1, zone: 'chest', side: 'both', at: [0, 0, 0.3] });
    expect(marks()).toEqual([['chest', 'both', MARK_COLOURS.white]]);
  });

  it("pas compris : il le dit, et garde sa phrase pour qu'il la corrige", async () => {
    const { write, marks, byKey, says } = await opened();
    write('bonjour');
    expect(marks()).toEqual([]);
    expect(says()).toBe(t('mk_noIdea'));
    expect(byKey('words').attrs.value).toBe('bonjour');
    write('   ');
    expect(marks()).toEqual([]);
  });
});

describe('au doigt', () => {
  const ear = (index) => ({ zone: 'ear', side: 'left', at: [0, 0, 0], index });

  it("une tache là où il touche ; toucher la même la désigne ; la corbeille l'enlève", async () => {
    const { maker, press, marks } = await opened();
    maker.touch(ear(-1));
    expect(marks()).toHaveLength(1);
    maker.touch(ear(0));
    expect(marks()).toHaveLength(1);
    expect(maker.selected).toBe(0);
    press('remove');
    expect(marks()).toEqual([]);
  });

  it('la gomme enlève la tache touchée ; à côté, elle cache le dessin de sa race', async () => {
    const { maker, press, marks } = await opened();
    maker.touch(ear(-1));
    press('eraser');
    maker.touch(ear(0));
    expect(marks()).toEqual([]);
    maker.touch({ zone: 'back', side: 'both', at: [0, 0, 0], index: -1 });
    expect(marks()).toEqual([['back', 'both', maker.draft.look.coat]]);
  });

  it('plus grande, plus petite, de l\'autre côté : la tache suit, et rien ne se perd en annulant', async () => {
    const { maker, press } = await opened();
    maker.touch(ear(-1));
    press('smaller');
    expect(maker.draft.marks[0].size).toBe('s');
    press('other');
    expect(maker.draft.marks[0].side).toBe('right');
    press('undo');
    press('undo');
    expect(maker.draft.marks[0]).toMatchObject({ size: 'm', side: 'left' });
  });

  it("dans les autres onglets, toucher l'animal ne pose rien", async () => {
    const { maker, press, marks } = await opened();
    press('tab-coat');
    maker.touch(ear(-1));
    expect(marks()).toEqual([]);
    expect(view.visit).toHaveBeenCalled();
  });
});

describe('sa race, sa couleur, ses yeux', () => {
  it('le titre dit sa race dès qu\'on la connaît ; une seule robe : rien à choisir', async () => {
    const { ui, maker, press } = await opened({ species: 'goat', mix: ['poitevine'], isBreedKnown: false });
    expect(ui.panel.title()).toBe(maker.firstTitle);
    press('slot-0');
    press('slot-0');
    maker.root.findAll('cross-pick').find((card) => /Alpine/.test(card.textContent)).listeners.click[0]({});
    expect(ui.setPanelTitle.mock.lastCall[0]).toMatch(/Alpine/);
    expect(['breed', 'coat', 'spots', 'self'].every((tab) => maker.controls.findAll('mk-tabs')[0].children.length === 4 && tab)).toBe(true);
  });

  it('chaque espèce a son icône dans les onglets', async () => {
    for (const [species, breed] of [['goat', 'poitevine'], ['cow', 'holstein'], ['sheep', 'ouessant'], ['rabbit', 'angora'], ['cat', 'persan'], ['horse', 'frison']]) {
      const { byKey } = await opened({ species, mix: [breed], isBreedKnown: true });
      expect(Object.keys(ICON_SHAPES), species).toContain(byKey('tab-self').children[0].attrs.n);
    }
  });

  it("changer l'âge ou la couleur refait l'animal ; ses taches restent", async () => {
    const { maker, press, write } = await opened();
    write('une tache noire sur le dos');
    press('tab-self');
    press('stage-baby');
    expect(view.show).toHaveBeenCalledTimes(1);
    expect(maker.draft.marks).toHaveLength(1);
    press('tab-coat');
    press('darker');
    expect(maker.draft.marks).toHaveLength(1);
    expect(view.show).toHaveBeenCalledTimes(2);
  });

  it("un œil bleu : un seul, celui qu'on voit", async () => {
    const { maker, press } = await opened();
    press('tab-coat');
    press('one-eye');
    press('eye-blue');
    expect(maker.draft.look.eye).not.toBe(maker.draft.look.eye2 ?? maker.draft.look.eye);
    expect(view.visit.mock.lastCall[0]).toMatchObject({ zone: 'eye', side: 'left' });
  });

  it('une vache : pas de couleur des yeux à choisir, et la phrase le dit', async () => {
    const { byKey, press, write, maker } = await opened({ species: 'cow', mix: ['holstein'], isBreedKnown: true });
    write('il a les yeux bleus');
    expect(maker.message).toBe(t('mk_noEyes'));
    press('tab-coat');
    expect(byKey('eye-blue')).toBe(null);
  });
});

describe('le grand bouton', () => {
  it('il demande son nom, puis il vient à la ferme avec ses taches', async () => {
    const { ui, write, press } = await opened();
    write("une tache noire sur l'oreille");
    press('done');
    await vi.waitFor(() => expect(ui.closePanel).toHaveBeenCalled());
    const [pet, name] = ui.game.welcomePet.mock.calls[0];
    expect(name).toBe('Nova');
    expect(pet).toMatchObject({ species: 'dog', stage: 'adult' });
    expect(pet.look.marks).toHaveLength(1);
    expect(view.dispose).toHaveBeenCalled();
  });

  it('il change d\'avis devant le nom : rien n\'est perdu', async () => {
    const { ui, press, marks, write } = await opened();
    write("une tache noire sur l'oreille");
    ui.prompt.mockResolvedValueOnce(null);
    press('done');
    await Promise.resolve();
    expect(ui.game.welcomePet).not.toHaveBeenCalled();
    expect(ui.closePanel).not.toHaveBeenCalled();
    expect(marks()).toHaveLength(1);
  });
});

describe('corriger plus tard', () => {
  it('seulement sa couleur et ses taches ; la ferme le repeint, puis on revient à sa fiche', async () => {
    const ui = fakeUi();
    const animal = { id: 'nova', name: 'Nova', species: 'dog', sex: 'f', ageDays: 900, isRealPet: true, look: resolveLook('dog', 'jack_russell', 0) };
    const back = vi.fn();
    await fixPet(ui, animal, { back });
    const { byKey, press, write } = driverOf(ui.panel.petMaker);
    expect(['tab-breed', 'tab-coat', 'tab-spots', 'tab-self'].map((key) => !!byKey(key))).toEqual([false, true, true, false]);
    write('une tache noire sur le dos');
    press('done');
    const [who, look] = ui.game.repaintPet.mock.calls[0];
    expect(who).toBe(animal);
    expect(look.marks).toHaveLength(1);
    expect(back).toHaveBeenCalled();
    expect(ui.prompt).not.toHaveBeenCalled();
  });
});

describe('sans 3D, ou fermé trop tôt', () => {
  it('pas de vue 3D : une image, refaite à chaque tache', async () => {
    openPetView.mockResolvedValueOnce(null);
    const { maker, write } = await opened();
    const before = maker.stage.still;
    write("une tache noire sur l'oreille");
    expect(maker.stage.still).not.toBe(before);
    expect(maker.stage.still.spec.look.marks).toHaveLength(1);
  });

  it('fermé pendant que le modèle arrive : la vue est rendue tout de suite', async () => {
    let arrive;
    openPetView.mockReturnValueOnce(new Promise((resolve) => { arrive = resolve; }));
    const ui = fakeUi();
    const opening = makePet(ui, JACK);
    ui.closePanel();
    arrive(view);
    await opening;
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(view.open).not.toHaveBeenCalled();
    expect(ui.vxCover ?? 0).toBe(0);
  });
});
