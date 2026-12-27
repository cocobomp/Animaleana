// 📱 L'interface sur téléphone : le joystick sous le pouce droit (ou gauche, réglage mémorisé), un seul message à la
// fois, les annonces peu utiles de l'arrivée réduites à une pastille, la bulle du guide en une phrase, le haut de
// l'écran sur une ligne et le suivi de quête court (src/ui/handedness.js, phoneHud.js, phone.css, handedness.css).
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

import { installFakeDom, FakeEl } from './helpers/fakeDom.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const handCss = read('../src/ui/handedness.css');
const phoneCss = read('../src/ui/phone.css');
const mainJs = read('../src/main.js');

const PHONES = [[390, 844], [360, 640], [844, 390], [640, 360]];
const DESKTOP = [1280, 720];

let hand;
let phoneHud;
let UI;
let Tutorial;
let i18n;
let store;

function setScreen([width, height]) {
  window.innerWidth = width;
  window.innerHeight = height;
}

beforeAll(async () => {
  installFakeDom({ width: 390, height: 844 });
  hand = await import('../src/ui/handedness.js');
  phoneHud = await import('../src/ui/phoneHud.js');
  ({ UI } = await import('../src/ui/UI.js'));
  ({ Tutorial } = await import('../src/ui/tutorial.js'));
  i18n = await import('../src/i18n.js');
  i18n.setLang('fr');
}, 120000);

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  });
  document.body.classList.remove('hand-right', 'riding');
  setScreen([390, 844]);
});
afterEach(() => vi.unstubAllGlobals());

