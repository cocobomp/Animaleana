// La boucle du jeu (src/game/Game.js frame) hors partie et pendant la préparation de la ferme : sur l'écran des
// profils, une image tous les 0,1 s (batterie, chaleur) ; pendant « La ferme se prépare… », ni image ni temps de jeu.
import { describe, it, expect, beforeAll } from 'vitest';

let Game;

beforeAll(async () => {
  const mem = new Map();
  globalThis.localStorage = globalThis.localStorage ?? {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    key: (i) => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  globalThis.window = globalThis.window ?? { addEventListener() {}, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600 };
  globalThis.document = globalThis.document ?? {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } }, getElementById: () => null, createElement: () => ({ getContext: () => null, style: {} }),
  };
  ({ Game } = await import('../src/game/Game.js'));
}, 60000); // importer Game.js (Three.js, modèles) peut être lent sur une machine chargée

/** Un faux jeu avec la vraie boucle de Game : dt fixe, les images dessinées comptées. */
function fakeGame(dt) {
  const g = {
    running: false,
    renders: 0,
    clock: { getDelta: () => dt },
    renderer: { render: () => g.renders++ },
    get profile() {
      throw new Error('le temps de jeu ne doit pas avancer');
    },
  };
  g.frame = Game.prototype.frame.bind(g);
  return g;
}

describe('boucle hors partie', () => {
  it('écran des profils à 60 images/s : environ 10 images dessinées par seconde, la première tout de suite', () => {
    const g = fakeGame(1 / 60);
    g.frame();
    expect(g.renders).toBe(1);
    for (let i = 1; i < 60; i++) g.frame();
    expect(g.renders).toBeGreaterThanOrEqual(9);
    expect(g.renders).toBeLessThanOrEqual(11);
  });

  it('appareil lent (images espacées de plus de 0,1 s) : chaque image est dessinée', () => {
    const g = fakeGame(0.1);
    for (let i = 0; i < 10; i++) g.frame();
    expect(g.renders).toBe(10);
  });

  it('pendant la préparation de la ferme : ni image ni temps de jeu', () => {
    const g = fakeGame(1 / 60);
    g.running = true;
    g.warming = {};
    for (let i = 0; i < 30; i++) g.frame();
    expect(g.renders).toBe(0);
  });
});
