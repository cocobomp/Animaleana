// ✏️ « Tout choisir moi-même » (newProfile, src/ui/screens.js), ouvert depuis l'écran des parties comme dans le jeu :
// sans prénom, le mot gentil et le dé 🎲 de la nouvelle partie ; Entrée deux fois ou gardée : un seul choix du lieu.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { installFakeDom, FakeEl } from './helpers/fakeDom.js';

installFakeDom({ width: 360, height: 740 });
FakeEl.prototype.focus = function focus() { document.activeElement = this; };
// (un champ du faux DOM : sa valeur, celle de l'attribut value tant qu'on n'a rien écrit)
Object.defineProperty(FakeEl.prototype, 'value', { get() { return this.typed ?? this.attrs.value ?? ''; }, set(v) { this.typed = String(v); } });
// (querySelector : les seuls « .classe » dont l'écran a besoin)
FakeEl.prototype.querySelector = function querySelector(sel) { return (sel.startsWith('.') && this.findAll(sel.slice(1))[0]) || null; };

let screens;
let i18n;
beforeAll(async () => {
  i18n = await import('../src/i18n.js');
  screens = await import('../src/ui/screens.js');
}, 120000);

const store = new Map();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
  vi.stubGlobal('location', { protocol: 'https:', hostname: 'lafermeamadichelle.web.app' });
  i18n.setLang('fr');
});

const tagged = (root, tag) => {
  const out = [];
  const walk = (n) => { for (const c of n.children ?? []) { if (c.tagName === tag) out.push(c); walk(c); } };
  walk(root);
  return out;
};
const click = (el) => el.listeners.click.forEach((fn) => fn({ currentTarget: el }));
const key = (input, k, more = {}) => input.listeners.keydown.forEach((fn) => fn({ key: k, repeat: false, isComposing: false, preventDefault() {}, ...more }));

/** L'écran des parties → « Nouvelle partie » → « Tout choisir moi-même ». */
function openChooseAll() {
  const ui = { game: { running: false }, screen: document.createElement('div'), toast: () => {} };
  screens.showProfiles(ui);
  click(tagged(ui.screen, 'BUTTON').find((b) => b.textContent.includes(i18n.t('newProfile'))));
  click(tagged(ui.screen, 'BUTTON').find((b) => b.textContent === i18n.t('qs_all')));
  const input = tagged(ui.screen, 'INPUT')[0];
  return { ui, input, create: tagged(ui.screen, 'BUTTON').find((b) => b.textContent === i18n.t('create')) };
}

describe('✏️ « Tout choisir » : le prénom', () => {
  it('« Créer » sans prénom : le mot gentil, on reste sur l\'écran', () => {
    const { ui, input, create } = openChooseAll();
    expect(input.value).toBe('');
    click(create);
    expect(ui.screen.findAll('name-hint')[0].textContent).toBe(i18n.t('qs_needName'));
    expect(ui.screen.findAll('home-picker')).toHaveLength(0);
  });

  it('le dé 🎲 écrit un prénom, puis « Créer » passe au choix du lieu', () => {
    const { ui, input, create } = openChooseAll();
    click(ui.screen.findAll('name-dice')[0]);
    expect(input.value.trim()).not.toBe('');
    click(create);
    expect(ui.screen.findAll('home-picker')).toHaveLength(1);
  });

  it('Entrée deux fois, ou gardée : le choix du lieu une seule fois (il arrive avec son entrée animée)', () => {
    const { ui, input } = openChooseAll();
    input.value = 'Léa';
    key(input, 'Enter');
    key(input, 'Enter', { repeat: true });
    key(input, 'Enter');
    const [picker] = ui.screen.findAll('home-picker');
    expect(picker.classList.contains('enter')).toBe(true); // (redessiné par un second Entrée, il la perdait)
  });
});
