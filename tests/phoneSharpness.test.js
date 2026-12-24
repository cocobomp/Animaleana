// La netteté de l'image sur téléphone (src/game/phoneSharpness.js) : elle monte tant que l'appareil suit, et s'en souvient.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SHARP_RATIO, SLOW_KEY } from '../src/game/pixelBudget.js';
import { keepLevel, phoneDetail } from '../src/game/phoneDetail.js';
import { PhoneSharpness } from '../src/game/phoneSharpness.js';
import { FULL_SCENERY, RICH_SHARES, SHARP_RATIOS } from '../src/game/sceneryDetail.js';
import { slowGames } from '../src/game/slowGames.js';

const SETUP = { ratio: SHARP_RATIO, msaa: true, budget: true };
const LIGHT_SETUP = { ratio: SHARP_RATIO, msaa: false, budget: false };
const SHARPEST = SHARP_RATIOS.at(-1);

let store;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

/** Une partie sur un téléphone à 3 pixels par point. cadence : écart entre deux images derrière le voile (ms). */
function openGame({ setup = SETUP, isNotedSlow = false, cadence = 16.7 } = {}) {
  const renderer = {
    ratio: setup.ratio,
    getPixelRatio() { return this.ratio; },
    setPixelRatio(r) { this.ratio = r; },
    getContext: () => ({ readPixels: () => {} }),
  };
  const world = { detail: phoneDetail(3), matchPixelRatio: vi.fn(), matchDetail: vi.fn() };
  const sharpness = new PhoneSharpness({ renderer, world, setup, isNotedSlow });
  for (let i = 0; i < 20; i++) sharpness.rest(i * cadence);
  sharpness.begin();
  /** Joue seconds secondes, à costMs(ratio) par image. Renvoie vrai si le téléphone a été trouvé trop lent. */
  const play = (seconds, costMs) => {
    let isTooSlow = false;
    for (let t = 0; t < seconds;) {
      const dt = costMs(renderer.ratio) / 1000;
      t += dt;
      if (world.detail.frame(dt)) keepLevel(world.detail.level);
      isTooSlow = sharpness.frame(dt) || isTooSlow;
    }
    return isTooSlow;
  };
  /** Pareil, quand l'écran espace les images de gapMs et qu'une image demande workMs(ratio) de travail. */
  const playCapped = (seconds, gapMs, workMs) => {
    let clock = 0;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => clock);
    for (let t = 0; t < seconds; t += gapMs / 1000) {
      if (world.detail.frame(gapMs / 1000) && !world.detail.isSaving) keepLevel(world.detail.level);
      sharpness.frame(gapMs / 1000);
      clock += workMs(renderer.ratio);
      sharpness.drawn();
    }
    spy.mockRestore();
  };
  /** L'essai derrière le voile, où une image coûte workMs(ratio). */
  const tryOut = (workMs) => {
    let clock = 0;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => clock);
    sharpness.tryOut(() => { clock += workMs(renderer.ratio); });
    spy.mockRestore();
  };
  return { renderer, world, play, playCapped, tryOut };
}
const always = (ms) => () => ms;

