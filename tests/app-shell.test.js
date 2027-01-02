// 📱 L'appli autour du jeu (src/native/shell.js, UI.back, audio.setAway) avec de faux plugins Capacitor (FAKE_PLUGINS) :
// le bouton retour d'Android fait comme Échap (fenêtre → panneau → menu ⋯ ; l'écran des profils : l'appli se range),
// l'arrière-plan sauvegarde la partie et coupe le son, le retour relance le son au premier toucher, l'écran de lancement
// s'efface toujours (même si quelque chose rate), le site ne change pas. Et la configuration des projets natifs
// (capacitor.config.json, AndroidManifest, Info.plist, PrivacyInfo, projet Xcode) comparée aux sources de Capacitor.
// Les plugins de startShell sont de vrais plugins Capacitor (registerPlugin de @capacitor/core, tel que sur Android),
// branchés sur les faux : un Proxy qui répond même à « then » (plugin() ne doit jamais rester bloqué dessus).
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ---------------------------------------------------------------- un petit DOM avec de vrais événements

const winLs = []; // écouteurs de window : { type, fn, capture }
const captureOf = (o) => o === true || !!o?.capture;
const fakeWindow = {
  innerWidth: 390,
  innerHeight: 844,
  addEventListener(type, fn, o) { winLs.push({ type, fn, capture: captureOf(o) }); },
  removeEventListener(type, fn, o) {
    const i = winLs.findIndex((l) => l.type === type && l.fn === fn && l.capture === captureOf(o));
    if (i >= 0) winLs.splice(i, 1);
  },
};
const listening = (type) => winLs.filter((l) => l.type === type).length;

/** Comme le navigateur : window en capture, puis la cible, puis window en remontant (stopPropagation arrête). */
function dispatch(target, e) {
  e.target = target;
  for (const l of winLs.filter((x) => x.type === e.type && x.capture)) {
    l.fn(e);
    if (e.stopped) return !e.defaultPrevented;
  }
  for (const fn of [...(target.listeners?.[e.type] ?? [])]) {
    fn(e);
    if (e.stopped) return !e.defaultPrevented;
  }
  if (e.bubbles) for (const l of winLs.filter((x) => x.type === e.type && !x.capture)) {
    l.fn(e);
    if (e.stopped) break;
  }
  return !e.defaultPrevented;
}

class FakeKeyboardEvent {
  constructor(type, init = {}) {
    Object.assign(this, { type, key: init.key, code: init.code, bubbles: !!init.bubbles, cancelable: !!init.cancelable });
    Object.assign(this, { repeat: false, defaultPrevented: false, stopped: false, ctrlKey: false, metaKey: false, altKey: false, isComposing: false });
  }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
}

class FakeEl {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.listeners = {};
    this.attrs = {};
    this.children = [];
    this.isConnected = true;
    this.classList = { contains: () => false, add() {}, remove() {}, toggle() {} };
    this.style = { setProperty() {}, getPropertyValue: () => '' };
  }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  removeEventListener() {}
  dispatchEvent(e) { return dispatch(this, e); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  hasAttribute(k) { return k in this.attrs; }
  append(...xs) { this.children.push(...xs); }
  replaceChildren(...xs) { this.children = xs; }
  get firstChild() { return this.children[0] ?? null; }
  get textContent() { return ''; }
}

/** Un bouton : escape (data-escape), et ce que fait son clic. */
function button(name, { escape = false, onClick = () => {} } = {}) {
  const b = new FakeEl('button');
  b.name = name;
  b.clicks = 0;
  if (escape) b.setAttribute('data-escape', '');
  b.click = () => { b.clicks++; onClick(); };
  return b;
}

let UI;
let Audio;
let Input;
let MENU_CODES;
let runMenuKey;
let shellMod;
let platform;
let capacitor; // @capacitor/core (le vrai : registerPlugin, SystemBars)
let input; // le vrai Input du jeu (src/game/Input.js), branché sur window
const saved = {};
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

beforeAll(async () => {
  for (const k of ['document', 'window', 'Node', 'KeyboardEvent', 'requestAnimationFrame', 'Capacitor', 'androidBridge']) saved[k] = globalThis[k];
  globalThis.Node = FakeEl;
  globalThis.window = fakeWindow;
  globalThis.KeyboardEvent = FakeKeyboardEvent;
  globalThis.document = {
    body: new FakeEl('body'),
    documentElement: { lang: 'fr', style: { setProperty() {}, getPropertyValue: () => '' } },
    activeElement: null,
    hidden: false,
    createElement: (tag) => new FakeEl(tag),
    createTextNode: (s) => ({ textContent: s }),
    addEventListener() {},
    removeEventListener() {},
  };
  ({ UI } = await import('../src/ui/UI.js'));
  ({ Audio } = await import('../src/game/audio.js'));
  ({ Input, MENU_CODES } = await import('../src/game/Input.js'));
  ({ runMenuKey } = await import('../src/ui/controls.js'));
  platform = await import('../src/native/platform.js');
  shellMod = await import('../src/native/shell.js');
  capacitor = await import('@capacitor/core');
  wireBridge();
  input = wireGame();
}, 60000); // (UI.js tire beaucoup de modules)

afterAll(() => {
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});

// ---------------------------------------------------------------- le jeu, en petit

let current = null; // l'interface du test en cours (les écouteurs de window la lisent)

/**
 * Les écouteurs d'Échap du jeu, branchés une fois sur window comme dans le vrai jeu : celui de l'UI (src/ui/UI.js, la
 * même ligne que l'écouteur du clavier), puis le vrai Input (src/game/Input.js) qui passe la touche au jeu (Game.onKey :
 * menu ⋯, sortir du véhicule).
 */
