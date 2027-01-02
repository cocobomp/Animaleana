// 📱 Petits téléphones (320 × 568 à 375 × 667) : les mots des tuiles du Menu ne se coupent plus au milieu
// (« Constr | uire », « d'ense | mble »), et le bouton de la carte d'un niveau de plus reste à portée du pouce.
// (style.css, ui/hud.css, ui/animalMenu.css, ui/levelCard.css)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../src/style.css');
const hudCss = read('../src/ui/hud.css');
const animalCss = read('../src/ui/animalMenu.css');
const levelCss = read('../src/ui/levelCard.css');

/** Le corps d'une règle (le premier bloc qui suit exactement ce sélecteur). */
const rule = (text, selector) => {
  const at = text.indexOf(`${selector} {`);
  if (at < 0) return null;
  return text.slice(text.indexOf('{', at) + 1, text.indexOf('}', at));
};
/** Le contenu des blocs @media de cette requête (tous, mis bout à bout ; null s'il n'y en a aucun). */
const media = (text, query) => {
  const blocks = [];
  for (let at = text.indexOf(`@media ${query} {`); at >= 0; at = text.indexOf(`@media ${query} {`, at + 1)) {
    const open = text.indexOf('{', at);
    let depth = 0;
    for (let i = open; i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      if (text[i] === '}' && --depth === 0) {
        blocks.push(text.slice(open + 1, i));
        break;
      }
    }
  }
  return blocks.length ? blocks.join('\n') : null;
};

describe('les mots des tuiles ne se coupent plus au milieu', () => {
  it('un mot trop long se coupe d\'abord à une syllabe (avec un tiret), au milieu en dernier recours seulement', () => {
    for (const [name, text, selector] of [['style.css', css, '.big-action .ba-text b'], ['animalMenu.css', animalCss, '.big-action.am-tile > b']]) {
      const body = rule(text, selector);
      expect(body, name).not.toBeNull();
      expect(body, name).toMatch(/hyphens:\s*auto/);
      // (pas de « some-one » : seuls les mots de 10 lettres ou plus peuvent être coupés)
      expect(body, name).toMatch(/hyphenate-limit-chars:\s*10 4 4/);
      // « anywhere », pas « break-word » : break-word garde la largeur minimale du mot entier, et dans la grille du
      // libellé (ou une tuile centrée) un mot sans césure débordait alors de sa tuile (« Supprimer » à 360 px de large,
      // « Achievements » dans une tuile d'animal). La césure passe quand même avant : anywhere ne sert qu'en dernier.
      expect(body, name).toMatch(/overflow-wrap:\s*anywhere/);
      expect(body, name).not.toMatch(/break-word/);
    }
  });

  it('la césure suit la langue du jeu (<html lang>, que src/i18n.js change)', () => {
    expect(read('../index.html')).toMatch(/<html lang="fr">/);
    expect(read('../src/i18n.js')).toMatch(/document\.documentElement\.lang = lang;/);
  });

  it('sur téléphone, le libellé rapetisse avec l\'écran, sans descendre sous 14 px ni dépasser 16 px', () => {
    const phone = media(css, '(max-width: 640px)');
    const body = rule(phone, '  .big-action .ba-text b');
    expect(body).toMatch(/font-size:\s*clamp\(var\(--fs-xs\),\s*([\d.]+)vw,\s*var\(--fs-sm\)\)/);
    const vw = Number(body.match(/([\d.]+)vw/)[1]);
    const px = (width) => Math.min(16, Math.max(14, (width * vw) / 100));
    // (320 px : au plancher de 14 px ; 16 px retrouvés sur un Android de 412 px)
    expect(px(320)).toBe(14);
    expect(px(412)).toBe(16);
    // Dès la largeur où les tuiles du Menu remettent l'icône à côté du mot (hud.css), le libellé n'est pas encore à 16 px :
    // « d'ensemble » en 16 px y remplissait toute la place (101 % à 381 px, 97 % à 390 px) et se coupait.
    const stacked = Number(hudCss.match(/@media \(max-width: (\d+)px\) \{\s*\.modal-box \.more-sheet/)[1]);
    for (const width of [stacked + 1, 390, 393]) expect(px(width), `${width} px`).toBeLessThanOrEqual(15.4);
  });

  it('Menu d\'un petit téléphone : l\'icône au-dessus du mot (le mot a toute la largeur de la tuile)', () => {
    const small = media(hudCss, '(max-width: 380px)');
    expect(small).not.toBeNull();
    const body = rule(small, '  .modal-box .more-sheet:not(.desk) .big-action');
    expect(body).toMatch(/flex-direction:\s*column/);
    expect(body).toMatch(/text-align:\s*center/);
    expect(rule(small, '  .more-sheet:not(.desk) .ba-text')).toMatch(/justify-items:\s*center/);
    // (après la règle des tuiles du menu qu'elle change, pour l'emporter à poids égal)
    expect(hudCss.indexOf('@media (max-width: 380px)')).toBeGreaterThan(hudCss.indexOf('.modal-box .more-sheet .big-action {'));
  });
});

describe('carte d\'un niveau de plus : « Super ! » toujours à portée', () => {
  it('le pied du bouton est collé en bas de la fenêtre qui défile, sur son fond, comme .modal-box > .row.end', () => {
    const foot = rule(levelCss, '.lv-foot');
    expect(foot).toMatch(/position:\s*sticky/);
    expect(foot).toMatch(/bottom:\s*-18px/);
    expect(foot).toMatch(/background:\s*var\(--bg\)/);
    expect(foot).toMatch(/z-index:\s*1/);
    // (jusqu'aux bords de la fenêtre : ses marges négatives valent le padding de .modal-box, 16px 24px)
    expect(foot).toMatch(/margin:\s*0 -24px -16px/);
    expect(foot).toMatch(/padding:\s*8px 24px 16px/);
    expect(rule(css, '.modal-box')).toMatch(/padding:\s*16px 24px/);
  });

  it('écran peu haut : le pied suit les marges plus petites de la fenêtre (12px 16px)', () => {
    const low = media(levelCss, '(max-height: 480px)');
    expect(rule(low, '  .lv-foot')).toMatch(/bottom:\s*-12px; margin:\s*0 -16px -12px; padding:\s*8px 16px 12px/);
    expect(rule(media(css, '(max-height: 480px)'), '  .modal-box')).toMatch(/padding:\s*12px 16px/);
  });
});
