import { describe, it, expect, beforeAll } from 'vitest';

let ui;
let i18n;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  i18n = await import('../src/i18n.js');
  ui = await import('../src/ui/difficulty.js');
});

describe('mode de jeu à l\'écran', () => {
  it('Hardcore n\'est proposé que sur le site, pas dans l\'appli des stores', () => {
    expect(ui.offeredDifficulties({ native: false })).toEqual(['easy', 'hardcore']);
    expect(ui.offeredDifficulties({ native: true })).toEqual(['easy']);
  });

  it('les souvenirs disent comment l\'animal est parti', () => {
    i18n.setLang('fr');
    const base = { name: 'Noisette', g: 'f', species: 'rabbit', years: 3 };
    expect(ui.memorialLine({ ...base, cause: 'neglect' })).toMatch(/^⭐ .*Noisette.*pas assez soignée/);
    expect(ui.memorialLine(base)).toMatch(/^🌈 .*de vieillesse/);
    expect(ui.memorialLine({ ...base, cause: 'sold', buyer: 'Léa' })).toMatch(/^🤝 .*vendue à Léa/);
  });

  it('ceux qui vont très mal passent en tête de liste', () => {
    const ok = { id: 'a' };
    const bad = { id: 'b', vital: { stage: 'lastChance' } };
    expect(ui.criticalFirst([ok, bad]).map((a) => a.id)).toEqual(['b', 'a']);
  });

  it('les textes existent en français et en anglais', () => {
    for (const lang of ['fr', 'en']) {
      i18n.setLang(lang);
      for (const k of ['diff_easy', 'diff_hardcore', 'diff_critical', 'diff_lastChance', 'diff_perished', 'diff_retired', 'sell_title', 'sell_why_last', 'r_retired']) {
        expect(i18n.t(k, { name: 'X' })).not.toBe(k);
      }
    }
    i18n.setLang('fr');
  });
});
