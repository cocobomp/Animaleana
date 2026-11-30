// 📱 Ce que l'appli des stores montre (APP.native, iPhone et Android) : ni compte Google, ni « 💌 Ton avis », ni
// version « à emporter », ni état du cache hors ligne, ni « Rechercher une mise à jour », ni mesures des vignettes ;
// les liens des crédits passent par le contrôle parental (src/ui/parentGate.js) ; le coin des parents
// (src/ui/parentsCorner.js) et la politique de confidentialité (public/confidentialite.html, public/privacy.html) ;
// la langue par défaut (celle de l'appareil). Le site, lui, ne change pas. Faux DOM (tests/helpers/fakeDom.js).
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './helpers/fakeDom.js';
import viteConfig from '../vite.config.js';

// Le SDK Firebase n'est jamais chargé dans l'appli : ces faux modules notent s'ils l'ont été.
const sdk = vi.hoisted(() => ({ loaded: [] }));
vi.mock('firebase/app', () => {
  sdk.loaded.push('app');
  return { initializeApp: () => ({}), getApps: () => [] };
});
vi.mock('firebase/auth', () => {
  sdk.loaded.push('auth');
  return { getAuth: () => ({}) };
});
vi.mock('firebase/firestore', () => {
  sdk.loaded.push('firestore');
  return { getFirestore: () => ({}) };
});

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

/** Les adresses de l'appli : Android (https://localhost, androidScheme) et iOS (capacitor://localhost, iosScheme). */
const APP_LOCATION = {
  android: { protocol: 'https:', hostname: 'localhost', origin: 'https://localhost', href: 'https://localhost/' },
  ios: { protocol: 'capacitor:', hostname: 'localhost', origin: 'capacitor://localhost', href: 'capacitor://localhost/' },
};
const SITE = { protocol: 'https:', hostname: 'lafermeamadichelle.web.app', origin: 'https://lafermeamadichelle.web.app', href: 'https://lafermeamadichelle.web.app/' };

// ---------------------------------------------------------------- sans interface

describe('📱 ni compte Google ni « 💌 Ton avis » dans l\'appli (le site ne change pas)', () => {
  let P; // src/native/platform.js
  let FBS; // src/cloud/firebase.js
  let FB; // src/cloud/feedback.js

  beforeAll(async () => {
    vi.resetModules();
    P = await import('../src/native/platform.js');
    FBS = await import('../src/cloud/firebase.js');
    FB = await import('../src/cloud/feedback.js');
  });
  afterEach(() => {
    P.APP.native = false;
    P.APP.platform = null;
    vi.unstubAllGlobals();
  });

  for (const platform of ['ios', 'android']) {
    it(`${platform} : cloudSupported, feedbackAvailable et feedbackShown faux, même à l'adresse https de l'appli`, async () => {
      Object.assign(P.APP, { native: true, platform });
      const loc = APP_LOCATION[platform];
      vi.stubGlobal('location', loc);
      expect(FBS.cloudSupported(loc)).toBe(false);
      expect(FBS.cloudSupported({ protocol: 'https:' })).toBe(false);
      expect(FB.feedbackAvailable(loc)).toBe(false);
      expect(FB.feedbackShown(loc)).toBe(false);
      expect(FB.canSendNow(loc, { onLine: true })).toBe(false);
      expect(await FB.submitFeedback({ mood: 'love', text: 'Super' }, {})).toBe('offsite');
      // Firebase n'est jamais chargé (et le build de l'appli ne le contient même pas : vite.config.js, __NATIVE__).
      sdk.loaded.length = 0;
      await expect(FBS.loadFirebase()).rejects.toMatchObject({ code: 'unavailable' });
      expect(sdk.loaded).toEqual([]);
    });
  }

  it('le site : compte et avis proposés en https, pas dans la version fichier', () => {
    expect(P.APP.native).toBe(false);
    expect(FBS.cloudSupported({ protocol: 'https:' })).toBe(true);
    expect(FBS.cloudSupported({ protocol: 'http:' })).toBe(true);
    expect(FBS.cloudSupported({ protocol: 'file:' })).toBe(false);
    expect(FB.feedbackShown({ protocol: 'https:' })).toBe(true);
    expect(FB.feedbackAvailable({ protocol: 'file:' })).toBe(false);
  });

  it('startFeedback ne fait rien dans l\'appli (ni minuterie ni écoute du réseau) ; sur le site, si', async () => {
    const run = async (native) => {
      vi.resetModules();
      const p = await import('../src/native/platform.js');
      const f = await import('../src/cloud/feedback.js');
      Object.assign(p.APP, { native, platform: native ? 'android' : null });
      const listened = [];
      vi.stubGlobal('addEventListener', (type) => listened.push(type));
      const timers = vi.spyOn(globalThis, 'setTimeout');
      const before = timers.mock.calls.length;
      f.startFeedback({ delayMs: 50 });
      const started = timers.mock.calls.length - before;
      timers.mockRestore();
      p.APP.native = false;
      return { listened, started };
    };
    expect(await run(true)).toEqual({ listened: [], started: 0 });
    const site = await run(false);
    expect(site.listened).toContain('online');
    expect(site.started).toBe(1);
  });
});

// ---------------------------------------------------------------- la langue