function wireGame() {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.defaultPrevented) return current?.escape(e);
  });
  const input = new Input({ addEventListener() {} }, { addEventListener() {}, querySelector: () => ({ style: {} }) });
  const menuKeys = new Set(MENU_CODES);
  input.onKey = (code) => {
    const ui = current;
    const g = ui?.game;
    if (!g?.running || ui.isBlocking()) return; // (Game.onKey)
    if (menuKeys.has(code) && runMenuKey(ui, code)) return;
    if (code === 'Escape' && g.tripFlow.view && g.tripFlow.view !== 'ramp') g.tripFlow.setView(null);
  };
  return input;
}

/** Une interface (les vraies méthodes d'UI : back, escape, escapeModal, isBlocking…) sur de faux éléments. */
function makeUi({ running = true } = {}) {
  const ui = Object.create(UI.prototype);
  const screen = new FakeEl('div');
  screen.hidden = true;
  screen.querySelector = (sel) => {
    const top = screen.firstChild;
    if (sel === '.profiles') return top?.kind === 'profiles' ? top : null;
    if (sel === '[data-escape]') return top?.buttons?.find((b) => b.hasAttribute('data-escape')) ?? null;
    return null;
  };
  const game = {
    running,
    opening: null,
    paused: false,
    saves: 0,
    save() { this.saves++; return true; },
    mgmt: { active: false, leaving: false, build: { active: false }, construct: { sel: null, pending: null }, exit() { this.leaving = true; } },
    tripFlow: { view: null, journey: null, setView(v) { this.view = v; } },
    activities: { active: false },
  };
  Object.assign(ui, {
    game,
    log: [],
    modalOpen: false,
    modalQueue: [],
    modal: new FakeEl('div'),
    panel: null,
    minigameOpen: false,
    vxOpen: 0,
    tripBlocking: false,
    screen,
  });
  ui.modalFocusables = () => (ui.modalOpen ? ui.modal.firstChild?.buttons ?? [] : []);
  /** Une fenêtre (ses boutons). */
  ui.window = (name, buttons) => {
    ui.modalOpen = true;
    ui.modal.replaceChildren({ name, buttons });
  };
  ui.hideModal = () => { ui.modalOpen = false; };
  ui.openMore = () => {
    ui.log.push('menu');
    ui.window('menu', [button('Vue d\'ensemble'), button('Annuler', { escape: true, onClick: () => ui.hideModal() })]);
  };
  ui.closePanel = () => {
    ui.log.push(`ferme ${ui.panel.kind}`);
    ui.panel = null;
  };
  /** L'écran des profils (ou un autre écran plein écran : kind, ses boutons). */
  ui.showScreen = (kind = 'profiles', buttons = []) => {
    screen.hidden = false;
    screen.replaceChildren({ kind, buttons });
  };
  current = ui;
  return ui;
}

const fakeApp = () => {
  const app = {
    handlers: {},
    minimized: 0,
    removed: 0,
    async addListener(event, fn) {
      app.handlers[event] = fn;
      return { remove: async () => { app.removed++; delete app.handlers[event]; } };
    },
    async minimizeApp() { app.minimized++; },
  };
  return app;
};
const fakeHider = () => {
  const p = { hides: 0, fail: 0 };
  p.hide = async () => {
    p.hides++;
    if (p.fail > 0) {
      p.fail--;
      throw new Error('raté');
    }
  };
  return p;
};

function resetPlugins() {
  for (const k of Object.keys(platform.FAKE_PLUGINS)) delete platform.FAKE_PLUGINS[k];
}

// ---------------------------------------------------------------- de vrais plugins Capacitor, sur un faux pont Android
//
// Dans l'appli, un plugin (registerPlugin de @capacitor/core) est un Proxy : il répond à tous les noms, « then » compris,
// et ses méthodes passent par le pont natif (Capacitor.nativePromise, nativeCallback pour addListener). Ici, le vrai
// registerPlugin de Capacitor 8, avec Android simulé le temps de l'enregistrement (androidBridge, PluginHeaders), et un
// pont qui appelle les faux (fakeApp, fakeHider) : les tests voient ce que verrait le téléphone.

const bridge = {}; // nom du plugin enregistré → son faux
const bridgeListeners = {}; // identifiant d'écoute (nativeCallback) → la poignée du faux ({ remove })
let nativeNo = 0;

function wireBridge() {
  const cap = capacitor.Capacitor;
  cap.PluginHeaders = [];
  cap.nativeCallback = (name, method, options, callback) => {
    if (method !== 'addListener') throw new Error(`${name}.${method} : pas une écoute`);
    const id = `ecoute-${++nativeNo}`;
    bridgeListeners[id] = Promise.resolve(bridge[name].addListener(options.eventName, callback));
    return id;
  };
  cap.nativePromise = async (name, method, options) => {
    if (method === 'removeListener') return (await bridgeListeners[options.callbackId])?.remove?.();
    return bridge[name][method](options);
  };
}

/** Un vrai plugin Capacitor, tel que sur Android, dont les méthodes natives sont celles de fake. */
function nativePlugin(fake, label = 'Faux') {
  const name = `${label}${++nativeNo}`; // (Capacitor n'enregistre jamais deux fois le même nom)
  bridge[name] = fake;
  const methods = Object.keys(fake)
    .filter((k) => typeof fake[k] === 'function')
    .map((k) => ({ name: k, rtype: k === 'addListener' ? 'callback' : 'promise' }));
  if (fake.addListener) methods.push({ name: 'removeListener', rtype: 'promise' });
  capacitor.Capacitor.PluginHeaders.push({ name, methods });
  globalThis.androidBridge = {}; // (Capacitor lit la plateforme à l'enregistrement)
  try {
    return capacitor.registerPlugin(name);
  } finally {
    delete globalThis.androidBridge;
  }
}

