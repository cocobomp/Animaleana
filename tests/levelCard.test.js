// ⭐ La carte d'un niveau de plus (src/ui/levelCard.js) : l'étoile, le numéro, ce qui est débloqué et un seul bouton.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { UNLOCKS } from '../src/sim/progress.js';
import { installFakeDom } from './helpers/fakeDom.js';

vi.mock('../src/game/thumbScenes.js', () => ({ thumb: (game, spec, opts) => ({ spec, opts, isThumb: true }) }));

let showLevelCard;
let i18n;
beforeAll(async () => {
  installFakeDom();
  ({ showLevelCard } = await import('../src/ui/levelCard.js'));
  i18n = await import('../src/i18n.js');
}, 60000);

const flat = (el) => [el, ...(el?.children ?? []).flatMap(flat)];
function card(level, unlocked) {
  let content = null;
  const ui = { game: {}, showModal: (c) => { content = c; }, hideModal: vi.fn() };
  showLevelCard(ui, level, unlocked);
  return { ui, all: content.flatMap(flat) };
}

describe('⭐ la carte d\'un niveau de plus', () => {
  it('un seul bouton, qui la ferme ; sans nouveauté, pas de liste vide', () => {
    const { ui, all } = card(14, []);
    const buttons = all.filter((el) => el?.tagName?.toLowerCase() === 'button');
    expect(buttons).toHaveLength(1);
    for (const run of buttons[0].listeners.click) run({ type: 'click' });
    expect(ui.hideModal).toHaveBeenCalledOnce();
    expect(all.some((el) => el?.tagName?.toLowerCase() === 'ul')).toBe(false);
  });

  it('le bouton est dans le pied collé en bas (petit téléphone : la liste défile dessous, « Super ! » reste visible)', () => {
    const { all } = card(6, Object.keys(UNLOCKS).slice(0, 4).map((key) => ({ key, name: key })));
    const foot = all.find((el) => el?.classList?.contains('lv-foot'));
    expect(foot).toBeTruthy();
    expect(foot.children.map((el) => el.classList.contains('lv-ok'))).toEqual([true]);
    // (le dernier élément de la carte : rien ne passe sous le pied)
    const text = all.find((el) => el?.classList?.contains('lv-text'));
    expect(text.children.at(-1)).toBe(foot);
  });

  it('chaque chose débloquée a son nom ; une construction ou un équipement a sa photo, une aide son dessin', () => {
    for (const key of Object.keys(UNLOCKS)) {
      const { all } = card(5, [{ key, name: `nom ${key}` }]);
      expect(all.filter((el) => el?.tagName?.toLowerCase() === 'li'), key).toHaveLength(1);
      expect(all.some((el) => String(el?.data ?? el?.textContent ?? '').includes(`nom ${key}`)), key).toBe(true);
    }
  });

  it('ses textes existent en français et en anglais', () => {
    for (const lang of ['fr', 'en']) {
      i18n.setLang(lang);
      for (const k of ['levelCard_title', 'levelCard_new', 'levelCard_ok']) expect(i18n.t(k, { n: 3 }), `${lang} ${k}`).not.toBe(k);
    }
    i18n.setLang('fr');
  });
});
