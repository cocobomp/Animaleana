// 🐢 « Moins d'animations » (prefers-reduced-motion) : un seul test partagé (src/ui/dom.js reducedMotion), repris par
// la tirelire, les mini-jeux (ctx.reducedMotion, effets calmes) et la caméra des soins ; et dans le CSS, plus aucune
// animation en boucle.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { reducedMotion } from '../src/ui/dom.js';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const realMatchMedia = globalThis.matchMedia;

afterEach(() => {
  globalThis.matchMedia = realMatchMedia;
});

describe('reducedMotion()', () => {
  it('suit le réglage du système', () => {
    globalThis.matchMedia = (q) => ({ matches: q === '(prefers-reduced-motion: reduce)' });
    expect(reducedMotion()).toBe(true);
    globalThis.matchMedia = () => ({ matches: false });
    expect(reducedMotion()).toBe(false);
  });

  it('sans matchMedia (tests, vieux navigateur) : animations normales', () => {
    globalThis.matchMedia = undefined;
    expect(reducedMotion()).toBe(false);
  });

  it('un seul test, partagé : la tirelire, les mini-jeux et la caméra des soins le reprennent', () => {
    expect(read('ui/piggy.js')).not.toMatch(/matchMedia\('\(prefers-reduced-motion/);
    expect(read('ui/piggy.js')).toMatch(/reducedMotion\(\)/);
    const mg = read('ui/minigames.js');
    expect(mg).toMatch(/reducedMotion: reducedMotion\(\)/);
    expect(mg).toMatch(/new Fx\(\{ calm: reducedMotion\(\) \}\)/);
    expect(read('game/care/stage.js')).toMatch(/this\.shake > 0 && reducedMotion\(\)/);
  });
});

describe('CSS : plus rien en boucle', () => {
  const reduceBlocks = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');

  it('règle générale : une seule fois, puis l\'état fixe', () => {
    expect(reduceBlocks).toMatch(/\*, \*::before, \*::after \{ animation-iteration-count: 1 !important;/);
  });

  it('les états qui battaient restent lisibles sans mouvement', () => {
    expect(reduceBlocks).toMatch(/#jump-btn\.now \{ animation: none; box-shadow: 0 0 0 6px/);
    expect(reduceBlocks).toMatch(/\.gait-btn\.gallop \{ animation: none; background: #c2571c; \}/);
  });
});
