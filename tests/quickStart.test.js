// ▶️ Nouvelle partie en un écran (src/ui/quickStart.js) et « Tout choisir » (src/ui/screens.js) : Entrée gardée ou deux
// touchers de suite ne font qu'une partie ; sans prénom, un mot gentil et un dé 🎲 qui en propose un.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { installFakeDom, FakeEl } from './helpers/fakeDom.js';

const dom = installFakeDom();
FakeEl.prototype.focus = function focus() { document.activeElement = this; };
// (un champ du faux DOM : sa valeur, celle de l'attribut value tant qu'on n'a rien écrit)
Object.defineProperty(FakeEl.prototype, 'value', { get() { return this.typed ?? this.attrs.value ?? ''; }, set(v) { this.typed = String(v); } });

// La partie s'ouvre « plus tard » : la promesse de playProfile n'est tenue que quand le test le décide.
const opened = [];
vi.mock('../src/ui/playProfile.js', () => ({
  playProfile: vi.fn((ui, profile) => new Promise((resolve) => { opened.push({ profile, resolve }); })),
}));
vi.mock('../src/cloud/account.js', () => ({ linkNewParty: vi.fn() }));

const { quickStart } = await import('../src/ui/quickStart.js');
const { listProfiles } = await import('../src/sim/profile.js');
const { pickPlayerName, PLAYER_NAMES } = await import('../src/sim/playerNames.js');
const { setLang, t } = await import('../src/i18n.js');

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

/** Tous les descendants de el qui répondent à test. */
function all(el, test) {
  const out = [];
  const walk = (n) => { for (const c of n.children ?? []) { if (test(c)) out.push(c); walk(c); } };
  walk(el);
  return out;
}
const byClass = (el, cls) => all(el, (c) => c.classList?.contains(cls))[0];
const key = (input, k, more = {}) => input.listeners.keydown.forEach((fn) => fn({ key: k, repeat: false, isComposing: false, preventDefault() {}, ...more }));
const click = (b) => b.listeners.click.forEach((fn) => fn({}));

/** L'écran « Nouvelle partie » ouvert ; renvoie ses éléments. */
function open() {
  const ui = { game: {}, screen: new FakeEl('div') };
  const back = vi.fn();
  quickStart(ui, { back, chooseAll: vi.fn() });
  const input = all(ui.screen, (c) => c.tagName === 'INPUT')[0];
  return { ui, back, input, go: byClass(ui.screen, 'primary'), dice: byClass(ui.screen, 'name-dice'), hint: byClass(ui.screen, 'name-hint') };
}

/** Laisse la partie en cours finir de s'ouvrir. */
async function finishOpening() {
  while (opened.length) opened.shift().resolve();
  await new Promise((r) => setTimeout(r, 0));
}

beforeEach(async () => {
  await finishOpening();
  store.clear();
  setLang('fr');
  dom.reduced = false;
});