describe('🌍 la langue par défaut : celle de l\'appareil (anglais ou français)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('defaultLang : anglais si l\'appareil est en anglais, français pour tout le reste', async () => {
    const { defaultLang } = await import('../src/i18n.js');
    expect(defaultLang({ language: 'en-US' })).toBe('en');
    expect(defaultLang({ language: 'en-GB' })).toBe('en');
    expect(defaultLang({ language: 'en' })).toBe('en');
    expect(defaultLang({ language: 'EN-au' })).toBe('en');
    expect(defaultLang({ language: 'fr-CH' })).toBe('fr');
    expect(defaultLang({ language: 'de-CH' })).toBe('fr');
    expect(defaultLang({ language: 'es' })).toBe('fr');
    expect(defaultLang({ language: 'eng' })).toBe('fr');
    expect(defaultLang({ language: 'en_GB' })).toBe('en');
    expect(defaultLang({})).toBe('fr');
    expect(defaultLang(undefined)).toBe('fr');
    expect(defaultLang(null)).toBe('fr');
  });

  const fresh = async ({ stored = null, language } = {}) => {
    vi.stubGlobal('localStorage', fakeStorage(stored ? { 'animaleana.lang': stored } : {}));
    vi.stubGlobal('navigator', language === undefined ? {} : { language });
    vi.resetModules();
    return (await import('../src/i18n.js')).getLang();
  };

  it('rien de choisi : la langue de l\'appareil ; une langue choisie (gardée) l\'emporte toujours', async () => {
    expect(await fresh({ language: 'en-US' })).toBe('en');
    expect(await fresh({ language: 'fr-FR' })).toBe('fr');
    expect(await fresh({ language: 'it-CH' })).toBe('fr');
    expect(await fresh({})).toBe('fr');
    expect(await fresh({ stored: 'fr', language: 'en-US' })).toBe('fr');
    expect(await fresh({ stored: 'en', language: 'fr-CH' })).toBe('en');
    expect(await fresh({ stored: 'de', language: 'en-GB' })).toBe('en'); // (une valeur inconnue : comme rien)
  });

  it('les tests tournent sur un appareil « français » (tests/helpers/frenchDevice.js), quel que soit l\'ordinateur', () => {
    expect(globalThis.navigator?.language).toBe('fr-FR');
  });
});

// ---------------------------------------------------------------- contrôle parental (logique)