describe('🤚 la main du joystick', () => {
  it('rien de choisi : à droite, et la page le sait (body.hand-right)', () => {
    expect(hand.readHand()).toBe('right');
    expect(hand.applyHand()).toBe('right');
    expect(document.body.classList.contains('hand-right')).toBe(true);
  });

  it('« à gauche » : l\'ancienne disposition, mémorisée sur l\'appareil', () => {
    expect(hand.setHand('left')).toBe('left');
    expect(store.get('animaleana.hand')).toBe('left');
    expect(document.body.classList.contains('hand-right')).toBe(false);
    expect(hand.readHand()).toBe('left');
    hand.setHand('right');
    expect(document.body.classList.contains('hand-right')).toBe(true);
  });

  it('un ancien réglage inconnu, ou pas de stockage : à droite, sans erreur', () => {
    store.set('animaleana.hand', 'both');
    expect(hand.readHand()).toBe('right');
    expect(hand.setHand('up')).toBe('right');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('bloqué'); }, setItem: () => { throw new Error('bloqué'); } });
    expect(hand.readHand()).toBe('right');
    expect(() => hand.setHand('left')).not.toThrow();
    expect(document.body.classList.contains('hand-right')).toBe(false); // (le choix dure jusqu'au rechargement)
  });

  it('CSS : au doigt seulement, le joystick à droite, les boutons de vue et la caméra à gauche', () => {
    const block = handCss.slice(handCss.indexOf('@media (pointer: coarse) {'));
    expect(block).toMatch(/body\.hand-right #joystick \{ left: auto; right: calc\(20px \+ var\(--safe-r\)\); \}/);
    expect(block).toMatch(/body\.hand-right #touch-pad \{ right: auto; left: calc\(16px \+ var\(--safe-l\)\); \}/);
    expect(block).toMatch(/body\.hand-right #cam-btn \{ right: auto; left: calc\(14px \+ var\(--safe-l\)\); \}/);
    expect(block).toMatch(/body\.hand-right #gait-pad \{ right: auto; left:/);
    // (aucune règle hors d'un bloc « au doigt » : l'ordinateur garde sa disposition)
    const outside = handCss.replace(/\/\*[\s\S]*?\*\//g, '').split(/@media[^{]*\{/)[0];
    expect(outside.trim()).toBe('');
    for (const media of handCss.match(/@media[^{]*/g)) expect(media).toContain('(pointer: coarse)');
  });

  it('paysage : des boutons de vue de 54 px (48 au moins), et la feuille est chargée après hud.css', () => {
    expect(handCss).toMatch(/max-height: 480px\) \{[\s\S]*body\.hand-right \.pad-btn \{ width: 54px; height: 54px;/);
    expect(mainJs.indexOf('./ui/handedness.css')).toBeGreaterThan(mainJs.indexOf('./ui/hud.css'));
    expect(mainJs.indexOf('./ui/phone.css')).toBeGreaterThan(mainJs.indexOf('./ui/handedness.css'));
  });

  it('le tutoriel dit où est le joystick ; joystick caché : « touche le sol »', () => {
    vi.stubGlobal('matchMedia', (q) => ({ matches: /pointer: coarse/.test(q) }));
    const self = { profile: { name: 'Lina', mode: 'sandbox' }, animal: () => null, ui: { onScreenControls: () => true } };
    const move = { id: 'move' };
    expect(Tutorial.prototype.stepText.call(self, move)).toBe('Pour marcher, pousse le joystick, en bas à droite.');
    hand.setHand('left');
    expect(Tutorial.prototype.stepText.call(self, move)).toBe('Pour marcher, pousse le joystick, en bas à gauche.');
    self.ui.onScreenControls = () => false;
    expect(Tutorial.prototype.stepText.call(self, move)).toBe(i18n.t('tuto_move_touch'));
  });
});

describe('💬 les messages : un à la fois sur téléphone', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const fakeUi = () => {
    const ui = { toasts: new FakeEl('div'), hudCoin: new FakeEl('span') };
    for (const k of ['toast', 'showToast', 'addToastLine', 'toastTimers', 'nextToast']) ui[k] = UI.prototype[k];
    return ui;
  };
  const visible = (ui) => ui.toasts.children.filter((x) => !x.classList.contains('out')).map((x) => x.textContent);

  it.each(PHONES)('%i x %i, à pied : jamais deux à la fois, aucun perdu', (width, height) => {
    setScreen([width, height]);
    const ui = fakeUi();
    const seen = [];
    for (let i = 1; i <= 4; i++) ui.toast(`m${i}`, 3200);
    expect(visible(ui)).toEqual(['m1']);
    for (let k = 0; k < 5; k++) {
      expect(visible(ui).length).toBeLessThanOrEqual(1);
      visible(ui).forEach((x) => seen.includes(x) || seen.push(x));
      vi.advanceTimersByTime(3200);
    }
    expect(seen).toEqual(['m1', 'm2', 'm3', 'm4']);
  });

  it('la file est courte : quatre en attente au plus, cinq secondes chacun au plus', () => {
    const ui = fakeUi();
    for (let i = 1; i <= 8; i++) ui.toast(`m${i}`, 9000);
    expect(ui.toastWait.map((x) => x[0])).toEqual(['m5', 'm6', 'm7', 'm8']);
    expect(ui.toastWait.every((x) => x[1] <= 5000)).toBe(true);
  });

  it('ordinateur : un à la fois aussi', () => {
    setScreen(DESKTOP);
    const ui = fakeUi();
    for (let i = 1; i <= 3; i++) ui.toast(`m${i}`, 3200);
    expect(visible(ui)).toEqual(['m1']);
    vi.advanceTimersByTime(3200);
    expect(visible(ui)).toEqual(['m2']);
  });

  it('les défis du jour (quiet: jobs) : pas de message sur téléphone, une pastille sur les pièces', () => {
    const ui = fakeUi();
    expect(ui.toast('🎯 Défi du jour', 8000, { quiet: 'jobs' })).toBeNull();
    expect(visible(ui)).toEqual([]);
    expect(ui.coinDot).toBe(true);
    expect(ui.hudCoin.classList.contains('has-dot')).toBe(true);
    phoneHud.setCoinDot(ui, false); // (on ouvre les petits boulots : UI.openJobs)
    expect(ui.hudCoin.classList.contains('has-dot')).toBe(false);
  });

  it('« Bon retour » (quiet: word) : rien sur téléphone, le mot de fête suffit ; ni pastille', () => {
    const ui = fakeUi();
    ui.toast('☀️ Bon retour', 6000, { quiet: 'word' });
    expect(visible(ui)).toEqual([]);
    expect(ui.coinDot).toBeUndefined();
  });

  it('ordinateur : ces annonces restent des messages', () => {
    setScreen(DESKTOP);
    const ui = fakeUi();
    ui.toast('🎯 Défi du jour', 8000, { quiet: 'jobs' });
    ui.toast('☀️ Bon retour', 6000, { quiet: 'word' });
    expect(visible(ui)).toEqual(['🎯 Défi du jour']);
    vi.advanceTimersByTime(8000);
    expect(visible(ui)).toEqual(['☀️ Bon retour']);
    expect(ui.coinDot).toBeUndefined();
  });

  it('le jeu marque bien ces annonces (src/game/Game.js)', () => {
    const game = read('../src/game/Game.js');
    expect(game).toMatch(/t\('back_hello'\), 6000, \{ quiet: 'word' \}/);
    expect(game.match(/group: 'daily', quiet: 'jobs'/g)).toHaveLength(2);
  });
});

describe('🕐 le haut de l\'écran sur une ligne', () => {
  it('l\'heure seule, avec la vitesse si elle n\'est pas normale', () => {
    expect(phoneHud.shortClock(8 * 60 + 1, 1)).toBe('08:01');
    expect(phoneHud.shortClock(8 * 60 + 1, 0)).toBe('08:01 ⏸');
    expect(phoneHud.shortClock(21 * 60 + 30, 3)).toBe('21:30 ×3');
  });

  it('le détail du temps déplié : sa boîte sur téléphone, rien sur ordinateur ou replié', () => {
    const more = new FakeEl('div');
    more.rect = { left: 8, right: 338, top: 60, bottom: 200, width: 330, height: 140 };
    const hud = { querySelector: (sel) => (sel === '.hud-info.open .hud-more' ? more : null) };
    expect(phoneHud.hudMoreBox(hud)).toEqual({ left: 8, right: 338, top: 60, bottom: 200, width: 330 });
    expect(phoneHud.hudMoreBox({ querySelector: () => null })).toBeNull();
    setScreen(DESKTOP);
    expect(phoneHud.hudMoreBox(hud)).toBeNull();
  });

  it('CSS : une ligne, le détail hors du flux ; en portrait, Ferme et Voyager vont dans le Menu, des boutons de 44 px au moins', () => {
    expect(phoneCss).toMatch(/#hud \{ flex-direction: row;/);
    expect(phoneCss).toMatch(/\.hud-info \.hud-more \{\s*position: absolute; top: calc\(100% \+ 6px\)/);
    expect(phoneCss).toMatch(/\.hud-clock > i-ico, \.hud-clock > \.clock-text, \.hud-clock > \.clock-chev \{ display: none; \}/);
    expect(phoneCss).toMatch(/\.hud-btn\[data-id='farm'\], \.hud-btn\[data-id='travel'\] \{ display: none; \}/);
    for (const [, w] of phoneCss.matchAll(/\.hud-btn, \.hud-btn\.more \{[^}]*?min-width: (\d+)px/g)) expect(Number(w)).toBeGreaterThanOrEqual(44);
    // (ordinateur : ni l'heure seule ni les raccourcis de la bulle)
    expect(phoneCss).toMatch(/^\.clock-time, \.hud-line\.day, \.tuto-count, \.tuto-more, \.tuto-menu \{ display: none; \}/m);
  });

  it('le menu range Ferme et Voyager quand la barre les cache, et l\'Aide y est', () => {
    const ui = read('../src/ui/UI.js');
    expect(ui).toMatch(/barHides\('farm'\) \? item\('🚜', t\('farm'\), \(\) => this\.openFarm\(\), \{ id: 'farm' \}\)/);
    expect(ui).toMatch(/barHides\('travel'\) \? item\('🧭', t\('travel'\), \(\) => this\.openTravel\(\), \{ id: 'travel' \}\)/);
    expect(ui).toMatch(/item\('❓', t\('help'\), \(\) => openHelp\(this\), \{ id: 'help' \}\)/);
  });
});

describe('🐶 la bulle du guide et le suivi de quête, en court', () => {
  it('elle s\'efface pendant un mini-jeu et pendant la création de son vrai animal, pas devant un autre panneau', () => {
    const isTaken = (ui) => Tutorial.prototype.isScreenTaken.call({ ui });
    expect(isTaken({ panel: { petMaker: {} } })).toBe(true);
    expect(isTaken({ minigameOpen: true, panel: null })).toBe(true);
    expect(isTaken({ panel: {} })).toBe(false);
    expect(isTaken({ panel: null })).toBe(false);
  });

  const self = () => ({ profile: { name: 'Lina', mode: 'manage' }, animal: () => null, ui: { modalOpen: false }, targetWhy: null });

  it('téléphone : une phrase, sans la ligne d\'aide ; l\'aide qui débloque et le mot de la fin restent', () => {
    vi.stubGlobal('matchMedia', (q) => ({ matches: /pointer: coarse/.test(q) }));
    const s = self();
    expect(Tutorial.prototype.subHint.call(s, { id: 'journal' })).toBe('');
    expect(Tutorial.prototype.subHint.call(s, { id: 'move' })).toBe('');
    expect(Tutorial.prototype.subHint.call(s, { id: 'end' })).toBe(i18n.t('tuto_end_money', { money: 100 }));
    s.targetWhy = 'close';
    expect(Tutorial.prototype.subHint.call(s, { id: 'journal' })).toBe('Ferme d\'abord la fenêtre avec ✕.');
  });

  it('ordinateur : la ligne d\'aide est toujours là', () => {
    setScreen(DESKTOP);
    expect(Tutorial.prototype.subHint.call(self(), { id: 'journal' })).toBe(i18n.t('tuto_journal_hint'));
  });

  it('le menu ouvert n\'est pas « un message à lire »', () => {
    const s = self();
    s.ui = { modalOpen: true, modal: { querySelector: (sel) => (sel === '.more-sheet' ? {} : null) } };
    expect(Tutorial.prototype.subHint.call(s, { id: 'farm' })).toBe('');
    // (une vraie fenêtre : le guide dit le nom de son bouton, pas « OK »)
    const ok = { childNodes: [{ nodeName: '#text', textContent: 'Super !' }] };
    s.ui.modal.querySelector = (sel) => (sel === 'button.primary' ? ok : null);
    expect(Tutorial.prototype.subHint.call(s, { id: 'farm' })).toBe('Lis le message, puis touche « Super ! ».');
  });

  it('CSS : plus de rangée de tirets ni de « Passer » en haut ; « 1/12 » discret et « ⋯ » de 44 px', () => {
    expect(phoneCss).toMatch(/\.tuto-top > :is\(\.tuto-emoji, \.tuto-dots, \.tuto-icon, \.tuto-skip\) \{ display: none; \}/);
    expect(phoneCss).toMatch(/\.tuto-count \{ display: inline; font-size: var\(--fs-2xs\);/);
    expect(phoneCss).toMatch(/\.tuto-more \{\s*display: inline-grid; place-items: center; min-width: 44px; min-height: 44px;/);
    expect(phoneCss).toMatch(/#tuto-bubble\.menu-open \.tuto-menu \{ display: flex;/);
    expect(phoneCss).toMatch(/\.tuto-menu-btn \{[^}]*min-height: 44px;/);
  });

  it('CSS : le suivi sans guidage ne montre que le nom et « 0/1 », sans les petits points', () => {
    expect(phoneCss).toMatch(/\.qt-switch-dots \{ display: none; \}/);
    expect(phoneCss).toMatch(/#quest-tracker\.side-right:not\(\.step-only, \.blocked, \.folded\) \.qt-where \{ display: none; \}/);
  });

  it('moins d\'animations : la pastille et le petit menu sans mouvement', () => {
    expect(phoneCss).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.hud-info \.coin\.has-dot::after, #tuto-bubble\.menu-open \.tuto-menu \{ animation: none; \}/);
  });

  it('les textes existent en français et en anglais', () => {
    const keys = ['hand_title', 'hand_right', 'hand_left', 'tuto_more', 'tuto_move_joyRight', 'tuto_move_joyLeft'];
    for (const lang of ['fr', 'en']) {
      i18n.setLang(lang);
      for (const k of keys) expect(i18n.t(k), `${lang} ${k}`).not.toBe(k);
    }
    i18n.setLang('fr');
  });
});
