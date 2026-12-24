// 🧭 L'écran « Voyager » : les lieux en photos (src/ui/placeCards.js), les portraits de ceux qui viennent
// (src/ui/travelBring.js), et ce qui peut y aller d'abord (openTravel, src/ui/panels.js).
import { existsSync, statSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { PLACE_IDS } from '../src/sim/places.js';
import { installFakeDom } from './helpers/fakeDom.js';

vi.mock('../src/game/thumbScenes.js', async (original) => ({ ...(await original()), thumb: (game, spec, opts) => ({ spec, opts, isThumb: true }) }));

const MAX_PHOTO_BYTES = 60_000;
let placeCard;
let bringPicker;
beforeAll(async () => {
  installFakeDom();
  ({ placeCard } = await import('../src/ui/placeCards.js'));
  ({ bringPicker } = await import('../src/ui/travelBring.js'));
}, 60000);

const flat = (el) => [el, ...(el?.children ?? []).flatMap(flat)];
const isButton = (el) => el?.tagName?.toLowerCase() === 'button';
const press = (el) => { for (const run of el.listeners.click) run({ type: 'click' }); };
const words = (el) => flat(el).map((n) => n?.textContent ?? '').join(' ');

describe('🧭 les lieux en photos', () => {
  it('chaque lieu a sa photo, assez légère pour un téléphone', () => {
    for (const id of PLACE_IDS) {
      const file = new URL(`../src/ui/assets/places/${id}.webp`, import.meta.url);
      expect(existsSync(file), id).toBe(true);
      expect(statSync(file).size, id).toBeLessThan(MAX_PHOTO_BYTES);
      expect(flat(placeCard(id, {})).find((el) => el?.tagName?.toLowerCase() === 'img').getAttribute('src'), id).toContain(id);
    }
  });

  it('on ne peut pas choisir le lieu où l\'on est ; le lieu choisi est annoncé', () => {
    const onClick = vi.fn();
    const here = placeCard('maison', { note: 'Tu es ici', isHere: true, isHome: true, onClick });
    expect(here.disabled).toBe(true);
    expect(words(here)).toContain('🏠');
    const japan = placeCard('japon', { note: '9669 km', isSelected: true, onClick });
    expect(japan.disabled).toBe(false);
    expect(japan.getAttribute('aria-pressed')).toBe('true');
    expect(words(japan)).toContain('9669 km');
    press(japan);
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('🧭 qui vient en voyage', () => {
  const herd = (n) => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, name: `Nom ${i}`, species: 'dog', breed: 'inconnue', look: {} }));
  const open = (animals, bring) => {
    const ui = { game: {}, renderPanel: vi.fn() };
    const state = { bring: new Set(bring) };
    const buttons = () => bringPicker(ui, animals, state).flatMap(flat).filter(isButton);
    return { ui, state, buttons, face: (i) => buttons().filter((b) => b.classList.contains('pet-face'))[i] };
  };

  it('un portrait touché reste à la maison, touché encore il revient', () => {
    const { ui, state, face } = open(herd(3), ['a0', 'a1', 'a2']);
    expect(face(1).getAttribute('aria-pressed')).toBe('true');
    press(face(1));
    expect([...state.bring]).toEqual(['a0', 'a2']);
    expect(ui.renderPanel).toHaveBeenCalledOnce();
    expect(face(1).getAttribute('aria-pressed')).toBe('false');
    press(face(1));
    expect([...state.bring]).toEqual(['a0', 'a1', 'a2']);
  });

  it('« Personne », puis « Tout le monde »', () => {
    const { state, buttons } = open(herd(4), ['a0']);
    const [everyone, nobody] = buttons();
    press(nobody);
    expect(state.bring.size).toBe(0);
    press(everyone);
    expect(state.bring.size).toBe(4);
  });

  it('sur deux rangs quand ils sont nombreux', () => {
    const strip = (n) => bringPicker({ game: {} }, herd(n), { bring: new Set() }).find((el) => el.classList.contains('tb-strip'));
    expect(strip(5).classList.contains('is-double')).toBe(false);
    expect(strip(6).classList.contains('is-double')).toBe(true);
  });
});

describe('🧭 le moyen de transport', () => {
  it('ce qui peut y aller vient d\'abord', async () => {
    const { openTravel } = await import('../src/ui/panels.js');
    let panel;
    const game = {
      isHome: true,
      profile: { place: 'maison', home: 'maison', mode: 'gestion', animals: [] },
      animalsHere: () => [],
      travelOptions: () => [{ mode: 'car', ok: false, reason: 'sea' }, { mode: 'plane', ok: true, hours: 16, cost: 900 }],
    };
    const ui = { game, renderPanel: vi.fn(), openPanel: (p) => { panel = p; }, panelEl: { querySelector: () => null } };
    openTravel(ui);
    press(panel.render().flatMap(flat).find((el) => el?.classList?.contains('place-card') && !el.disabled));
    const modes = panel.render().flatMap(flat).filter((el) => el?.classList?.contains('mode'));
    expect(modes.map((el) => el.disabled)).toEqual([false, true]);
  }, 60000);
});