/** La promesse, ou 'BLOQUÉ' si elle n'a toujours pas répondu au bout de ms (sans attendre le délai de Vitest). */
const within = (p, ms = 1000) => {
  let timer;
  const late = new Promise((r) => { timer = setTimeout(() => r('BLOQUÉ'), ms); });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
};

beforeEach(() => {
  globalThis.document.activeElement = null;
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
});

afterEach(async () => {
  await shellMod.stopShell();
  resetPlugins();
  platform.APP.native = false;
  platform.APP.platform = null;
  vi.useRealTimers();
});

// ---------------------------------------------------------------- le bouton retour, c'est Échap

describe('⬅️ le bouton retour d\'Android fait comme Échap (UI.back)', () => {
  it('fenêtre, puis panneau, puis le menu ⋯, puis le menu se referme ; sur l\'écran des profils : rien à fermer', () => {
    const ui = makeUi();
    const ok = button('OK', { escape: true, onClick: () => ui.hideModal() });
    ui.panel = { kind: 'animal' };
    ui.window('⭐ Niveau 2', [ok]);
    expect(ui.back()).toBe(true);
    expect(ok.clicks).toBe(1); // (la fenêtre d'abord)
    expect(ui.modalOpen).toBe(false);
    expect(ui.panel).not.toBe(null); // (le panneau dessous reste)
    expect(ui.back()).toBe(true);
    expect(ui.panel).toBe(null);
    expect(ui.log).toEqual(['ferme animal']); // (le menu ne s'ouvre pas en même temps)
    expect(ui.back()).toBe(true); // rien d'ouvert pendant la partie : le menu ⋯
    expect(ui.log).toEqual(['ferme animal', 'menu']);
    expect(ui.modalOpen).toBe(true);
    expect(ui.back()).toBe(true); // et il se referme (son « Annuler »)
    expect(ui.modalOpen).toBe(false);
    // Fin de la partie, l'écran des profils : rien à fermer, l'appli peut se ranger.
    ui.game.running = false;
    ui.showScreen('profiles');
    expect(ui.back()).toBe(false);
    expect(input.keys.has('Escape')).toBe(false); // (la touche est relâchée : le jeu ne la croit pas appuyée)
  });

  it('le retour du navigateur (canOpenMenu: false) ferme pareil, mais n\'ouvre pas le menu : false dès que rien n\'est ouvert', () => {
    const ui = makeUi();
    ui.panel = { kind: 'animal' };
    expect(ui.back({ canOpenMenu: false })).toBe(true);
    expect(ui.back({ canOpenMenu: false })).toBe(false);
    ui.game.photoMode = { active: true }; // (Échap y ferme un réglage, ou le mode photo)
    expect(ui.back({ canOpenMenu: false })).toBe(true);
    expect(ui.log).toEqual(['ferme animal']);
  });

  it('une fenêtre à plusieurs choix sans « Annuler » : rien n\'est choisi à la place de l\'enfant, et on reste', () => {
    const ui = makeUi();
    const yes = button('Accepter');
    const no = button('Refuser');
    ui.window('Un client', [yes, no]);
    expect(ui.back()).toBe(true);
    expect(yes.clicks + no.clicks).toBe(0);
    expect(ui.log).toEqual([]); // (pas de menu par-dessus)
    // ni ce qui est derrière elle : la vue d'ensemble, l'écran de l'avatar
    ui.game.mgmt.active = true;
    const done = button('✅', { escape: true });
    ui.showScreen('avatar', [done]);
    expect(ui.back()).toBe(true);
    expect(ui.game.mgmt.leaving).toBe(false);
    expect(done.clicks).toBe(0);
    ui.game.mgmt.active = false;
    // la même chose sur l'écran des profils : l'appli ne se range pas sous une fenêtre ouverte
    ui.game.running = false;
    ui.showScreen('profiles');
    expect(ui.back()).toBe(true);
  });

  it('un mini-jeu (il écoute Échap en capture) se ferme, sans ouvrir le menu derrière', () => {
    const ui = makeUi();
    ui.minigameOpen = true;
    const close = (e) => {
      if (e.code !== 'Escape') return;
      e.stopPropagation();
      ui.minigameOpen = false;
      window.removeEventListener('keydown', close, true);
    };
    window.addEventListener('keydown', close, true);
    expect(ui.back()).toBe(true);
    expect(ui.minigameOpen).toBe(false);
    expect(ui.log).toEqual([]);
  });

  it('dans le véhicule : on en sort (Game.onKey)', () => {
    const ui = makeUi();
    ui.game.tripFlow.view = 'cab';
    expect(ui.back()).toBe(true);
    expect(ui.game.tripFlow.view).toBe(null);
    expect(ui.log).toEqual([]);
  });

  it('la fiche d\'arrivée d\'un voyage (Échap n\'y fait rien) : elle se ferme, comme avec son « OK »', () => {
    for (const canOpenMenu of [true, false]) {
      const ui = makeUi();
      const flow = ui.game.tripFlow;
      flow.journey = { report: {} };
      flow.close = () => { flow.journey = null; };
      expect(ui.back({ canOpenMenu })).toBe(true);
      expect(flow.journey).toBe(null);
      expect(ui.log).toEqual([]);
    }
  });

  it('la vue d\'ensemble (Échap n\'y fait rien) : ⬅️ Retour, comme au doigt', () => {
    const ui = makeUi();
    ui.game.mgmt.active = true;
    expect(ui.back()).toBe(true);
    expect(ui.game.mgmt.leaving).toBe(true);
    expect(ui.log).toEqual([]);
  });

  it('un écran plein écran (nouveau profil, avatar…) : son bouton data-escape', () => {
    const ui = makeUi({ running: false });
    const cancel = button('Annuler', { escape: true, onClick: () => ui.showScreen('profiles') });
    ui.showScreen('newProfile', [button('Créer'), cancel]);
    expect(ui.back()).toBe(true);
    expect(cancel.clicks).toBe(1);
    expect(ui.back()).toBe(false); // (et ensuite, l'écran des profils)
    // l'avatar pendant la partie : « ✅ » (les choix sont gardés)
    const ui2 = makeUi();
    const done = button('✅', { escape: true, onClick: () => { ui2.screen.hidden = true; } });
    ui2.showScreen('avatar', [done]);
    expect(ui2.back()).toBe(true);
    expect(done.clicks).toBe(1);
  });

  it('le focus dans un champ (le nom d\'un profil) : Échap lui arrive à lui', () => {
    const ui = makeUi({ running: false });
    const field = new FakeEl('input');
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        ui.showScreen('profiles');
      }
    });
    ui.showScreen('newProfile');
    globalThis.document.activeElement = field;
    expect(ui.back()).toBe(true);
    expect(ui.screen.firstChild.kind).toBe('profiles');
  });

  it('pendant une partie, jamais « rien à fermer » (le tutoriel guidé, une activité : on reste)', () => {
    const ui = makeUi();
    ui.tutorial = { active: true };
    expect(ui.back()).toBe(true);
    expect(ui.log).toEqual([]);
    ui.tutorial = null;
    ui.game.running = false;
    ui.game.opening = { id: 'p1' }; // (une partie qui s'ouvre)
    ui.showScreen('profiles');
    expect(ui.back()).toBe(true);
  });

  it('l\'écouteur du clavier de l\'UI passe par escape (le même chemin que le bouton retour)', () => {
    const src = read('src/ui/UI.js');
    expect(src).toMatch(/if \(e\.code === 'Escape' && !e\.defaultPrevented\) return this\.escape\(e\);/);
    expect(read('src/ui/screens.js').match(/'data-escape': true/g)?.length).toBe(2); // Annuler ×2
    expect(read('src/ui/avatarEditor.js').match(/'data-escape': true/g)?.length).toBe(1); // « Terminé » de l'avatar
  });
});