describe('netteté sur téléphone', () => {
  it('un téléphone récent finit à 2 pixels par point, et repart de là la fois d\'après', () => {
    const first = openGame();
    expect(first.renderer.ratio).toBe(SHARP_RATIO);
    expect(first.play(90, always(16.7))).toBe(false);
    expect(first.renderer.ratio).toBe(SHARPEST);
    expect(first.world.matchPixelRatio).toHaveBeenCalled();
    const next = openGame();
    next.play(1, always(16.7));
    expect(next.renderer.ratio).toBe(SHARPEST);
  });

  it('un téléphone moyen s\'arrête au dernier palier qu\'il tient, sans aller et retour', () => {
    const { renderer, play } = openGame();
    const cost = (ratio) => (ratio > 1.5 ? 25 : 16.7);
    play(90, cost);
    expect(renderer.ratio).toBe(1.5);
    const seen = new Set();
    for (let i = 0; i < 30; i++) { play(2, cost); seen.add(renderer.ratio); }
    expect([...seen]).toEqual([1.5]);
  });

  it('un téléphone récent montre ce qu\'il sait faire : la ferme s\'ouvre tout de suite à son meilleur palier', () => {
    const first = openGame();
    first.tryOut(always(6));
    expect(first.renderer.ratio).toBe(SHARPEST);
    expect(first.world.detail.share).toBe(RICH_SHARES.at(-1));
    expect(first.world.matchDetail).toHaveBeenCalled();
    expect(openGame().renderer.ratio).toBe(SHARPEST);
  });

  it('un téléphone modeste repart du bas, surveillé ; un téléphone connu ne refait pas l\'essai', () => {
    const slow = openGame();
    const start = slow.world.detail.level;
    slow.tryOut(always(40));
    expect(slow.world.detail.level).toBe(start);
    expect(slow.renderer.ratio).toBe(SHARP_RATIO);
    expect(slow.play(20, always(40))).toBe(true);
    keepLevel(2);
    const known = openGame();
    known.tryOut(always(2));
    expect(known.world.detail.level).toBe(2);
  });

  it('bridé pour sa batterie, l\'essai ne dépasse pas le décor complet', () => {
    const { renderer, world, tryOut } = openGame({ cadence: 33.3 });
    tryOut(always(6));
    expect([world.detail.level, renderer.ratio]).toEqual([FULL_SCENERY, SHARP_RATIO]);
  });

  it('reprend le palier retenu par l\'ancienne version, à la même finesse', () => {
    for (const [i, ratio] of SHARP_RATIOS.entries()) {
      store.clear();
      store.set('animaleana.detail', String(FULL_SCENERY + 1 + i));
      expect(phoneDetail(3).ratio).toBe(ratio);
      expect(phoneDetail(3).isUnknown).toBe(false);
    }
    store.set('animaleana.detail', '2');
    expect(phoneDetail(3).level).toBe(2);
    keepLevel(1);
    expect([phoneDetail(3).level, store.has('animaleana.detail')]).toEqual([1, false]);
  });

  it('bridé à 30 images par seconde pour sa batterie : ni lent, ni plus fin', () => {
    const { renderer, play, world } = openGame({ cadence: 33.3 });
    expect(play(90, always(33.3))).toBe(false);
    expect(slowGames(SLOW_KEY)).toBe(0);
    expect(world.detail.level).toBe(FULL_SCENERY);
    expect(renderer.ratio).toBe(SHARP_RATIO);
  });

  it('bridé en pleine partie : le décor reste entier, et la partie suivante retrouve son palier', () => {
    const { renderer, world, tryOut, playCapped } = openGame();
    tryOut(always(6));
    const best = world.detail.level;
    playCapped(10, 16.7, always(6));
    playCapped(60, 33.3, always(8));
    expect([world.detail.level, renderer.ratio]).toEqual([FULL_SCENERY, SHARP_RATIO]);
    expect(phoneDetail(3).level).toBe(best);
  });

  it('à 30 images par seconde parce qu\'il peine : le doute levé, il s\'allège', () => {
    const { world, tryOut, playCapped } = openGame();
    tryOut(always(6));
    playCapped(60, 33.3, always(30));
    expect(world.detail.level).toBe(0);
  });

  it('un téléphone lent perd ses pixels tout de suite ; il est noté à la deuxième partie lente de suite', () => {
    const first = openGame();
    expect(first.play(20, always(40))).toBe(true);
    expect(first.renderer.ratio).toBeLessThan(SHARP_RATIO);
    expect(slowGames(SLOW_KEY)).toBe(1);
    openGame().play(20, always(40));
    expect(slowGames(SLOW_KEY)).toBe(2);
  });

  it('une partie fluide efface une partie lente ; un téléphone noté est réhabilité quand il tient tout le décor', () => {
    store.set(SLOW_KEY, '1');
    openGame().play(20, always(16.7));
    expect(slowGames(SLOW_KEY)).toBe(0);
    store.clear();
    store.set(SLOW_KEY, '2');
    const { renderer, play } = openGame({ setup: LIGHT_SETUP, isNotedSlow: true });
    play(60, always(16.7));
    expect(renderer.ratio).toBe(SHARP_RATIO);
    expect(slowGames(SLOW_KEY)).toBe(0);
  });

  it('« Économie » choisi dans les réglages : l\'image et le décor restent au minimum', () => {
    store.set('animaleana.quality', 'low');
    const { renderer, world, play, tryOut } = openGame();
    const { level } = world.detail;
    tryOut(always(2));
    play(60, always(16.7));
    expect([world.detail.level, renderer.ratio]).toEqual([level, SHARP_RATIO]);
  });
});
