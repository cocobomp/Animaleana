// ▶️ Toucher sa partie : « La ferme se prépare… » est à l'écran AVANT que la ferme se construise (la construction occupe
// la page plusieurs secondes), et y reste jusqu'à la première image (src/ui/playProfile.js, src/ui/warmCover.js).

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { playProfile } from '../src/ui/playProfile.js';
import { openWarmCover } from '../src/ui/warmCover.js';
import { installFakeDom } from './helpers/fakeDom.js';

const LEA = { id: 'lea', name: 'Léa' };
const FADE_MS = 300;

const veils = () => document.body.findAll('warm-cover').length;
const barScale = () => Number(/scaleX\(([\d.]+)\)/.exec(document.body.findAll('warm-cover-bar')[0].style.transform)[1]);
const faded = () => new Promise((r) => setTimeout(r, FADE_MS));

beforeEach(() => {
  installFakeDom();
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0));
});
afterAll(() => vi.unstubAllGlobals());

describe('ouvrir une partie', () => {
  it('le voile est là dès le toucher, avant la construction de la ferme ; il part ensuite', async () => {
    let seen = null;
    const start = vi.fn(() => { seen = veils(); });
    const done = playProfile({ game: { start } }, LEA);
    expect(veils()).toBe(1);
    expect(start).not.toHaveBeenCalled(); // (le voile doit être peint d'abord)
    await done;
    expect(start).toHaveBeenCalledWith(LEA);
    expect(seen).toBe(1);
    await faded();
    expect(veils()).toBe(0);
  });

  it('la préparation de la première image garde le même voile, et la barre ne recule pas', async () => {
    let warm = null;
    await playProfile({ game: { start: () => { warm = openWarmCover(); } } }, LEA);
    await faded();
    expect(veils()).toBe(1);
    const built = barScale();
    warm.set(0.05);
    expect(barScale()).toBe(built);
    warm.set(0.8);
    expect(barScale()).toBe(0.8);
    warm.close();
    warm.close(); // (une deuxième fois : sans effet)
    await faded();
    expect(veils()).toBe(0);
  });

  it('modèles 3D encore en route : le voile reste jusqu\'à ce que la partie démarre', async () => {
    let arrive;
    const game = { opening: null, modelsReady: new Promise((r) => { arrive = r; }), start(p) { this.opening = p; } };
    const done = playProfile({ game }, LEA);
    await faded();
    expect(veils()).toBe(1);
    arrive();
    await done;
    await faded();
    expect(veils()).toBe(0);
  });

  it('deux touchers de suite : une seule ouverture', async () => {
    const start = vi.fn();
    const ui = { game: { start } };
    await Promise.all([playProfile(ui, LEA), playProfile(ui, LEA)]);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('une ouverture ratée ne laisse ni voile ni bouton bloqué', async () => {
    const start = vi.fn().mockImplementationOnce(() => { throw new Error('raté'); });
    const ui = { game: { start } };
    await expect(playProfile(ui, LEA)).rejects.toThrow('raté');
    await faded();
    expect(veils()).toBe(0);
    await playProfile(ui, LEA);
    expect(start).toHaveBeenCalledTimes(2);
  });
});

describe('une préparation rapide', () => {
  it('ne fait pas clignoter de voile', async () => {
    openWarmCover().close();
    await faded();
    expect(veils()).toBe(0);
  });
});
