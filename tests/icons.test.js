// Les icônes au trait à la place des emoji de l'interface (src/ui/icons.js).
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

import { splitIcons, iconName, iconCss, iconSvg, iconEl, withIcons } from '../src/ui/icons.js';
import { ICON_SHAPES } from '../src/ui/iconShapes.js';
import { setLang } from '../src/i18n.js';
import { installFakeDom } from './helpers/fakeDom.js';

describe('icônes de l\'interface', () => {
  it('un emoji connu devient une icône, le texte autour reste', () => {
    expect(splitIcons('🐴 Trot')).toEqual([{ emoji: '🐴', name: 'horse' }, { text: ' Trot' }]);
    expect(splitIcons('Jour 3 · ☀️ 21 °C').map((x) => x.name ?? x.text)).toEqual(['Jour 3 · ', 'sun', ' 21 °C']);
  });

  it('avec ou sans le sélecteur « en couleur », c\'est la même icône', () => {
    expect(iconName('⚙️')).toBe('gear');
    expect(iconName('⚙')).toBe('gear');
  });

  it('un texte sans emoji, un drapeau ou un emoji inconnu : rien à remplacer', () => {
    for (const s of ['Bonjour', '🇫🇷 Normandie', '🦷 Dents', '1 250', '🧑🏽']) expect(splitIcons(s), s).toBe(null);
  });

  it('un emoji composé n\'est jamais coupé en deux', () => {
    expect(splitIcons('👩‍🚀 ici')).toBe(null);
    expect(splitIcons('🧑‍🏫 cours')[0]).toEqual({ emoji: '🧑‍🏫', name: 'user' });
  });

  it('les mains gardent leur direction (le doigt du tutoriel montre le bouton)', () => {
    expect(['👉', '👆', '👇', '👈'].map(iconName)).toEqual(['point', 'pointUp', 'pointDown', 'pointLeft']);
  });

  it('remis bout à bout, les morceaux redonnent le texte d\'origine (textContent ne change pas)', () => {
    const s = '⭐ Niveau 4. Débloqué : 🐕 agility, 🧭 randonnée ➜ ok ✅';
    expect(splitIcons(s).map((x) => x.emoji ?? x.text).join('')).toBe(s);
  });

  it('chaque icône a un dessin, et une règle dans la feuille de style', () => {
    const css = iconCss();
    for (const n of Object.keys(ICON_SHAPES)) {
      expect(iconSvg(n), n).toMatch(/<path/);
      expect(css).toContain(`[n="${n}"]`);
    }
    for (const e of ['🐴', '⏸', '🪙', '📖', '🧍', '🤝']) expect(ICON_SHAPES[iconName(e)], e).toBeDefined();
  });

  it('la pièce est en or et frappée d\'un fer à cheval (plus de « C » dans un rond, comme ©)', () => {
    const svg = iconSvg('coin');
    expect(svg).toMatch(/linearGradient/);
    expect(svg).not.toContain('a3.6 3.6 0 1 0 0 5.6');
    const css = readFileSync(new URL('../src/ui/hud.css', import.meta.url), 'utf8');
    expect(css).toMatch(/i-ico\[n='coin'\] \{ background: var\(--ic\)[^}]*!important;[^}]*mask: none; \}/); // (jamais reteinte)
  });

  it('🍐 chaque friandise du cheval a son icône à elle (les boutons du jeu se reconnaissent)', () => {
    const names = ['🥕', '🍎', '🍐', '🍌', '🍪', '🍉'].map(iconName);
    expect(names).toEqual(['carrot', 'apple', 'pear', 'banana', 'biscuit', 'watermelon']);
    for (const n of names) expect(ICON_SHAPES[n], n).toBeDefined();
  });

  it('un blessé 🤕 a une tête triste, pas un thermomètre (« est tombé de cheval 🤕 ! »)', () => {
    expect(iconName('🤕')).toBe('sad');
    expect(iconName('🌡️')).toBe('thermo');
  });

  it('un « ! », « ? » ou « : » ne commence jamais une ligne : l\'espace insécable est posée en affichant', () => {
    installFakeDom();
    expect(withIcons('Bravo ! Et toi ?').textContent).toBe('Bravo\u00a0! Et toi\u00a0?');
    expect(withIcons('Hi there! And you?').textContent).toBe('Hi there! And you?');
  });

  it('le signe qui suit une icône est tenu avec elle, dans un même morceau', () => {
    installFakeDom();
    const group = withIcons('Il est tombé 🤕 ! Aide-le');
    expect(group.children.some((n) => /^i-nb$/i.test(n.tagName ?? '') && n.textContent === '🤕\u00a0!')).toBe(true);
    expect(group.textContent).toBe('Il est tombé 🤕\u00a0! Aide-le');
  });

  it('un prix et sa pièce restent sur la même ligne ; un autre nombre, non', () => {
    installFakeDom();
    const heldIn = (text) => withIcons(text).children?.filter((n) => /^i-nb$/i.test(n.tagName ?? '')).map((n) => n.textContent) ?? [];
    expect(heldIn('Vétérinaire · 50 🪙')).toEqual(['50 🪙']);
    expect(heldIn('Vendre · +1\u202f260 🪙 !')).toEqual(['+1\u202f260 🪙\u00a0!']);
    expect(heldIn('Niveau 4 ⭐')).toEqual([]);
    for (const text of ['Vétérinaire · 50 🪙', '3 🪙 puis 12 🪙', '🪙 1260']) expect(withIcons(text).textContent, text).toBe(text);
  });

  it('un lecteur d\'écran dit « pièces » ; les autres icônes restent décoratives', () => {
    installFakeDom();
    setLang('fr');
    expect(iconEl('coin', '🪙').getAttribute('aria-label')).toBe('pièces');
    expect(iconEl('coin').getAttribute('aria-hidden')).toBe(null);
    expect(iconEl('horse').getAttribute('aria-hidden')).toBe('true');
    setLang('en');
    expect(iconEl('coin').getAttribute('aria-label')).toBe('coins');
    setLang('fr');
  });
});