describe('👪 le contrôle parental', () => {
  let G; // src/ui/parentGate.js
  let i18n;
  let P;

  beforeAll(async () => {
    installFakeDom({ width: 360, height: 740 });
    vi.resetModules();
    i18n = await import('../src/i18n.js');
    i18n.setLang('fr');
    G = await import('../src/ui/parentGate.js');
    P = await import('../src/native/platform.js');
  });
  afterEach(() => {
    P.APP.native = false;
    P.APP.platform = null;
    vi.unstubAllGlobals();
  });

  function fakeUi() {
    return {
      shown: [], closed: 0,
      showModal(c) { this.box = c; this.shown.push(c); document.body.append(c); },
      hideModal() { this.closed++; this.box?.remove(); },
    };
  }
  const all = (root, pred) => {
    const out = [];
    const walk = (n) => { for (const c of n.children ?? []) { if (pred(c)) out.push(c); walk(c); } };
    walk(root);
    return out;
  };
  const cls = (root, c) => all(root, (n) => n.classList?.contains(c));
  const btn = (root, text) => all(root, (n) => n.tagName === 'BUTTON' && n.textContent === text)[0];
  const click = (el) => el.listeners.click.forEach((fn) => fn({ currentTarget: el, preventDefault() {} }));
  const typeDigits = (ui, s) => { for (const d of s) click(all(ui.box, (n) => n.getAttribute?.('data-digit') === d)[0]); };
  /** La réponse à la question affichée (« 7 × 8 = ? »). */
  const answerOf = (ui) => {
    const [a, b] = cls(ui.box, 'pg-question')[0].textContent.match(/\d+/g).map(Number);
    return String(a * b);
  };

  it('la question : deux nombres de 6 à 9, au hasard ; la réponse en chiffres', () => {
    expect(G.gateQuestion(() => 0)).toEqual({ a: 6, b: 6, answer: 36 });
    expect(G.gateQuestion(() => 0.9999)).toEqual({ a: 9, b: 9, answer: 81 });
    expect(G.gateQuestion(() => 1)).toEqual({ a: 9, b: 9, answer: 81 }); // (jamais 10)
    const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const q = G.gateQuestion();
      expect(q.a).toBeGreaterThanOrEqual(6);
      expect(q.a).toBeLessThanOrEqual(9);
      expect(q.b).toBeGreaterThanOrEqual(6);
      expect(q.b).toBeLessThanOrEqual(9);
      expect(q.answer).toBe(q.a * q.b);
      seen.add(`${q.a}x${q.b}`);
    }
    expect(seen.size).toBe(16);
    const q = { a: 7, b: 8, answer: 56 };
    expect(G.rightAnswer(q, '56')).toBe(true);
    expect(G.rightAnswer(q, '056')).toBe(true);
    expect(G.rightAnswer(q, '65')).toBe(false);
    expect(G.rightAnswer(q, '')).toBe(false);
    expect(G.rightAnswer(q, '5 6')).toBe(false);
    expect(G.rightAnswer(q, '56.0')).toBe(false);
  });

  it('la fenêtre : « Demande à un adulte », la question en grand, un pavé de chiffres, Annuler (Échap)', () => {
    const ui = fakeUi();
    G.askParent(ui, { rand: () => 0.3 });
    expect(ui.box.classList.contains('pg-sheet')).toBe(true);
    expect(ui.box.textContent).toContain('👪 Demande à un adulte');
    expect(ui.box.textContent).toContain('un adulte répond à cette question');
    expect(cls(ui.box, 'pg-question')[0].textContent).toBe('7 × 7 = ?');
    const keys = cls(ui.box, 'pg-key');
    expect(keys.map((k) => k.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK']);
    expect(keys.find((k) => k.textContent === '⌫').getAttribute('aria-label')).toBe('Effacer un chiffre');
    expect(cls(ui.box, 'pg-ok')[0].disabled).toBe(true); // (rien de tapé)
    expect(btn(ui.box, 'Annuler').getAttribute('data-escape')).toBe('');
    // (en anglais aussi)
    i18n.setLang('en');
    const en = fakeUi();
    G.askParent(en);
    expect(en.box.textContent).toContain('Ask a grown-up');
    expect(btn(en.box, 'Cancel')).toBeTruthy();
    i18n.setLang('fr');
  });

  it('bonne réponse : la fenêtre se ferme, réponse true', async () => {
    const ui = fakeUi();
    const p = G.askParent(ui, { rand: () => 0.3 }); // 7 × 7
    typeDigits(ui, '4');
    expect(cls(ui.box, 'pg-typed')[0].textContent).toBe('4');
    typeDigits(ui, '9');
    expect(cls(ui.box, 'pg-ok')[0].disabled).toBe(false);
    click(cls(ui.box, 'pg-ok')[0]);
    await expect(p).resolves.toBe(true);
    expect(ui.closed).toBe(1);
  });

  it('⌫ efface un chiffre ; 3 chiffres au plus ; au clavier : chiffres, Retour arrière, Entrée', async () => {
    const ui = fakeUi();
    const p = G.askParent(ui, { rand: () => 0.3 });
    typeDigits(ui, '12345');
    expect(cls(ui.box, 'pg-typed')[0].textContent).toBe('123');
    click(cls(ui.box, 'pg-erase')[0]);
    click(cls(ui.box, 'pg-erase')[0]);
    click(cls(ui.box, 'pg-erase')[0]);
    expect(cls(ui.box, 'pg-typed')[0].textContent).toBe('');
    const key = (k) => ui.box.listeners.keydown.forEach((fn) => fn({ key: k, target: ui.box, preventDefault() {} }));
    key('4');
    key('8');
    key('Backspace');
    key('9');
    key('Enter');
    await expect(p).resolves.toBe(true);
  });

  it('mauvaise réponse : une autre question et les essais qui restent ; à la troisième, c\'est fini (false)', async () => {
    const ui = fakeUi();
    let r = 0;
    const seq = [0, 0, 0.3, 0.3, 0.99, 0.99]; // 6 × 6, puis 7 × 7, puis 9 × 9
    const p = G.askParent(ui, { rand: () => seq[r++ % seq.length] });
    expect(cls(ui.box, 'pg-question')[0].textContent).toBe('6 × 6 = ?');
    typeDigits(ui, '35');
    click(cls(ui.box, 'pg-ok')[0]);
    expect(cls(ui.box, 'pg-question')[0].textContent).toBe('7 × 7 = ?'); // (nouvelle question)
    expect(cls(ui.box, 'pg-typed')[0].textContent).toBe('');
    expect(cls(ui.box, 'pg-status')[0].textContent).toBe('Ce n\'est pas ça. Encore 2 essais, avec une nouvelle question.');
    typeDigits(ui, '36'); // (la réponse de l'ancienne question ne vaut plus)
    click(cls(ui.box, 'pg-ok')[0]);
    expect(cls(ui.box, 'pg-question')[0].textContent).toBe('9 × 9 = ?');
    expect(cls(ui.box, 'pg-status')[0].textContent).toBe('Ce n\'est pas ça. Dernier essai, avec une nouvelle question.');
    typeDigits(ui, '80');
    click(cls(ui.box, 'pg-ok')[0]);
    expect(ui.box.textContent).toContain('Ce n\'est pas la bonne réponse. Demande à un adulte de t\'aider 🙂');
    expect(cls(ui.box, 'pg-key')).toEqual([]); // (plus de pavé)
    expect(ui.closed).toBe(0);
    const ok = btn(ui.box, 'OK');
    expect(ok.getAttribute('data-escape')).toBe('');
    click(ok);
    await expect(p).resolves.toBe(false);
    expect(ui.closed).toBe(1);
  });

  it('Annuler : false, la fenêtre se ferme ; un double tap ne répond pas deux fois', async () => {
    const ui = fakeUi();
    const p = G.askParent(ui);
    click(btn(ui.box, 'Annuler'));
    click(btn(ui.box, 'Annuler'));
    await expect(p).resolves.toBe(false);
    expect(ui.closed).toBe(1);
  });

  it('openOutside : l\'adresse n\'est ouverte qu\'après la bonne réponse ; un deuxième tap pendant la question ne fait rien', async () => {
    const opened = [];
    const open = (u) => opened.push(u);
    expect(await G.openOutside({}, 'https://threejs.org', { ask: async () => false, open })).toBe(false);
    expect(opened).toEqual([]);
    let answer;
    const first = G.openOutside({}, 'https://threejs.org', { ask: () => new Promise((r) => { answer = r; }), open });
    expect(await G.openOutside({}, 'https://autre.example', { ask: async () => true, open })).toBe(false);
    answer(true);
    expect(await first).toBe(true);
    expect(opened).toEqual(['https://threejs.org']);
    expect(await G.openOutside({}, '', { ask: async () => true, open })).toBe(false);
  });

  it('openExternal : dans l\'appli (iOS, Android), une navigation que Capacitor confie au système ; sur le site, un nouvel onglet', () => {
    const win = () => ({ location: { assign: vi.fn() }, open: vi.fn() });
    for (const platform of ['ios', 'android']) {
      Object.assign(P.APP, { native: true, platform });
      const w = win();
      G.openExternal('https://threejs.org', { win: w });
      expect(w.location.assign).toHaveBeenCalledWith('https://threejs.org');
      expect(w.open).not.toHaveBeenCalled();
    }
    Object.assign(P.APP, { native: false, platform: null });
    const site = win();
    G.openExternal('https://threejs.org', { win: site });
    expect(site.open).toHaveBeenCalledWith('https://threejs.org', '_blank', 'noopener');
    expect(site.location.assign).not.toHaveBeenCalled();
    const mail = win();
    G.openExternal('mailto:a@b.ch', { win: mail }); // (un e-mail : l'appli Mail, la page reste)
    expect(mail.location.assign).toHaveBeenCalledWith('mailto:a@b.ch');
  });
});

// ---------------------------------------------------------------- l'interface : appli ou site

describe('🪟 ce que montrent l\'écran des profils, les Réglages, le menu, l\'Aide et les crédits', () => {
  let i18n;
  let UI;
  let panels;
  let screens;
  let help;
  let credits;
  let updates;
  let saveGame;
  let P;

  beforeAll(async () => {
    installFakeDom({ width: 360, height: 740 });
    vi.resetModules();
    i18n = await import('../src/i18n.js');
    i18n.setLang('fr');
    ({ UI } = await import('../src/ui/UI.js'));
    panels = await import('../src/ui/panels.js');
    screens = await import('../src/ui/screens.js');
    help = await import('../src/ui/help.js');
    credits = await import('../src/ui/credits.js');
    updates = await import('../src/ui/updates.js');
    saveGame = await import('../src/ui/saveGame.js');
    P = await import('../src/native/platform.js');
  }, 120000);
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage({ 'animaleana.profiles': JSON.stringify([{ id: 'p1', name: 'Léa' }]) }));
  });
  afterEach(() => {
    P.APP.native = false;
    P.APP.platform = null;
    delete window.offlineState;
    vi.unstubAllGlobals();
  });

  const inApp = (platform) => {
    Object.assign(P.APP, { native: true, platform });
    vi.stubGlobal('location', { ...APP_LOCATION[platform], assign: vi.fn() });
    window.offlineState = 'app'; // (src/main.js, dans l'appli)
  };
  const onSite = () => {
    vi.stubGlobal('location', { ...SITE, assign: vi.fn() });
    window.offlineState = 'ready';
  };
  function fakeUi(game = { running: false }) {
    return {
      game, panel: null, shown: [], closed: 0, modalOpen: false, modalQueue: [], modal: { contains: () => false },
      showModal(c) { this.box = c; this.shown.push(c); document.body.append(c); },
      hideModal() { this.closed++; this.box?.remove(); },
      toast() {},
    };
  }
  const flat = (x) => [x].flat(Infinity).filter(Boolean).flatMap((n) => [n, ...(n.children ? flat(n.children) : [])]);
  const texts = (x) => flat(x).map((n) => n.textContent ?? '').join('\n');
  const click = (el, ev = {}) => el.listeners.click.forEach((fn) => fn({ currentTarget: el, preventDefault() {}, ...ev }));
  const profilesScreen = () => {
    const pui = fakeUi();
    pui.screen = document.createElement('div');
    screens.showProfiles(pui);
    return pui;
  };
  const settings = () => {
    let spec = null;
    const ui = fakeUi({
      running: true, profile: { settings: {}, mode: 'manage', place: 'maison' }, rig: { mode: 'third' }, quality: 'high',
      thumbs: { enabled: true, stats: () => ({ made: 3, cacheCount: 3, cacheBytes: 4096, avgCpuMs: 4, maxCpuMs: 9 }) },
    });
    Object.assign(ui, { openPanel: (s) => { spec = s; }, onScreenControls: () => true, tutorial: null });
    panels.openSettings(ui);
    return { ui, nodes: flat(spec.render()) };
  };
  const moreMenu = () => {
    const shown = [];
    UI.prototype.openMore.call({ game: { paused: false, profile: {} }, showModal: (c) => shown.push(c), hideModal: () => {} });
    return flat(shown[0]);
  };
  const helpPanel = (ui = fakeUi()) => {
    let spec = null;
    Object.assign(ui, { openPanel: (s) => { spec = s; } });
    help.openHelp(ui);
    return { ui, nodes: flat(spec.render()) };
  };

  for (const platform of ['ios', 'android']) {
    it(`${platform} : écran des profils sans compte, avis, « à emporter » ni état du cache ; la version et 👪 restent`, () => {
      inApp(platform);
      const pui = profilesScreen();
      const nodes = flat(pui.screen);
      const all = texts(pui.screen);
      expect(pui.screen.findAll('portable')).toEqual([]);
      expect(pui.screen.findAll('offline')).toEqual([]);
      expect(pui.screen.findAll('fb-open')).toEqual([]);
      expect(pui.screen.findAll('cloud')).toEqual([]);
      expect(all).not.toMatch(/undefined|https|Emporter|Télécharge|installe|adresse du jeu|Google|Ton avis/);
      expect(pui.screen.findAll('version')[0].textContent).toMatch(/^v\d+\.\d+\.\d+/);
      expect(all).toContain('Pour changer d\'appareil : garde ta partie dans un fichier.');
      const par = nodes.find((n) => n.classList?.contains('par-open'));
      expect(par.textContent).toBe('👪 Coin des parents');
      click(par);
      expect(pui.box.classList.contains('par-sheet')).toBe(true);
    });

    it(`${platform} : ⚙️ Réglages sans « Rechercher une mise à jour » ni mesures des vignettes ; 👪 Coin des parents`, () => {
      inApp(platform);
      const { nodes } = settings();
      const all = texts(nodes);
      expect(nodes.some((n) => n.tagName === 'BUTTON' && /🔄|mise à jour/.test(n.textContent))).toBe(false);
      expect(all).not.toMatch(/🖼️|Vignettes 3D|Ton avis|adresse du jeu/);
      expect(nodes.some((n) => n.tagName === 'BUTTON' && n.textContent === '👪 Coin des parents')).toBe(true);
      expect(all).toContain('Pour changer d\'appareil : garde ta partie dans un fichier.');
    });

    it(`${platform} : ⋯ Plus sans 💌 ; ❓ Aide sans la fiche « Ton avis », avec 👪 en bas`, () => {
      inApp(platform);
      expect(moreMenu().some((n) => /Ton avis|💌/.test(n.textContent ?? ''))).toBe(false);
      expect(help.searchHelp('donner mon avis').map((x) => x.id)).not.toContain('feedback');
      const { nodes } = helpPanel();
      expect(nodes.some((n) => n.tagName === 'BUTTON' && n.textContent === '👪 Coin des parents')).toBe(true);
    });

    it(`${platform} : un lien des crédits ne s'ouvre jamais d'un seul tap ; la question d'abord, puis le navigateur du système`, async () => {
      inApp(platform);
      const { ui, nodes } = helpPanel();
      const links = nodes.filter((n) => n.tagName === 'A');
      expect(links.length).toBeGreaterThan(10);
      for (const a of links) {
        expect(a.getAttribute('href')).toBe('#'); // (pas la vraie adresse : ni aperçu ni « Ouvrir » à l'appui long)
        expect(a.getAttribute('target')).toBeNull();
        expect(a.classList.contains('gated-link')).toBe(true);
      }
      const three = links.find((a) => a.textContent === 'three.js');
      expect(three.getAttribute('data-url')).toBe('https://threejs.org');
      let prevented = 0;
      click(three, { preventDefault: () => { prevented++; } });
      expect(prevented).toBe(1);
      expect(location.assign).not.toHaveBeenCalled();
      expect(ui.box.classList.contains('pg-sheet')).toBe(true); // (le contrôle parental)
      // Un enfant qui se trompe trois fois : rien ne s'ouvre.
      for (let i = 0; i < 3; i++) {
        const digit = flat(ui.box).find((n) => n.getAttribute?.('data-digit') === '1');
        click(digit);
        click(flat(ui.box).find((n) => n.classList?.contains('pg-ok')));
      }
      click(flat(ui.box).find((n) => n.tagName === 'BUTTON' && n.textContent === 'OK'));
      await new Promise((r) => setTimeout(r, 0));
      expect(location.assign).not.toHaveBeenCalled();
      // Un adulte : la bonne réponse, puis la page dans le navigateur du système (navigation confiée par Capacitor).
      click(three);
      const [a, b] = flat(ui.box).find((n) => n.classList?.contains('pg-question')).textContent.match(/\d+/g).map(Number);
      for (const d of String(a * b)) click(flat(ui.box).find((n) => n.getAttribute?.('data-digit') === d));
      click(flat(ui.box).find((n) => n.classList?.contains('pg-ok')));
      await new Promise((r) => setTimeout(r, 0));
      expect(location.assign).toHaveBeenCalledWith('https://threejs.org');
    });

    it(`${platform} : un fichier d'une version plus récente : « mets l'appli à jour » (store), sans bouton de mise à jour du site`, async () => {
      inApp(platform);
      const ui = fakeUi();
      await saveGame.restoreFromFile(ui, { size: 60, text: async () => JSON.stringify({ kind: 'animadichelle-save', format: 99, profiles: [] }) });
      const all = texts(ui.box);
      expect(all).toContain('Demande à un adulte de mettre l\'appli à jour (App Store ou Google Play), puis réessaie.');
      expect(all).not.toMatch(/adresse|Internet|🔄/);
    });
  }

  it('📱 updates.js : jamais de bandeau ni de recherche dans l\'appli', async () => {
    inApp('android');
    const root = document.createElement('div');
    updates.initUpdates(root, () => {});
    expect(root.children).toEqual([]);
    expect(await updates.checkForUpdate()).toBe('unavailable');
  });

  it('le site ne change pas : profils (avis, « à emporter », état du cache), Réglages (mise à jour, vignettes), ⋯ Plus, Aide', () => {
    onSite();
    const pui = profilesScreen();
    expect(pui.screen.findAll('portable').length).toBe(1);
    expect(texts(pui.screen.findAll('portable'))).toContain('📦 Emporter le jeu sur un ordinateur');
    expect(pui.screen.findAll('offline')[0].textContent).toBe('✅ Prêt : le jeu marche maintenant sans Internet');
    expect(pui.screen.findAll('fb-open').length).toBe(1);
    expect(pui.screen.findAll('cloud').length).toBe(1);
    expect(texts(pui.screen)).toContain('Pour changer d\'appareil, ou si l\'adresse du jeu change : garde ta partie dans un fichier.');
    expect(pui.screen.findAll('par-open').length).toBe(1); // (le coin des parents est aussi sur le site)
    const { nodes } = settings();
    expect(nodes.some((n) => n.tagName === 'BUTTON' && n.textContent === '🔄 Rechercher une mise à jour')).toBe(true);
    expect(texts(nodes)).toContain('🖼️ Vignettes 3D : 3 images');
    expect(moreMenu().some((n) => (n.textContent ?? '').includes('💌'))).toBe(true);
    expect(help.searchHelp('donner mon avis').map((x) => x.id)).toContain('feedback');
  });

  it('le site : les liens des crédits restent de simples liens (nouvel onglet), sans question', () => {
    onSite();
    const links = flat(credits.creditsBlock(fakeUi())).filter((n) => n.tagName === 'A');
    expect(links.length).toBeGreaterThan(10);
    for (const a of links) {
      expect(a.getAttribute('href')).toMatch(/^https:\/\//);
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
      expect(a.listeners.click).toBeUndefined();
    }
  });

  it('le site : un fichier plus récent propose toujours « 🔄 Rechercher une mise à jour »', async () => {
    onSite();
    const ui = fakeUi();
    await saveGame.restoreFromFile(ui, { size: 60, text: async () => JSON.stringify({ kind: 'animadichelle-save', format: 99, profiles: [] }) });
    expect(texts(ui.box)).toContain('Mets le jeu à jour');
    expect(flat(ui.box).some((n) => n.tagName === 'BUTTON' && n.textContent === '🔄 Rechercher une mise à jour')).toBe(true);
  });
});

