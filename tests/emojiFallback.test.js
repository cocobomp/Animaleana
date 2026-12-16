// 🪙 Les emoji trop récents pour les vieux téléphones (src/ui/emojiFallback.js) : la pièce devient 💰 là où elle
// s'afficherait en carré vide (Android 7 à 10), et rien ne change ailleurs. Les emoji absents avant Android 11
// (🪮 🫧 🪢) ne sont plus du tout dans le jeu.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const realDocument = globalThis.document;

/** Un faux canvas : chaque emoji dessiné donne ces pixels (gris = carré vide, doré = la vraie pièce). */
function fakeDocument([r, g, b]) {
  return {
    createElement: () => ({
      getContext: () => ({
        canvas: {},
        fillText() {},
        getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 0, r, g, b, 255]) }),
      }),
    }),
  };
}

async function freshModule(doc) {
  vi.resetModules();
  globalThis.document = doc;
  return import('../src/ui/emojiFallback.js');
}

afterEach(() => {
  globalThis.document = realDocument;
});

describe('🪙 repli des emoji absents', () => {
  it('appareil récent (la pièce est dorée) : le texte ne change pas', async () => {
    const m = await freshModule(fakeDocument([240, 190, 40]));
    expect(m.missingEmoji()).toEqual([]);
    expect(m.fixEmoji('+5 🪙')).toBe('+5 🪙');
  });

  it('vieil Android (carré vide gris) : 🪙 devient 💰 partout dans le texte', async () => {
    const m = await freshModule(fakeDocument([90, 90, 90]));
    expect(m.fixEmoji('🪙 120/240 · +5 🪙')).toBe('💰 120/240 · +5 💰');
    expect(m.fixEmoji('🐴 sans pièce')).toBe('🐴 sans pièce');
  });

  it('sans canvas (tests, très vieux navigateur) : on fait confiance au système', async () => {
    const m = await freshModule(undefined);
    expect(m.emojiRenders('🪙')).toBe(true);
    expect(m.watchEmojiFallback(undefined)).toBe(null);
  });

  it('une page factice (tests) : pas d\'erreur, rien ne change', async () => {
    let m = await freshModule({ documentElement: {} });
    expect(m.fixEmoji('🪙 5')).toBe('🪙 5');
    m = await freshModule({ createElement: () => ({ getContext: () => ({ fillText() {} }) }) });
    expect(m.fixEmoji('🪙 5')).toBe('🪙 5');
  });
});

describe('🧽 🧼 🐴 à la place des emoji récents', () => {
  const files = (dir) => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(js|css)$/.test(f) ? [p] : [];
  });

  it('plus de 🪮 (brosser), 🫧 (laver) ni 🪢 (selle, filet) dans le jeu', () => {
    const src = new URL('../src', import.meta.url).pathname;
    const found = files(src).filter((p) => /🪮|🫧|🪢/u.test(readFileSync(p, 'utf8')));
    expect(found).toEqual([]);
  });
});
