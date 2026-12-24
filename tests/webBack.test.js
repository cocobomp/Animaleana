// ⬅️ Le retour du navigateur (src/ui/webBack.js) : il ferme ce qui est ouvert ; rien d'ouvert, « Encore une fois pour
// quitter » pendant deux secondes, et le retour suivant quitte vraiment, partie sauvée.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { t } from '../src/i18n.js';
import { watchWebBack, LEAVE_MS } from '../src/ui/webBack.js';

/**
 * Un navigateur : la page d'avant, le jeu, et ce que le jeu ajoute à l'historique. forwardMs : le temps que prend
 * history.forward (0 : tout de suite) ; un retour pendant ce temps l'annule, sans rien faire d'autre (comme Chrome).
 */
function browser({ state = null, navigator = {}, forwardMs = 0 } = {}) {
  const entries = [{ state, isGame: true }];
  let at = 0;
  let pending = null;
  const heard = {};
  const say = (name, e = {}) => (heard[name] ?? []).forEach((fn) => fn(e));
  const go = (n) => {
    if (at + n >= entries.length) return;
    at += n;
    if (at >= 0) say('popstate', { state: entries[at].state });
  };
  return {
    navigator,
    addEventListener: (name, fn) => (heard[name] ??= []).push(fn),
    history: {
      get state() { return entries[at].state; },
      pushState(next) { entries.splice(at + 1, entries.length, { state: next }); at += 1; },
      forward() {
        if (!forwardMs) go(1);
        else pending = setTimeout(() => { pending = null; go(1); }, forwardMs);
      },
    },
    tap: () => say('click'),
    fakeEscape: () => say('keyup', { isTrusted: false }),
    back() {
      if (!pending) return go(-1);
      clearTimeout(pending);
      pending = null;
      return undefined;
    },
    hasLeft: () => at < 0,
    count: () => entries.length,
  };
}

function farm({ open = [] } = {}) {
  const game = { running: true, saves: 0, save() { this.saves += 1; } };
  const ui = { open, asked: [], words: [], back(opts) { this.asked.push(opts); return !!this.open.pop(); }, toast(...args) { this.words.push(args); } };
  return { ui, game };
}

describe('⬅️ le bouton « retour » du navigateur', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('ferme ce qui est ouvert, l\'un après l\'autre, sans quitter le jeu ni ouvrir le menu', () => {
    const { ui, game } = farm({ open: ['fiche', 'fenêtre'] });
    const win = browser();
    watchWebBack({ ui, game, win });
    win.tap();
    win.back();
    expect(ui.open).toEqual(['fiche']);
    win.back();
    expect(ui.open).toEqual([]);
    expect(win.hasLeft()).toBe(false);
    expect(ui.words).toEqual([]);
    expect(ui.asked).toEqual([{ canOpenMenu: false }, { canOpenMenu: false }]);
  });

  it('rien d\'ouvert : le petit mot, la partie sauvée ; un deuxième retour dans les deux secondes quitte', () => {
    const { ui, game } = farm();
    const win = browser();
    watchWebBack({ ui, game, win });
    win.tap();
    win.back();
    expect(ui.words[0].slice(0, 2)).toEqual([t('hud2_backAgain'), LEAVE_MS]);
    expect(game.saves).toBe(1);
    expect(win.hasLeft()).toBe(false);
    vi.advanceTimersByTime(LEAVE_MS - 100);
    win.back();
    expect(win.hasLeft()).toBe(true);
  });

  it('l\'Échap que le jeu imite pour fermer ne remet pas la garde : le deuxième retour quitte', () => {
    const { ui, game } = farm();
    const win = browser();
    const { back } = ui;
    ui.back = (opts) => { win.fakeEscape(); return back.call(ui, opts); };
    watchWebBack({ ui, game, win });
    win.tap();
    win.back();
    win.back();
    expect(win.hasLeft()).toBe(true);
  });

  it('après les deux secondes, ou si elle touche l\'écran, il faut de nouveau deux retours', () => {
    const { ui, game } = farm();
    const win = browser();
    watchWebBack({ ui, game, win });
    win.tap();
    win.back();
    vi.advanceTimersByTime(LEAVE_MS);
    win.back();
    expect(ui.words).toHaveLength(2);
    win.tap();
    win.back();
    expect(ui.words).toHaveLength(3);
    expect(win.hasLeft()).toBe(false);
    expect(win.count()).toBe(2); // (l'historique ne grossit pas)
  });

  it('deux retours très rapides : la garde revient quand même, le retour suivant ne quitte pas d\'un coup', () => {
    for (const isTouched of [false, true]) {
      const { ui, game } = farm({ open: ['fiche'] });
      const win = browser({ forwardMs: 50 });
      watchWebBack({ ui, game, win });
      win.tap();
      win.back(); // (ferme la fiche)
      win.back(); // (annule le retour sur la garde)
      if (isTouched) win.tap();
      else vi.advanceTimersByTime(400);
      expect(win.history.state?.isBackGuard).toBe(true);
      win.back();
      expect(win.hasLeft()).toBe(false);
      expect(ui.words).toHaveLength(1);
    }
  });

  it('page rechargée : la garde est encore là, on n\'en pose pas une deuxième', () => {
    const { ui, game } = farm({ open: ['fiche'] });
    const win = browser({ state: { isBackGuard: true } });
    watchWebBack({ ui, game, win });
    win.tap();
    expect(win.count()).toBe(1);
  });

  it('sans un toucher, on ne pose rien : le navigateur ignorerait cette entrée', () => {
    const { ui, game } = farm();
    const win = browser();
    watchWebBack({ ui, game, win });
    expect(win.count()).toBe(1);
    win.back();
    expect(win.hasLeft()).toBe(true);
  });

  it('iPhone, jeu posé sur l\'écran d\'accueil : pas de bouton retour, rien à garder', () => {
    const { ui, game } = farm();
    const win = browser({ navigator: { standalone: true } });
    watchWebBack({ ui, game, win });
    win.tap();
    expect(win.count()).toBe(1);
  });
});