// ---------------------------------------------------------------- le coin des parents

describe('👪 le coin des parents', () => {
  let C; // src/ui/parentsCorner.js
  let contact;
  let i18n;
  let P;

  beforeAll(async () => {
    installFakeDom({ width: 360, height: 740 });
    vi.resetModules();
    i18n = await import('../src/i18n.js');
    i18n.setLang('fr');
    C = await import('../src/ui/parentsCorner.js');
    contact = await import('../src/native/contact.js');
    P = await import('../src/native/platform.js');
  });
  afterEach(() => {
    P.APP.native = false;
    P.APP.platform = null;
    i18n.setLang('fr');
    vi.unstubAllGlobals();
  });

  function fakeUi() {
    return {
      shown: [], closed: 0,
      showModal(c) { this.box = c; this.shown.push(c); document.body.append(c); },
      hideModal() { this.closed++; this.box?.remove(); },
    };
  }
  const flat = (x) => [x].flat(Infinity).filter(Boolean).flatMap((n) => [n, ...(n.children ? flat(n.children) : [])]);
  const cls = (root, c) => flat(root).filter((n) => n.classList?.contains(c));
  const btn = (root, text) => flat(root).find((n) => n.tagName === 'BUTTON' && n.textContent === text);
  const click = (el) => el.listeners.click.forEach((fn) => fn({ currentTarget: el, preventDefault() {} }));

  it('l\'adresse de contact : pas encore choisie (null) ; un lien mailto seulement pour une vraie adresse', () => {
    expect(contact.CONTACT_EMAIL).toBeNull();
    expect(contact.mailtoUrl()).toBeNull();
    expect(contact.mailtoUrl('pas une adresse')).toBeNull();
    expect(contact.mailtoUrl('a@b.ch?bcc=x@y.ch')).toBeNull();
    expect(contact.mailtoUrl('contact@exemple.ch')).toBe('mailto:contact@exemple.ch?subject=La%20ferme%20%C3%A0%20Madichelle');
  });

  it('dans l\'appli : rien ne quitte l\'appareil ; les parties ; les liens protégés ; contact par les stores (pas d\'e-mail)', () => {
    Object.assign(P.APP, { native: true, platform: 'ios' });
    vi.stubGlobal('location', APP_LOCATION.ios);
    const ui = fakeUi();
    C.openParentsCorner(ui);
    const text = ui.box.textContent;
    expect(ui.box.classList.contains('par-sheet')).toBe(true);
    expect(text).toContain('👪 Coin des parents');
    expect(text).toContain('Rien ne quitte l\'appareil. Pas de compte, pas de publicité, pas de mesure d\'audience ni de pistage, pas d\'achat dans l\'appli.');
    expect(text).toContain('iCloud ou Google');
    expect(text).toContain('« 💾 Sauvegarder ma partie » fait un fichier');
    expect(text).toContain('passent d\'abord par une question pour les adultes');
    expect(text).toContain('Écrivez-nous depuis la page du jeu sur l\'App Store ou Google Play.');
    expect(cls(ui.box, 'par-mail')).toEqual([]);
    expect(text).not.toMatch(/Ton avis|compte Google/);
    expect(btn(ui.box, 'Fermer').getAttribute('data-escape')).toBe('');
    click(btn(ui.box, 'Fermer'));
    expect(ui.closed).toBe(1);
  });

  it('sur le site : la sauvegarde en ligne et « Ton avis » sont dites facultatives', () => {
    vi.stubGlobal('location', SITE);
    const ui = fakeUi();
    C.openParentsCorner(ui);
    expect(ui.box.textContent).toContain('Deux choses facultatives envoient des données');
    expect(ui.box.textContent).not.toContain('passent d\'abord par une question');
  });

  it('la politique de confidentialité se lit DANS le jeu : un cadre de la page du jeu (FR ou EN), sans code ni sortie', () => {
    Object.assign(P.APP, { native: true, platform: 'android' });
    vi.stubGlobal('location', APP_LOCATION.android);
    const ui = fakeUi();
    C.openParentsCorner(ui);
    click(cls(ui.box, 'par-read')[0]);
    const frame = flat(ui.box).find((n) => n.tagName === 'IFRAME');
    expect(frame.getAttribute('src')).toBe('./confidentialite.html');
    expect(frame.getAttribute('sandbox')).toBe('allow-same-origin'); // (pas allow-scripts, allow-popups ni allow-top-navigation)
    expect(frame.getAttribute('title')).toBe('Politique de confidentialité');
    expect(ui.box.classList.contains('par-wide')).toBe(true);
    // ← Retour (Échap) : l'accueil du coin des parents
    const back = btn(ui.box, '← Retour');
    expect(back.getAttribute('data-escape')).toBe('');
    click(back);
    expect(ui.box.classList.contains('par-wide')).toBe(false);
    expect(cls(ui.box, 'par-read').length).toBe(1);
    // En anglais : privacy.html
    i18n.setLang('en');
    const en = fakeUi();
    C.openParentsCorner(en, { view: 'policy' });
    expect(flat(en.box).find((n) => n.tagName === 'IFRAME').getAttribute('src')).toBe('./privacy.html');
    expect(en.box.textContent).toContain('Privacy policy');
  });

  it('version « à emporter » (fichier) : l\'adresse de la politique en ligne, pas de cadre', () => {
    vi.stubGlobal('location', { protocol: 'file:', href: 'file:///x/ferme-madichelle.html' });
    const ui = fakeUi();
    C.openParentsCorner(ui);
    expect(cls(ui.box, 'par-read')).toEqual([]);
    expect(ui.box.textContent).toContain('https://lafermeamadichelle.web.app/confidentialite.html');
  });

  it('avec une adresse de contact : « ✉️ Écrire un e-mail » passe par le contrôle parental, puis le coin revient', async () => {
    Object.assign(P.APP, { native: true, platform: 'ios' });
    const calls = [];
    const outside = async (u, url) => { calls.push(url); return true; };
    const ui = fakeUi();
    C.openParentsCorner(ui, { email: 'contact@exemple.ch', outside });
    expect(ui.box.textContent).toContain('Une question ? Écrivez-nous : contact@exemple.ch');
    click(cls(ui.box, 'par-mail')[0]);
    expect(ui.closed).toBe(1); // (fermé pour laisser la place à la question)
    expect(calls).toEqual(['mailto:contact@exemple.ch?subject=La%20ferme%20%C3%A0%20Madichelle']);
    await new Promise((r) => setTimeout(r, 0));
    expect(ui.shown.length).toBe(2); // (le coin des parents revient)
    expect(cls(ui.box, 'par-mail').length).toBe(1);
  });

  it('dans la page de la politique : l\'autre langue reste dans le cadre ; tout autre lien passe par la question', () => {
    const base = 'capacitor://localhost/confidentialite.html';
    expect(C.isPolicyPage('./privacy.html', base)).toBe(true);
    expect(C.isPolicyPage('confidentialite.html#droits', base)).toBe(true);
    expect(C.isPolicyPage('https://example.com/privacy.html', base)).toBe(false);
    expect(C.isPolicyPage('./', base)).toBe(false);
    expect(C.isPolicyPage('mailto:a@b.ch', base)).toBe(false);
    let onClick = null;
    const doc = { addEventListener: (type, fn) => { if (type === 'click') onClick = fn; } };
    const left = [];
    expect(C.guardPolicyLinks(doc, (u) => left.push(u), base)).toBe(true);
    const tap = (href) => {
      let prevented = false;
      const a = { getAttribute: () => href };
      onClick({ target: { closest: () => a }, preventDefault: () => { prevented = true; } });
      return prevented;
    };
    expect(tap('./privacy.html')).toBe(false);
    expect(tap('#droits')).toBe(false);
    expect(tap('https://example.com/')).toBe(true);
    expect(tap('mailto:a@b.ch')).toBe(true);
    expect(tap('./')).toBe(true); // (le jeu dans le cadre : jamais)
    expect(left).toEqual(['https://example.com/', 'mailto:a@b.ch', 'capacitor://localhost/']);
    onClick({ target: { closest: () => null }, preventDefault: () => { throw new Error('pas un lien'); } });
    expect(C.guardPolicyLinks(null, () => {})).toBe(false);
  });
});

