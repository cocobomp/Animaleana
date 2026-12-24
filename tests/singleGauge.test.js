// Une seule jauge à regarder pendant un soin : celle de la scène quand elle en a une, sinon la barre du haut.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

import { fakeDocument } from './fixtures/careCtx.js';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
/** Une toile qui note ce qu'on y peint. */
const fakeCanvas = () => {
  const calls = [];
  const g = new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, ...a]); return { addColorStop() {} }; }), set: (o, k, v) => { o[k] = v; return true; } });
  return { g, calls };
};

let strokeSpeed;
beforeAll(async () => {
  fakeDocument();
  ({ strokeSpeed } = await import('../src/ui/minigames/strokeSpeed.js'));
});

describe('une seule jauge par soin', () => {
  it('chaque scène qui peint une jauge à côté du récipient cache la barre du haut', () => {
    for (const file of ['feed3d', 'farm3d', 'milk3d', 'pets3d']) {
      const code = src(`ui/minigames/${file}.js`);
      const painted = new Set([...code.matchAll(/^export function (\w+)|(\bsideGauge\(g)/gm)].reduce((all, m) => {
        if (m[1]) return Object.assign(all, { now: m[1] });
        return Object.assign(all, { list: [...(all.list ?? []), all.now ?? 'petBowl'] });
      }, {}).list);
      expect(code.match(/hasOwnGauge: true/g)?.length, file).toBe(painted.size);
    }
  });

  it('les caresses n\'ont plus de cœur en double de la barre du haut', () => {
    for (const file of ['pet3d', 'pets3d', 'farmPet3d']) expect(src(`ui/minigames/${file}.js`), file).not.toContain('drawHeartGauge');
  });

  it('la barre cachée reste lisible par un lecteur d\'écran, et l\'outil garde sa place aux deux bouts', () => {
    const css = src('style.css');
    expect(/\.mg-progress\.in-scene \{[^}]*\}/.exec(css)[0]).not.toMatch(/display: none|visibility/);
    expect(css).toMatch(/\.mg-progress \{[^}]*margin-inline: 14px 38px/);
  });
});

describe('🐢 🐇 la réglette de vitesse', () => {
  const VIEW = { x0: 0, y0: 0, x1: 400, y1: 600 };
  it('n\'apparaît que pendant la caresse, puis s\'efface', () => {
    const slider = strokeSpeed();
    const { g, calls } = fakeCanvas();
    slider.draw(g, VIEW, 0, 400);
    expect(calls).toHaveLength(0);
    for (let i = 0; i < 20; i++) slider.update(1 / 60, true);
    slider.draw(g, VIEW, 200, 400);
    expect(slider.shown).toBe(1);
    expect(calls.length).toBeGreaterThan(5);
    for (let i = 0; i < 60; i++) slider.update(1 / 60, false);
    expect(slider.shown).toBe(0);
  });
});