// ---------------------------------------------------------------- l'enveloppe native

describe('📱 startShell : bouton retour, arrière-plan, écran de lancement', () => {
  const setup = ({ running = true } = {}) => {
    platform.APP.native = true;
    platform.APP.platform = 'android';
    const app = fakeApp();
    const splash = fakeHider();
    const bars = fakeHider();
    Object.assign(platform.FAKE_PLUGINS, {
      App: nativePlugin(app, 'App'),
      SplashScreen: nativePlugin(splash, 'SplashScreen'),
      SystemBars: nativePlugin(bars, 'SystemBars'),
    });
    const ui = makeUi({ running });
    const snd = new Audio({ autoUnlock: false });
    ui.game.audio = snd;
    return { app, splash, bars, ui, game: ui.game, snd };
  };

  it('le site : rien du tout (ni plugin, ni écouteur, ni filet de l\'écran de lancement)', async () => {
    const app = fakeApp();
    const splash = fakeHider();
    Object.assign(platform.FAKE_PLUGINS, { App: app, SplashScreen: splash, SystemBars: fakeHider() });
    expect(shellMod.startShell({ ui: makeUi(), game: {} })).toBe(null);
    expect(shellMod.guardSplash(10)).toBe(false);
    await new Promise((r) => setTimeout(r, 30));
    expect(Object.keys(app.handlers)).toEqual([]);
    expect(splash.hides).toBe(0);
  });

  it('les écouteurs, l\'écran de lancement effacé une fois l\'écran des profils dessiné, les barres cachées', async () => {
    const { app, splash, bars, ui, game } = setup({ running: false });
    ui.showScreen('profiles');
    const p = shellMod.startShell({ ui, game });
    expect(shellMod.startShell({ ui, game })).toBe(null); // (une seule fois)
    expect(await within(p)).toBe(true); // (de vrais plugins Capacitor : rien ne reste bloqué)
    expect(Object.keys(app.handlers).sort()).toEqual(['backButton', 'pause', 'resume']);
    expect(splash.hides).toBe(1);
    expect(bars.hides).toBe(1);
    await shellMod.stopShell();
    expect(app.removed).toBe(3);
  });

  it('bouton retour : fenêtre → panneau → menu ⋯ → (profils) l\'appli se range, sauvegardée, jamais fermée', async () => {
    const { app, ui, game } = setup();
    expect(await within(shellMod.startShell({ ui, game }))).toBe(true);
    const back = () => app.handlers.backButton({ canGoBack: false });
    ui.panel = { kind: 'journal' };
    ui.window('Alerte', [button('OK', { escape: true, onClick: () => ui.hideModal() })]);
    expect(back()).toBe('back');
    expect(ui.modalOpen).toBe(false);
    expect(back()).toBe('back');
    expect(ui.panel).toBe(null);
    expect(back()).toBe('back');
    expect(ui.log.at(-1)).toBe('menu');
    expect(back()).toBe('back'); // (le menu se referme)
    expect(app.minimized).toBe(0);
    game.running = false;
    ui.showScreen('profiles');
    expect(back()).toBe('minimize');
    await flush(); // (le pont natif répond plus tard, comme sur le téléphone)
    expect(app.minimized).toBe(1);
    expect(app.exited).toBeUndefined(); // (exitApp n'est jamais appelé)
  });

  it('rien à fermer pendant une partie (cas impossible) : sauvegardée avant de se ranger ; une erreur : on reste', () => {
    const app = fakeApp();
    const game = { running: true, saves: 0, save() { this.saves++; } };
    expect(shellMod.onBackButton(app, { back: () => false }, game)).toBe('minimize');
    expect(game.saves).toBe(1);
    expect(shellMod.onBackButton(app, { back: () => { throw new Error('oups'); } }, game)).toBe('back');
    expect(app.minimized).toBe(1);
    // une sauvegarde qui rate n'empêche pas de se ranger
    expect(shellMod.onBackButton(app, { back: () => false }, { running: true, save() { throw new Error('plein'); } })).toBe('minimize');
  });

  it('en arrière-plan : la partie est sauvegardée et le son se tait ; au retour, il reprend', async () => {
    const { app, bars, ui, game, snd } = setup();
    expect(await within(shellMod.startShell({ ui, game }))).toBe(true);
    const ctx = fakeContext('running');
    snd.ctx = ctx;
    snd.active = true;
    app.handlers.pause();
    expect(game.saves).toBe(1);
    expect(snd.away).toBe(true);
    expect(ctx.state).toBe('suspended');
    game.running = false; // (sur l'écran des profils : rien à sauvegarder)
    app.handlers.pause();
    expect(game.saves).toBe(1);
    game.running = true;
    const before = bars.hides;
    await app.handlers.resume();
    expect(snd.away).toBe(false);
    expect(ctx.state).toBe('running');
    expect(bars.hides).toBe(before + 1); // (les barres recachées au retour)
    expect(snd.rearmed).toBe(null); // (le son est reparti tout seul : pas d'attente d'un toucher)
  });

  it('au retour, son coupé par le système (iPhone après un appel) : le premier toucher le relance', async () => {
    const { app, ui, game, snd } = setup();
    expect(await within(shellMod.startShell({ ui, game }))).toBe(true);
    const ctx = fakeContext('running');
    snd.ctx = ctx;
    snd.active = true;
    app.handlers.pause();
    ctx.state = 'interrupted';
    ctx.stuck = true; // (resume() hors d'un geste ne fait rien)
    expect(snd.rearmed).toBe(null);
    await app.handlers.resume();
    expect(ctx.state).toBe('interrupted');
    const wake = snd.rearmed; // (l'écoute du geste est réarmée : toucher, touche)
    expect(typeof wake).toBe('function');
    const mine = (type) => winLs.filter((l) => l.type === type && l.fn === wake && l.capture).length;
    expect([mine('pointerdown'), mine('touchstart'), mine('keydown')]).toEqual([1, 1, 1]);
    wake({ type: 'pointerdown' }); // (un toucher, mais le système refuse encore : on attend le suivant)
    expect(ctx.state).toBe('interrupted');
    expect(mine('pointerdown')).toBe(1);
    ctx.stuck = false;
    wake({ type: 'pointerdown' });
    expect(ctx.state).toBe('running');
    expect([mine('pointerdown'), mine('touchstart'), mine('keydown')]).toEqual([0, 0, 0]); // (et retirée)
    expect(snd.rearmed).toBe(null);
  });

  it('l\'écran de lancement s\'efface toujours : plugin en erreur, App absent, startShell jamais appelé', async () => {
    // hide() qui rate : pas d'erreur, et le filet le redemande
    vi.useFakeTimers();
    const { splash, ui, game } = setup();
    splash.fail = 1;
    platform.FAKE_PLUGINS.App = null; // (App absent : le reste marche)
    const p = shellMod.startShell({ ui, game });
    await vi.advanceTimersByTimeAsync(500);
    expect(await p).toBe(true);
    expect(splash.hides).toBe(1); // (raté)
    await vi.advanceTimersByTimeAsync(shellMod.SPLASH_MAX_MS);
    await flush();
    expect(splash.hides).toBe(2); // (le filet de sécurité)
    await shellMod.stopShell();

    // startShell jamais appelé (la 3D ne démarre pas, main.js s'arrête) : le filet posé au chargement suffit
    const splash2 = fakeHider();
    platform.FAKE_PLUGINS.SplashScreen = splash2;
    expect(shellMod.guardSplash()).toBe(true);
    expect(shellMod.guardSplash()).toBe(false); // (un seul)
    await vi.advanceTimersByTimeAsync(shellMod.SPLASH_MAX_MS - 1);
    await flush();
    expect(splash2.hides).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(splash2.hides).toBe(1);
    // sans plugin du tout : rien ne lève d'erreur
    platform.FAKE_PLUGINS.SplashScreen = null;
    expect(await shellMod.hideSplash()).toBe(false);
  });

  it('le filet est posé dès le chargement du code de l\'appli, et Capacitor efface tout seul si le code ne tourne pas', () => {
    const src = read('src/native/shell.js');
    expect(src).toMatch(/^guardSplash\(\);$/m); // (au chargement du module, pas dans startShell)
    const cfg = JSON.parse(read('capacitor.config.json')).plugins.SplashScreen;
    expect(cfg.launchAutoHide).toBe(true);
    expect(cfg.launchShowDuration).toBeGreaterThan(shellMod.SPLASH_MAX_MS);
    // (les noms d'options lus par le plugin)
    const java = read('node_modules/@capacitor/splash-screen/android/src/main/java/com/capacitorjs/plugins/splashscreen/SplashScreenPlugin.java');
    for (const k of Object.keys(cfg)) expect(java, k).toContain(`"${k}"`);
  });
});