describe('▶️ une seule partie, même si on insiste', () => {
  it('deux touchers de suite sur « C\'est parti » : une seule partie enregistrée', () => {
    const { input, go } = open();
    input.value = 'Léa';
    click(go);
    click(go);
    expect(listProfiles()).toHaveLength(1);
    expect(opened).toHaveLength(1);
  });

  it('Entrée gardée enfoncée (repeat) : rien de plus', () => {
    const { input } = open();
    input.value = 'Léa';
    key(input, 'Enter', { repeat: true });
    expect(listProfiles()).toHaveLength(0);
    key(input, 'Enter');
    key(input, 'Enter', { repeat: true });
    key(input, 'Enter');
    expect(listProfiles()).toHaveLength(1);
  });

  it('Échap gardée : un seul retour', () => {
    const { input, back } = open();
    key(input, 'Escape');
    key(input, 'Escape', { repeat: true });
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('la première partie ouverte, une nouvelle partie plus tard marche encore (et c\'est une autre ferme)', async () => {
    const first = open();
    first.input.value = 'Léa';
    click(first.go);
    await finishOpening();
    const second = open();
    second.input.value = 'Jules';
    click(second.go);
    const names = listProfiles().map((p) => p.name).sort();
    expect(names).toEqual(['Jules', 'Léa']);
    expect(new Set(listProfiles().map((p) => p.id)).size).toBe(2);
  });
});

describe('✏️ sans prénom', () => {
  it('« C\'est parti » sans rien écrire : un mot gentil, le champ remue, aucune partie', () => {
    const { input, go, hint } = open();
    expect(hint.getAttribute('role')).toBe('status');
    expect(hint.textContent).toBe('');
    input.value = '   ';
    click(go);
    expect(hint.textContent).toBe(t('qs_needName'));
    expect(input.classList.contains('shake')).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(listProfiles()).toHaveLength(0);
    expect(opened).toHaveLength(0);
    // (fin de la secousse : la classe s'en va, pour pouvoir remuer encore)
    input.listeners.animationend.forEach((fn) => fn({}));
    expect(input.classList.contains('shake')).toBe(false);
    // On écrit : le mot s'en va.
    input.value = 'L';
    input.listeners.input.forEach((fn) => fn({}));
    expect(hint.textContent).toBe('');
  });

  it('moins d\'animations : le mot, sans la secousse', () => {
    dom.reduced = true;
    const { input, go, hint } = open();
    click(go);
    expect(hint.textContent).toBe(t('qs_needName'));
    expect(input.classList.contains('shake')).toBe(false);
  });

  it('le dé 🎲 écrit un prénom, et on peut jouer', () => {
    const { input, go, dice, hint } = open();
    click(go);
    click(dice);
    expect(input.value.trim()).not.toBe('');
    expect(PLAYER_NAMES.fr).toContain(input.value);
    expect(hint.textContent).toBe('');
    expect(dice.getAttribute('aria-label')).toBe(t('qs_dice'));
    const name = input.value;
    click(dice);
    expect(input.value).not.toBe(name); // (le dé change toujours le prénom)
    click(go);
    expect(listProfiles().map((p) => p.name)).toEqual([input.value]);
  });

  it('en anglais, des prénoms anglais', () => {
    setLang('en');
    const { input, dice } = open();
    click(dice);
    expect(PLAYER_NAMES.en).toContain(input.value);
  });
});

describe('🎲 pickPlayerName', () => {
  it('jamais le prénom déjà écrit ni ceux des autres parties', () => {
    const taken = PLAYER_NAMES.fr.slice(1);
    for (let i = 0; i < 20; i++) expect(pickPlayerName('fr', taken, () => i / 20)).toBe(PLAYER_NAMES.fr[0]);
    expect(pickPlayerName('fr', ['léa'], () => 0)).not.toBe('Léa'); // (majuscules ou non)
  });

  it('tous pris : n\'importe lequel, sauf celui qui est écrit', () => {
    const [first] = PLAYER_NAMES.en;
    expect(pickPlayerName('en', [first, ...PLAYER_NAMES.en], () => 0)).not.toBe(first);
    expect(pickPlayerName('en', [], () => 0.9999)).toBe(PLAYER_NAMES.en.at(-1));
  });

  it('langue inconnue : les prénoms français', () => {
    expect(PLAYER_NAMES.fr).toContain(pickPlayerName('xx', [], () => 0.5));
  });

  it('des prénoms courts, sans doublon, autant en français qu\'en anglais', () => {
    expect(PLAYER_NAMES.fr.length).toBe(PLAYER_NAMES.en.length);
    for (const list of Object.values(PLAYER_NAMES)) {
      expect(new Set(list).size).toBe(list.length);
      for (const n of list) expect(n.length).toBeLessThanOrEqual(16);
    }
  });
});

describe('🌍 les mots, en français et en anglais', () => {
  it('qs_needName et qs_dice existent dans les deux langues', () => {
    for (const k of ['qs_needName', 'qs_dice']) {
      setLang('fr');
      const fr = t(k);
      setLang('en');
      const en = t(k);
      expect(fr).not.toBe(k);
      expect(en).not.toBe(k);
      expect(en).not.toBe(fr);
    }
    setLang('fr');
  });
});