// ---------------------------------------------------------------- les pages de la politique

describe('📄 public/confidentialite.html et public/privacy.html', () => {
  const fr = readFileSync(new URL('../public/confidentialite.html', import.meta.url), 'utf8');
  const en = readFileSync(new URL('../public/privacy.html', import.meta.url), 'utf8');
  const visible = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const count = (s, x) => s.split(x).length - 1;

  it('pages autonomes : sans script, sans lien vers un autre site ni e-mail ; elles se lient l\'une à l\'autre', () => {
    for (const html of [fr, en]) {
      expect(html).toMatch(/^<!doctype html>/i);
      expect(html).toContain('<meta name="viewport"');
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/<(iframe|form|img)\b/i);
      const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
      expect(hrefs.every((h) => /^\.\/(confidentialite|privacy)\.html$|^\.\/icon\.svg$/.test(h)), hrefs.join(' ')).toBe(true);
    }
    expect(fr).toContain('<html lang="fr">');
    expect(en).toContain('<html lang="en">');
    expect(fr).toContain('href="./privacy.html"');
    expect(en).toContain('href="./confidentialite.html"');
  });

  it('une seule place pour l\'adresse de contact, bien marquée, dans chaque page', () => {
    expect(count(fr, '[adresse de contact]')).toBe(1);
    expect(count(en, '[contact address]')).toBe(1);
    expect(count(fr, 'ADRESSE DE CONTACT')).toBe(1);
    expect(count(en, 'ADRESSE DE CONTACT')).toBe(1);
  });

  it('le contenu : en vigueur le 1er décembre 2026, l\'appli ne collecte rien, le site, les avis effacés après 12 mois', () => {
    const f = visible(fr);
    const e = visible(en);
    expect(f).toContain('en vigueur depuis le 1 er décembre 2026');
    expect(e).toContain('effective December 1, 2026');
    for (const s of ['ne collecte aucune donnée', 'particulier', 'Ce n\'est pas une entreprise', 'Zurich', 'Firebase Authentication',
      'au plus tard 12 mois après leur arrivée', 'Supprimer mon compte', 'iCloud', 'RGPD', 'nLPD', 'PFPDT', 'Family Link', 'pas de publicité']) {
      expect(f, s).toContain(s);
    }
    for (const s of ['collects no data', 'private individual', 'It is not a company', 'Zurich', 'Firebase Authentication',
      'at the latest 12 months after they arrive', 'Delete my account', 'iCloud', 'GDPR', 'nFADP', 'FDPIC', 'Family Link', 'no ads']) {
      expect(e, s).toContain(s);
    }
    // (les deux versions ont les mêmes parties)
    expect(count(fr, '<h2>')).toBe(count(en, '<h2>'));
    expect(count(fr, '<h3>')).toBe(count(en, '<h3>'));
    expect(count(fr, '<li>')).toBe(count(en, '<li>'));
  });

  it('le site les garde hors ligne (service worker) : le coin des parents les lit aussi sans réseau', async () => {
    const plugin = viteConfig({ mode: 'production', command: 'build' }).plugins.find((p) => p.name === 'animaleana-offline');
    let source = null;
    plugin.generateBundle.call({ emitFile: (f) => { source = f.source; } }, {}, { 'assets/index-abc.js': {} });
    expect(source).toContain('"./confidentialite.html"');
    expect(source).toContain('"./privacy.html"');
    // Rejoué hors ligne avec un faux cache : la page gardée, pas le jeu.
    const ORIGIN = 'https://lafermeamadichelle.web.app';
    const store = new Map([
      [`${ORIGIN}/index.html`, 'LE JEU'],
      [`${ORIGIN}/confidentialite.html`, 'LA POLITIQUE'],
    ]);
    const match = async (req) => {
      const u = new URL(typeof req === 'string' ? req : req.url, `${ORIGIN}/sw.js`);
      const hit = store.get(u.origin + u.pathname);
      return hit ? new Response(hit) : undefined;
    };
    const caches = { open: async () => ({ put: async () => {}, match }), keys: async () => [], match };
    const listeners = {};
    const self = { addEventListener: (t, fn) => { listeners[t] = fn; }, location: new URL(`${ORIGIN}/sw.js`) };
    const offline = async () => { throw new TypeError('Failed to fetch'); };
    // eslint-disable-next-line no-new-func
    new Function('self', 'caches', 'fetch', source)(self, caches, offline);
    const nav = async (path) => {
      let p = null;
      listeners.fetch({ request: { method: 'GET', mode: 'navigate', url: `${ORIGIN}${path}` }, respondWith: (x) => { p = x; } });
      return (await p).text();
    };
    expect(await nav('/confidentialite.html')).toBe('LA POLITIQUE');
    expect(await nav('/')).toBe('LE JEU');
    expect(await nav('/ferme-madichelle.html')).toBe('LE JEU'); // (comme avant : pas gardée, le jeu)
  });
});