// ---------------------------------------------------------------- plugin() et les vrais plugins Capacitor

describe('🔌 plugin() : un vrai plugin Capacitor ne bloque jamais (il répond même à « then »)', () => {
  beforeEach(() => {
    platform.APP.native = true;
    platform.APP.platform = 'android';
  });

  it('il arrive tout de suite, sans then, et ses méthodes passent toujours par le pont natif', async () => {
    const splash = fakeHider();
    const proxy = nativePlugin(splash, 'SplashScreen');
    expect(typeof proxy.then).toBe('function'); // (le piège : Capacitor répond à then comme à tout le reste)
    platform.FAKE_PLUGINS.SplashScreen = proxy;
    const got = await within(platform.plugin('SplashScreen'));
    expect(got).not.toBe('BLOQUÉ');
    expect(got.then).toBeUndefined();
    await got.hide();
    expect(splash.hides).toBe(1);
    // rendu à son tour par une autre fonction async (les parties, l'écran sans 3D…) : toujours pas bloqué
    const again = async () => {
      const s = await platform.plugin('SplashScreen');
      return s;
    };
    expect(await within(again())).not.toBe('BLOQUÉ');

    // les écoutes (addListener, et remove de la poignée)
    const app = fakeApp();
    platform.FAKE_PLUGINS.App = nativePlugin(app, 'App');
    const App = await within(platform.plugin('App'));
    const handle = await within(App.addListener('pause', () => 'pause'));
    expect(Object.keys(app.handlers)).toEqual(['pause']);
    await handle.remove();
    expect(app.removed).toBe(1);
  });

  it('un objet simple (Directory, Encoding, un faux plugin) reste tel quel ; un plugin absent : null', async () => {
    const Directory = { Data: 'DATA', Documents: 'DOCUMENTS' };
    platform.FAKE_PLUGINS.Directory = Directory;
    expect(await platform.plugin('Directory')).toBe(Directory);
    const fake = fakeApp();
    platform.FAKE_PLUGINS.App = fake;
    expect(await platform.plugin('App')).toBe(fake);
    platform.FAKE_PLUGINS.App = null;
    expect(await platform.plugin('App')).toBe(null);
  });

  it('le vrai SystemBars de @capacitor/core (ici sans téléphone : sa version web) : hideBars répond, sans erreur', async () => {
    platform.FAKE_PLUGINS.SystemBars = capacitor.SystemBars;
    expect(await within(shellMod.hideBars())).toBe(true); // (sa version web ne fait rien, mais répond)
  });

  it('dans le code de l\'appli, chaque plugin rendu passe par notThenable', () => {
    const src = read('src/native/platform.js');
    const cases = [...src.matchAll(/case '(\w+)':\s*return ([^;]+);/g)];
    expect(cases.map((m) => m[1])).toEqual(
      expect.arrayContaining(['App', 'Filesystem', 'Directory', 'Encoding', 'Share', 'SplashScreen', 'StatusBar', 'SystemBars']),
    );
    for (const [, name, ret] of cases) expect(ret, name).toMatch(/^notThenable\(/);
    expect(src).toContain('if (name in FAKE_PLUGINS) return notThenable(FAKE_PLUGINS[name]);');
  });
});

// ---------------------------------------------------------------- le son (src/game/audio.js)

function fakeContext(state = 'suspended') {
  const ctx = {
    state,
    stuck: false,
    currentTime: 0,
    resume() {
      if (!ctx.stuck) ctx.state = 'running';
      return Promise.resolve();
    },
    suspend() {
      ctx.state = 'suspended';
      return Promise.resolve();
    },
  };
  return ctx;
}

describe('🔈 audio.setAway et rearm', () => {
  it('le site : away reste faux, sync comme avant ; en arrière-plan, le son se tait même page « visible »', () => {
    const a = new Audio({ autoUnlock: false });
    expect(a.away).toBe(false);
    const ctx = fakeContext('suspended');
    a.ctx = ctx;
    a.active = true;
    a.sync();
    expect(ctx.state).toBe('running');
    a.setAway(true);
    expect(ctx.state).toBe('suspended');
    a.setAway(false);
    expect(ctx.state).toBe('running');
    a.dispose();
  });

  it('rearm : rien sans contexte, ni s\'il joue déjà ; une seule écoute à la fois ; dispose la retire', () => {
    const a = new Audio({ autoUnlock: false });
    expect(a.rearm()).toBe(false);
    a.ctx = fakeContext('running');
    expect(a.rearm()).toBe(false);
    a.ctx = fakeContext('interrupted');
    const before = listening('touchstart');
    expect(a.rearm()).toBe(true);
    expect(a.rearm()).toBe(true);
    expect(listening('touchstart')).toBe(before + 1);
    a.dispose();
    expect(listening('touchstart')).toBe(before);
  });

  it('sur l\'écran des profils (son pas voulu) : le toucher ne relance rien, l\'écoute attend la partie', () => {
    const a = new Audio({ autoUnlock: false });
    const ctx = fakeContext('suspended');
    a.ctx = ctx;
    a.active = false;
    a.rearm();
    const before = listening('keydown');
    winLs.filter((l) => l.type === 'keydown' && l.fn === a.rearmed).forEach((l) => l.fn({}));
    expect(ctx.state).toBe('suspended');
    expect(listening('keydown')).toBe(before);
    a.active = true;
    winLs.filter((l) => l.type === 'keydown' && l.fn === a.rearmed).forEach((l) => l.fn({}));
    expect(ctx.state).toBe('running');
    expect(a.rearmed).toBe(null);
    a.dispose();
  });
});

// ---------------------------------------------------------------- marges de l'écran

describe('📐 marges de sécurité : les variables de Capacitor d\'abord, env() sinon', () => {
  it('--safe-t/b/l/r lisent --safe-area-inset-* puis env(safe-area-inset-*)', () => {
    const css = read('src/style.css');
    for (const [k, side] of [['t', 'top'], ['b', 'bottom'], ['l', 'left'], ['r', 'right']]) {
      expect(css).toContain(`--safe-${k}: var(--safe-area-inset-${side}, env(safe-area-inset-${side}, 0px));`);
    }
  });

  it('ce sont bien les noms que pose Capacitor (SystemBars, insetsHandling « css »)', () => {
    const java = read('node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/plugin/SystemBars.java');
    for (const side of ['top', 'right', 'bottom', 'left']) expect(java).toContain(`"--safe-area-inset-${side}"`);
    expect(java).toContain('INSETS_HANDLING_CSS = "css"');
  });

  it('capacitor.config.json : SystemBars avec des options que Capacitor connaît (barres cachées, marges en CSS)', () => {
    const cfg = JSON.parse(read('capacitor.config.json')).plugins.SystemBars;
    expect(cfg).toEqual({ insetsHandling: 'css', initialViewportFitValueHint: 'cover', hidden: true });
    const java = read('node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/plugin/SystemBars.java');
    const swift = read('node_modules/@capacitor/ios/Capacitor/Capacitor/Plugins/SystemBars.swift');
    for (const k of ['insetsHandling', 'initialViewportFitValueHint', 'hidden']) expect(java, k).toContain(`"${k}"`);
    expect(swift).toContain('getBoolean("hidden"');
    expect(read('index.html')).toMatch(/viewport-fit=cover/); // (le « cover » annoncé)
  });

  it('WebView Android trop vieille (ou page qui ne charge pas) : une page qui explique quoi faire, pas un écran vide', () => {
    const cfg = JSON.parse(read('capacitor.config.json'));
    // 99 : canvas roundRect (src/game/AnimalEntity.js) n'existe qu'à partir de Chromium 99.
    expect(cfg.android.minWebViewVersion).toBe(99);
    expect(cfg.server.errorPath).toBe('webview.html');
    const java = read('node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/CapConfig.java');
    for (const k of ['"android.minWebViewVersion"', '"server.errorPath"']) expect(java, k).toContain(k);
    const page = read('public/webview.html');
    expect(page).not.toMatch(/<script/i); // (doit s'ouvrir sur une très vieille WebView)
    expect(page).not.toMatch(/https?:\/\//); // (aucun lien vers un autre site)
    expect(page).toContain('Android System WebView');
    expect(page).toContain('lang="fr"');
    expect(page).toContain('lang="en"');
  });
});

// ---------------------------------------------------------------- projets natifs

/** Un petit lecteur de plist XML (dict, array, string, integer, true, false). */
function parsePlist(xml) {
  const tokens = [...xml.matchAll(/<(\/?)(\w+)(\/?)>([^<]*)/g)].map(([, close, tag, self, text]) => ({ close: !!close, tag, self: !!self, text }));
  let i = 0;
  const value = () => {
    const tk = tokens[i++];
    if (tk.tag === 'true' || tk.tag === 'false') return tk.tag === 'true';
    if (tk.tag === 'string' || tk.tag === 'integer') {
      i++; // (</string>)
      return tk.tag === 'integer' ? Number(tk.text) : tk.text;
    }
    if (tk.tag === 'array') {
      const out = [];
      if (tk.self) return out;
      while (!(tokens[i].close && tokens[i].tag === 'array')) out.push(value());
      i++;
      return out;
    }
    if (tk.tag === 'dict') {
      const out = {};
      if (tk.self) return out;
      while (!(tokens[i].close && tokens[i].tag === 'dict')) {
        const key = tokens[i].text;
        i += 2; // (<key>, </key>)
        out[key] = value();
      }
      i++;
      return out;
    }
    throw new Error(`plist : <${tk.tag}> inattendu`);
  };
  return value(); // (<plist version="1.0"> a un attribut : il n'est pas lu comme une balise)
}

describe('🤖 projet Android', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const activity = manifest.match(/<activity[\s\S]*?>/)[0];

  it('OpenGL ES 3.0 obligatoire (WebGL 2 pour three.js)', () => {
    expect(manifest).toMatch(/<uses-feature\s+android:glEsVersion="0x00030000"\s+android:required="true"\s*\/>/);
  });

  it('l\'activité garde le jeu en vie quand on tourne l\'écran (et texte, langue, thème) ; toutes les orientations', () => {
    const changes = activity.match(/android:configChanges="([^"]+)"/)[1].split('|');
    for (const c of ['orientation', 'screenSize', 'smallestScreenSize', 'screenLayout', 'keyboardHidden', 'uiMode', 'density', 'fontScale', 'locale', 'layoutDirection']) {
      expect(changes, c).toContain(c);
    }
    expect(activity).toMatch(/android:screenOrientation="fullUser"/);
    expect(activity).toMatch(/android:label="@string\/title_activity_main"/);
    expect(manifest).toMatch(/android:label="@string\/app_name"/);
  });

  it('le nom « La ferme à Madichelle », la version 1.0.0 (6), targetSdk 36', () => {
    const strings = read('android/app/src/main/res/values/strings.xml');
    expect(strings).toMatch(/<string name="app_name">La ferme à Madichelle<\/string>/);
    expect(strings).toMatch(/<string name="title_activity_main">La ferme à Madichelle<\/string>/);
    const gradle = read('android/app/build.gradle');
    expect(gradle).toMatch(/versionCode 6\n/);
    expect(gradle).toMatch(/versionName "1\.0\.0"/);
    expect(read('android/variables.gradle')).toMatch(/targetSdkVersion = 36/);
  });

  it('un seul numéro de version : package.json = versionName (Android) = MARKETING_VERSION (iOS)', () => {
    const v = JSON.parse(read('package.json')).version;
    expect(read('android/app/build.gradle')).toContain(`versionName "${v}"`);
    expect(new Set(read('ios/App/App.xcodeproj/project.pbxproj').match(/MARKETING_VERSION = ([^;]+);/g))).toEqual(new Set([`MARKETING_VERSION = ${v};`]));
  });

  it('MainActivity : une seule relance par minute si le navigateur intégré s\'arrête ; pas de « Partager » ni « Rechercher » sur le texte', () => {
    const java = read('android/app/src/main/java/com/cocobomp/madichelle/MainActivity.java');
    expect(java).toMatch(/onRenderProcessGone[\s\S]*RENDER_RESTART_GAP_MS[\s\S]*finishAndRemoveTask\(\)[\s\S]*recreate\(\)/);
    expect(java).toMatch(/setDisabledActionModeMenuItems\([\s\S]*MENU_ITEM_SHARE[\s\S]*MENU_ITEM_WEB_SEARCH[\s\S]*MENU_ITEM_PROCESS_TEXT/);
    const swift = read('ios/App/App/AppDelegate.swift');
    expect(swift).toMatch(/^@main$/m);
    expect(swift).toMatch(/override func buildMenu\(with builder: UIMenuBuilder\)[\s\S]*remove\(menu: \.share\)[\s\S]*remove\(menu: \.lookup\)/);
  });

  it('MainActivity : barres du système cachées, montrées un moment par un glissement, recachées au retour', () => {
    const java = read('android/app/src/main/java/com/cocobomp/madichelle/MainActivity.java');
    expect(java).toMatch(/extends BridgeActivity/);
    expect(java).toMatch(/onWindowFocusChanged\(boolean hasFocus\)[\s\S]*if \(hasFocus\) hideSystemBars\(\);/);
    expect(java).toContain('BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE');
    expect(java).toContain('hide(WindowInsetsCompat.Type.systemBars())');
    expect(read('android/app/build.gradle')).toContain('implementation "androidx.core:core:$androidxCoreVersion"');
  });
});

describe('🍎 projet iOS', () => {
  const info = parsePlist(read('ios/App/App/Info.plist'));
  const ALL = ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'];

  it('Info.plist : nom, langues, chiffrement, barre d\'état cachée, toutes les orientations', () => {
    expect(info.CFBundleDisplayName).toBe('La ferme à Madichelle');
    expect(info.CFBundleDevelopmentRegion).toBe('fr');
    expect(info.CFBundleLocalizations).toEqual(['fr', 'en']);
    expect(info.ITSAppUsesNonExemptEncryption).toBe(false);
    expect(info.UIStatusBarHidden).toBe(true);
    expect(info.UIViewControllerBasedStatusBarAppearance).toBe(true); // (Capacitor : prefersStatusBarHidden)
    expect([...info.UISupportedInterfaceOrientations].sort()).toEqual([...ALL].sort());
    expect([...info['UISupportedInterfaceOrientations~ipad']].sort()).toEqual([...ALL].sort());
    expect(info.CFBundleShortVersionString).toBe('$(MARKETING_VERSION)');
    expect(info.CFBundleVersion).toBe('$(CURRENT_PROJECT_VERSION)');
  });

  it('PrivacyInfo : pas de pistage, aucune donnée collectée, la raison des dates de fichiers (Filesystem)', () => {
    const p = parsePlist(read('ios/App/App/PrivacyInfo.xcprivacy'));
    expect(p.NSPrivacyTracking).toBe(false);
    expect(p.NSPrivacyTrackingDomains).toEqual([]);
    expect(p.NSPrivacyCollectedDataTypes).toEqual([]);
    expect(p.NSPrivacyAccessedAPITypes).toEqual([
      { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
    ]);
    // (le plugin Filesystem renvoie les dates des fichiers : stat, readdir)
    expect(read('node_modules/@capacitor/filesystem/ios/Sources/FilesystemPlugin/IONFileStructures+Converters.swift')).toMatch(/modificationDateTimestamp/);
  });

  it('projet Xcode : PrivacyInfo dans les ressources de l\'appli, version 1.0.0 (6), iOS 16.4, identifiants uniques', () => {
    const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
    const ref = pbx.match(/\t\t([0-9A-F]{24}) \/\* PrivacyInfo\.xcprivacy \*\/ = \{isa = PBXFileReference;[^\n]*path = PrivacyInfo\.xcprivacy;/)[1];
    const build = pbx.match(new RegExp(`\\t\\t([0-9A-F]{24}) /\\* PrivacyInfo\\.xcprivacy in Resources \\*/ = \\{isa = PBXBuildFile; fileRef = ${ref} `))[1];
    const resources = pbx.match(/\/\* Resources \*\/ = \{\s*isa = PBXResourcesBuildPhase;[\s\S]*?\);/)[0];
    expect(resources).toContain(`${build} /* PrivacyInfo.xcprivacy in Resources */`);
    const group = pbx.match(/\/\* App \*\/ = \{\s*isa = PBXGroup;[\s\S]*?\);/)[0];
    expect(group).toContain(`${ref} /* PrivacyInfo.xcprivacy */`);
    expect(pbx.match(/MARKETING_VERSION = ([^;]+);/g)).toEqual(['MARKETING_VERSION = 1.0.0;', 'MARKETING_VERSION = 1.0.0;']);
    expect(pbx.match(/CURRENT_PROJECT_VERSION = ([^;]+);/g)).toEqual(['CURRENT_PROJECT_VERSION = 6;', 'CURRENT_PROJECT_VERSION = 6;']);
    // iOS 16.4 au moins : le jeu s'en sert dès son chargement (recherches « lookbehind » (?<! ) des icônes et des noms de
    // croisements, roundRect des étiquettes des animaux). Plus bas, l'App Store l'installerait sur un appareil où il reste
    // bloqué sur l'écran de chargement. Capacitor, lui, demande 15.0 (une appli peut demander plus que ses modules).
    expect(new Set(pbx.match(/IPHONEOS_DEPLOYMENT_TARGET = [^;]+;/g))).toEqual(new Set(['IPHONEOS_DEPLOYMENT_TARGET = 16.4;']));
    expect(read('node_modules/@capacitor/ios/Capacitor.podspec')).toMatch(/deployment_target = '15\.0'/);
    const ids = [...pbx.matchAll(/^\t\t([0-9A-F]{24}) .*?= \{/gm)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of new Set(pbx.match(/\b[0-9A-F]{24}\b/g))) expect(ids, id).toContain(id);
  });
});
