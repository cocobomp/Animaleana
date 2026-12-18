// La 3D sur cet appareil (src/game/webgl.js, src/ui/noWebGL.js, src/game/pixelBudget.js) : jamais d'écran vide, et
// un jeu fluide sur les tablettes modestes. Sans WebGL 2 : une erreur avec son code et un écran clair (textes FR / EN,
// conseils selon le site, l'appli Android ou iOS, écran de lancement retiré) ; contexte perdu : partie sauvegardée,
// « Un instant… », rechargement une seule fois (sessionStorage), sinon un écran « Réessayer » ; et la ferme s'arrête
// pendant ce temps (pas d'animaux affamés derrière l'écran) ; qualité de départ (📱 appli Android : basse sauf
// appareil costaud ; le site et iOS ne changent pas ; le choix du joueur gagne) ; surveillance de la qualité haute
// dans l'appli (retenue après deux parties lentes de suite, effacée par ⚙️ Réglages) ; l'aperçu de l'avatar rend son
// contexte WebGL en quittant l'éditeur.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { installFakeDom } from './helpers/fakeDom.js';

// Un faux rendu WebGL (l'aperçu de l'avatar en crée un) : on regarde s'il est bien libéré.
const gl = vi.hoisted(() => ({ renderers: [] }));
vi.mock('three', async (importOriginal) => {
  const THREE = await importOriginal();
  class FakeRenderer {
    constructor(opts) {
      this.opts = opts;
      this.domElement = globalThis.document.createElement('canvas');
      this.disposed = 0;
      this.lostForced = 0;
      this.shadowMap = { enabled: false };
      gl.renderers.push(this);
    }
    setPixelRatio(r) { this.ratio = r; }
    getPixelRatio() { return this.ratio ?? 1; }
    setSize() {}
    render() {}
    dispose() { this.disposed++; }
    forceContextLoss() { this.lostForced++; }
  }
  return { ...THREE, WebGLRenderer: FakeRenderer };
});
// (le personnage de l'aperçu : un simple groupe, sans textures peintes sur un canevas)
vi.mock('../src/game/models/avatarModel.js', async () => {
  const THREE = await import('three');
  return {
    buildAvatar: () => ({ root: new THREE.Group() }),
    animateAvatarWalk: () => {},
    updateAvatarLife: () => {},
    addAvatarShadow: (a) => { a.shadow = true; },
    removeAvatarShadow: (a) => { a.shadow = null; },
  };
});

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

/** Tous les textes d'un élément du faux DOM (avec ses descendants). */
const text = (el) => el.textContent;
const byClass = (root, cls) => root.findAll(cls)[0];
const click = (el) => el.listeners.click.forEach((fn) => fn({ currentTarget: el }));

let W; // src/game/webgl.js
let N; // src/ui/noWebGL.js
let P; // src/native/platform.js
let B; // src/game/pixelBudget.js
let i18n;
let GL_FR;
let GL_EN;

beforeAll(async () => {
  installFakeDom();
  i18n = await import('../src/i18n.js');
  W = await import('../src/game/webgl.js');
  N = await import('../src/ui/noWebGL.js');
  P = await import('../src/native/platform.js');
  B = await import('../src/game/pixelBudget.js');
  ({ GL_FR, GL_EN } = await import('../src/ui/glTexts.js'));
}, 120000);

beforeEach(() => {
  installFakeDom();
  i18n.setLang('fr');
  P.APP.native = false;
  P.APP.platform = null;
  for (const k of Object.keys(P.FAKE_PLUGINS)) delete P.FAKE_PLUGINS[k];
});
afterEach(() => {
  vi.unstubAllGlobals();
  P.APP.native = false;
  P.APP.platform = null;
  for (const k of Object.keys(P.FAKE_PLUGINS)) delete P.FAKE_PLUGINS[k];
});

describe('sans WebGL 2 : une erreur reconnaissable', () => {
  it('pas de WebGL2RenderingContext : NO_WEBGL2, et le rendu n\'est même pas essayé', () => {
    vi.stubGlobal('WebGL2RenderingContext', undefined);
    const R = vi.fn();
    let err;
    try {
      W.createRenderer(R, { antialias: true });
    } catch (e) {
      err = e;
    }
    expect(err?.code).toBe(W.NO_WEBGL2);
    expect(R).not.toHaveBeenCalled();
    expect(W.hasWebGL2()).toBe(false);
  });

  it('WebGL 2 présent : le rendu est créé avec les réglages demandés', () => {
    vi.stubGlobal('WebGL2RenderingContext', function WebGL2RenderingContext() {});
    class R { constructor(o) { this.o = o; } }
    const r = W.createRenderer(R, { antialias: true, powerPreference: W.POWER_PREFERENCE });
    expect(r.o).toEqual({ antialias: true, powerPreference: 'high-performance' });
  });

  it('anticrénelage refusé par le pilote : deuxième essai sans lui', () => {
    vi.stubGlobal('WebGL2RenderingContext', function WebGL2RenderingContext() {});
    const tries = [];
    class R {
      constructor(o) {
        tries.push(o.antialias);
        if (o.antialias) throw new Error('Error creating WebGL context with your selected attributes.');
        this.o = o;
      }
    }
    expect(W.createRenderer(R, { antialias: true }).o.antialias).toBe(false);
    expect(tries).toEqual([true, false]);
  });

  it('rendu impossible : WEBGL_FAILED si un contexte WebGL 2 simple marche (libéré tout de suite), sinon NO_WEBGL2', () => {
    vi.stubGlobal('WebGL2RenderingContext', function WebGL2RenderingContext() {});
    class R { constructor() { throw new Error('Error creating WebGL context.'); } }
    const lose = vi.fn();
    const doc = (ctx) => ({ createElement: () => ({ getContext: (name) => (name === 'webgl2' ? ctx : null) }) });
    let err;
    try {
      W.createRenderer(R, { antialias: true }, { doc: doc({ getExtension: () => ({ loseContext: lose }) }) });
    } catch (e) {
      err = e;
    }
    expect(err.code).toBe(W.WEBGL_FAILED);
    expect(err.cause?.message).toMatch(/WebGL context/);
    expect(lose).toHaveBeenCalledTimes(1);
    err = null;
    try {
      W.createRenderer(R, { antialias: false }, { doc: doc(null) });
    } catch (e) {
      err = e;
    }
    expect(err.code).toBe(W.NO_WEBGL2);
  });
});

describe('l\'écran « pas de 3D »', () => {
  const noGl = () => Object.assign(new Error('WebGL 2 indisponible'), { code: 'NO_WEBGL2' });

  it('les textes gl_* existent en français et en anglais (mêmes clés, traduits)', () => {
    expect(Object.keys(GL_FR).sort()).toEqual(Object.keys(GL_EN).sort());
    for (const k of Object.keys(GL_FR)) {
      expect(k.startsWith('gl_'), k).toBe(true);
      expect(GL_FR[k].trim(), k).not.toBe('');
      expect(GL_EN[k].trim(), k).not.toBe('');
    }
    for (const k of ['gl_title', 'gl_kid', 'gl_why', 'gl_wait', 'gl_lostTitle']) expect(GL_EN[k]).not.toBe(GL_FR[k]);
    expect(GL_FR.gl_why).toMatch(/Cet appareil ne peut pas afficher la 3D du jeu/);
    // (des phrases courtes pour l'enfant)
    for (const k of ['gl_title', 'gl_kid', 'gl_kidHelp', 'gl_wait', 'gl_waitSub', 'gl_lostTitle', 'gl_lostKid']) {
      expect(GL_FR[k].length, k).toBeLessThan(70);
    }
  });

  it('site : plein écran avec emoji, phrases pour l\'enfant, conseils aux parents (autre navigateur) et le code', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    const app = document.createElement('div');
    const el = N.showNoWebGL(app, noGl());
    expect(el.isConnected).toBe(true);
    expect(el.getAttribute('role')).toBe('alert');
    expect(el.style.position).toBe('fixed');
    const s = text(el);
    for (const k of ['gl_title', 'gl_kid', 'gl_kidHelp', 'gl_parents', 'gl_why', 'gl_tryRestart', 'gl_tryUpdate', 'gl_tryBrowser']) expect(s, k).toContain(i18n.t(k));
    expect(s).toContain('🐴');
    expect(s).toContain(i18n.t('gl_code', { code: 'NO_WEBGL2' }));
    expect(s).not.toContain(i18n.t('gl_tryUpdateAndroid'));
    click(byClass(el, 'gl-retry'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('en anglais aussi', () => {
    i18n.setLang('en');
    const s = text(N.showNoWebGL(null, noGl()));
    expect(s).toContain(GL_EN.gl_title);
    expect(s).toContain(GL_EN.gl_why);
    expect(s).toContain(GL_EN.gl_tryBrowser);
  });

  it('une autre panne au démarrage : « le jeu n\'a pas pu démarrer », avec l\'erreur en petit', () => {
    const s = text(N.showNoWebGL(null, new TypeError('x is undefined')));
    expect(s).toContain(i18n.t('gl_whyOther'));
    expect(s).not.toContain(i18n.t('gl_why'));
    expect(s).toContain('TypeError: x is undefined');
  });

  it('un seul écran à la fois', () => {
    const a = N.showNoWebGL(null, noGl());
    const b = N.showNoWebGL(null, noGl());
    expect(a.isConnected).toBe(false);
    expect(b.isConnected).toBe(true);
  });

  it('📱 appli Android : mettre à jour Android System WebView, pas d\'autre navigateur, et l\'écran de lancement est retiré', async () => {
    P.APP.native = true;
    P.APP.platform = 'android';
    const hide = vi.fn(async () => {});
    P.FAKE_PLUGINS.SplashScreen = { hide };
    const s = text(N.showNoWebGL(null, noGl()));
    expect(s).toContain(i18n.t('gl_tryUpdateAndroid'));
    expect(s).not.toContain(i18n.t('gl_tryBrowser'));
    await new Promise((r) => setTimeout(r, 0));
    expect(hide).toHaveBeenCalled();
  });

  it('📱 appli iOS : mettre à jour iOS', () => {
    P.APP.native = true;
    P.APP.platform = 'ios';
    P.FAKE_PLUGINS.SplashScreen = { hide: async () => {} };
    const s = text(N.showNoWebGL(null, noGl()));
    expect(s).toContain(i18n.t('gl_tryUpdateIos'));
    expect(s).not.toContain(i18n.t('gl_tryBrowser'));
  });

  it('le site ne cherche pas d\'écran de lancement', async () => {
    const hide = vi.fn();
    // (même avec un faux plugin : hors de l'appli, on ne l'appelle pas)
    P.FAKE_PLUGINS.SplashScreen = { hide };
    N.showNoWebGL(null, noGl());
    await new Promise((r) => setTimeout(r, 0));
    expect(hide).not.toHaveBeenCalled();
  });
});

describe('contexte WebGL perdu : sauvegarde, « Un instant… », rechargement une seule fois', () => {
  const NOW = 1_800_000_000_000;

  function fakeCanvas() {
    const on = {};
    return {
      on,
      addEventListener: (type, fn) => { on[type] = fn; },
      removeEventListener: (type, fn) => { if (on[type] === fn) delete on[type]; },
      lose() {
        const e = { preventDefault: vi.fn() };
        on.webglcontextlost?.(e);
        return e;
      },
      restore() { on.webglcontextrestored?.({}); },
    };
  }
  function fakeTimers() {
    const list = [];
    return {
      list,
      setTimeout: (fn, ms) => { list.push({ fn, ms, on: true }); return list.length; },
      clearTimeout: (id) => { if (list[id - 1]) list[id - 1].on = false; },
      run() { for (const x of list.filter((y) => y.on)) { x.on = false; x.fn(); } },
    };
  }
  function setup(opts = {}) {
    const canvas = fakeCanvas();
    const timers = fakeTimers();
    const overlay = { remove: vi.fn() };
    const calls = { save: vi.fn(), reload: vi.fn(), wait: vi.fn(() => overlay), stuck: vi.fn() };
    const storage = opts.storage ?? fakeStorage(opts.init);
    const doc = { hidden: !!opts.hidden, on: {}, addEventListener(type, fn) { this.on[type] = fn; }, removeEventListener(type) { delete this.on[type]; } };
    const watch = W.watchContext(canvas, { ...calls, storage, now: () => NOW, timers, doc, ...opts.extra });
    return { canvas, timers, overlay, storage, doc, watch, ...calls };
  }

  it('perdu : preventDefault, la partie sauvegardée, « Un instant… » ; revenu : sauvegarde et rechargement', () => {
    const s = setup();
    const e = s.canvas.lose();
    expect(e.preventDefault).toHaveBeenCalled();
    expect(s.save).toHaveBeenCalledTimes(1);
    expect(s.wait).toHaveBeenCalledTimes(1);
    expect(s.reload).not.toHaveBeenCalled();
    s.canvas.restore();
    expect(s.save).toHaveBeenCalledTimes(2);
    expect(s.reload).toHaveBeenCalledTimes(1);
    expect(s.storage.getItem(W.RELOAD_KEY)).toBe(String(NOW));
    // (le délai d'attente ne relance rien ensuite)
    s.timers.run();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('pas revenu après quelques secondes : rechargement quand même', () => {
    const s = setup();
    s.canvas.lose();
    expect(s.timers.list[0].ms).toBe(W.RESTORE_WAIT_MS);
    expect(W.RESTORE_WAIT_MS).toBeLessThanOrEqual(6000);
    s.timers.run();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('perdu en arrière-plan : on attend que la page soit visible pour compter', () => {
    const s = setup({ hidden: true });
    s.canvas.lose();
    expect(s.timers.list).toHaveLength(0);
    s.doc.hidden = false;
    s.doc.on.visibilitychange();
    s.timers.run();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('jamais en boucle : déjà rechargé il y a moins d\'une minute → pas de rechargement, l\'écran « Réessayer »', () => {
    const s = setup({ init: { [W.RELOAD_KEY]: String(NOW - 10_000) } });
    s.canvas.lose();
    s.canvas.restore();
    expect(s.reload).not.toHaveBeenCalled();
    expect(s.overlay.remove).toHaveBeenCalled();
    expect(s.stuck).toHaveBeenCalledTimes(1);
    expect(s.save).toHaveBeenCalledTimes(2); // (la partie est quand même sauvegardée)
  });

  it('un rechargement plus ancien (plus d\'une minute) ne bloque pas', () => {
    const s = setup({ init: { [W.RELOAD_KEY]: String(NOW - W.RELOAD_GAP_MS - 1) } });
    s.canvas.lose();
    s.canvas.restore();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('sans sessionStorage (impossible de le noter) : pas de rechargement tout seul', () => {
    const broken = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); } };
    const s = setup({ storage: broken });
    s.canvas.lose();
    s.canvas.restore();
    expect(s.reload).not.toHaveBeenCalled();
    expect(s.stuck).toHaveBeenCalledTimes(1);
  });

  it('une sauvegarde qui échoue n\'empêche pas de recharger ; deux pertes de suite ne comptent qu\'une fois', () => {
    const s = setup({ extra: { save: () => { throw new Error('plein'); } } });
    s.canvas.lose();
    s.canvas.lose();
    expect(s.wait).toHaveBeenCalledTimes(1);
    s.canvas.restore();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('« revenu » sans avoir été perdu : rien ; stop() retire les écouteurs', () => {
    const s = setup();
    s.canvas.restore();
    expect(s.reload).not.toHaveBeenCalled();
    s.watch.stop();
    expect(s.canvas.on.webglcontextlost).toBeUndefined();
  });

  it('la partie n\'est sauvegardée que si elle tourne (comme dans Game)', () => {
    const game = { running: false, save: vi.fn() };
    const s = setup({ extra: { save: () => game.running && game.save() } });
    s.canvas.lose();
    expect(game.save).not.toHaveBeenCalled();
    game.running = true;
    s.canvas.restore();
    expect(game.save).toHaveBeenCalledTimes(1);
  });

  it('perdu : la ferme s\'arrête aussitôt, après la sauvegarde, une seule fois', () => {
    const order = [];
    const halt = vi.fn(() => order.push('halt'));
    const s = setup({ extra: { halt, save: () => order.push('save') } });
    s.canvas.restore(); // (« revenu » sans avoir été perdu : rien)
    expect(halt).not.toHaveBeenCalled();
    s.canvas.lose();
    expect(order).toEqual(['save', 'halt']);
    s.canvas.lose();
    s.canvas.restore();
    expect(halt).toHaveBeenCalledTimes(1);
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('bloqué sur « La 3D s\'est endormie » : la ferme reste arrêtée (rien ne la relance avant « Réessayer »)', () => {
    const halt = vi.fn();
    const s = setup({ init: { [W.RELOAD_KEY]: String(NOW - 10_000) }, extra: { halt } });
    s.canvas.lose();
    expect(halt).toHaveBeenCalledTimes(1);
    s.timers.run();
    expect(s.stuck).toHaveBeenCalledTimes(1);
    expect(s.reload).not.toHaveBeenCalled();
    expect(halt).toHaveBeenCalledTimes(1);
  });

  it('un arrêt qui échoue n\'empêche ni « Un instant… » ni le rechargement', () => {
    const s = setup({ extra: { halt: () => { throw new Error('déjà arrêté'); } } });
    s.canvas.lose();
    expect(s.wait).toHaveBeenCalledTimes(1);
    s.canvas.restore();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it('Game : contexte perdu → partie sauvegardée, boucle d\'images arrêtée (le temps du jeu ne passe plus), sons coupés', async () => {
    const { Game } = await import('../src/game/Game.js');
    const { audio } = await import('../src/game/audio.js');
    const quiet = vi.spyOn(audio, 'setActive');
    // (une fausse partie : sa boucle d'images fait avancer l'heure du jeu, comme Game.frame)
    const renderer = { loop: null, setAnimationLoop(fn) { this.loop = fn; } };
    const g = Object.assign(Object.create(Game.prototype), { running: true, renderer, profile: { clock: 0 }, save: vi.fn() });
    renderer.setAnimationLoop(() => { g.profile.clock += 1; });
    const canvas = fakeCanvas();
    const watch = g.watchGl(canvas);
    renderer.loop();
    expect(g.profile.clock).toBe(1);
    const e = canvas.lose();
    expect(e.preventDefault).toHaveBeenCalled();
    expect(g.save).toHaveBeenCalledTimes(1);
    expect(renderer.loop).toBeNull(); // (plus aucune image : l'heure du jeu reste où elle était)
    expect(g.profile.clock).toBe(1);
    expect(quiet).toHaveBeenCalledWith(false);
    watch.stop();
    quiet.mockRestore();
  }, 120000);

  it('les vrais écrans : « Un instant… » par-dessus le jeu, puis « La 3D s\'est endormie » avec « Réessayer »', () => {
    const canvas = fakeCanvas();
    const storage = fakeStorage({ [W.RELOAD_KEY]: String(NOW - 1000) });
    const timers = fakeTimers();
    W.watchContext(canvas, { storage, now: () => NOW, timers, doc: { hidden: false }, reload: vi.fn() });
    canvas.lose();
    const wait = byClass(document.body, 'gl-wait');
    expect(wait?.getAttribute('role')).toBe('status');
    expect(text(wait)).toContain(i18n.t('gl_wait'));
    canvas.restore();
    expect(wait.isConnected).toBe(false);
    const stuck = byClass(document.body, 'gl-lost');
    expect(text(stuck)).toContain(i18n.t('gl_lostTitle'));
    expect(text(stuck)).toContain(i18n.t('gl_lostWhy'));
    expect(text(stuck)).toContain(i18n.t('gl_tryClose'));
    expect(byClass(stuck, 'gl-retry')).toBeTruthy();
  });
});

describe('qualité de départ', () => {
  const phone = { coarse: true, minScreen: 390 };
  const tablet = { coarse: true, minScreen: 800 };
  const desk = { coarse: false, minScreen: 1080 };

  it('site : comme avant (téléphone → basse, tablette et ordinateur → haute), sans regarder la puissance', () => {
    expect(W.pickQuality({ ...phone })).toBe('low');
    expect(W.pickQuality({ ...tablet, cores: 4, memory: 2 })).toBe('high');
    expect(W.pickQuality({ ...desk })).toBe('high');
    expect(W.pickQuality({ ...tablet, platform: 'web', cores: 2 })).toBe('high');
  });

  it('📱 appli Android : basse sur un appareil modeste, même une tablette', () => {
    expect(W.pickQuality({ ...tablet, platform: 'android', cores: 8, memory: 4 })).toBe('low');
    expect(W.pickQuality({ ...tablet, platform: 'android', cores: 4, memory: 8 })).toBe('low');
    expect(W.pickQuality({ ...tablet, platform: 'android' })).toBe('low'); // (cœurs inconnus)
  });

  it('📱 appli Android, appareil costaud : la règle habituelle (tablette haute, téléphone basse)', () => {
    expect(W.pickQuality({ ...tablet, platform: 'android', cores: 8, memory: 8 })).toBe('high');
    expect(W.pickQuality({ ...tablet, platform: 'android', cores: 8 })).toBe('high'); // (mémoire inconnue)
    expect(W.pickQuality({ ...phone, platform: 'android', cores: 8, memory: 8 })).toBe('low');
  });

  it('📱 appli iOS : comme le site', () => {
    expect(W.pickQuality({ ...tablet, platform: 'ios', cores: 2, memory: 2 })).toBe('high');
    expect(W.pickQuality({ ...phone, platform: 'ios', cores: 6 })).toBe('low');
  });

  it('le choix du joueur (⚙️ Réglages) gagne toujours', () => {
    expect(W.pickQuality({ ...tablet, platform: 'android', cores: 2, memory: 1, stored: 'high' })).toBe('high');
    expect(W.pickQuality({ ...desk, stored: 'low' })).toBe('low');
  });

  function env({ stored = null, coarse, w, h, cores, memory }) {
    vi.stubGlobal('localStorage', fakeStorage(stored ? { [W.QUALITY_KEY]: stored } : {}));
    vi.stubGlobal('matchMedia', (q) => ({ matches: q === '(pointer: coarse)' && coarse }));
    vi.stubGlobal('screen', { width: w, height: h });
    vi.stubGlobal('navigator', { hardwareConcurrency: cores, deviceMemory: memory });
  }

  it('readQuality lit l\'appareil : le site ne change pas, l\'appli Android protège les tablettes modestes', () => {
    const cheapTablet = { coarse: true, w: 1280, h: 800, cores: 8, memory: 4 };
    env(cheapTablet);
    expect(W.readQuality()).toBe('high'); // site : comme avant
    P.APP.native = true;
    P.APP.platform = 'android';
    expect(W.readQuality()).toBe('low');
    env({ ...cheapTablet, memory: 8 });
    expect(W.readQuality()).toBe('high');
    env({ ...cheapTablet, stored: 'high' });
    expect(W.readQuality()).toBe('high');
    P.APP.platform = 'ios';
    env(cheapTablet);
    expect(W.readQuality()).toBe('high');
    env({ coarse: true, w: 390, h: 844, cores: 6, memory: 4 });
    expect(W.readQuality()).toBe('low');
  });
});

describe('📱 qualité haute surveillée dans l\'appli (le site ne change pas)', () => {
  it('site : les réglages de toujours', () => {
    expect(B.renderSetup('high', 3)).toEqual({ ratio: 2, msaa: true, budget: false });
    expect(B.renderSetup('high', 3, false, null)).toEqual({ ratio: 2, msaa: true, budget: false });
    expect(B.renderSetup('low', 3)).toEqual({ ratio: B.SHARP_RATIO, msaa: true, budget: true });
  });

  it('appli : la qualité haute est surveillée ; déjà trouvée trop lente, elle démarre allégée', () => {
    expect(B.renderSetup('high', 3, false, { highSlow: false })).toEqual({ ratio: 2, msaa: true, budget: true, high: true, fallback: B.HIGH_FALLBACK_RATIO, shadows: true });
    expect(B.renderSetup('high', 1, false, { highSlow: false }).ratio).toBe(1);
    expect(B.renderSetup('high', 2, false, { highSlow: true })).toEqual({ ratio: B.HIGH_FALLBACK_RATIO, msaa: true, budget: false, high: true, fallback: B.HIGH_FALLBACK_RATIO, shadows: false });
    // (la qualité basse : comme sur le site)
    expect(B.renderSetup('low', 3, false, { highSlow: true })).toEqual(B.renderSetup('low', 3));
    expect(B.renderSetup('low', 3, true, { highSlow: false })).toEqual(B.renderSetup('low', 3, true));
  });

  it('premières secondes trop lentes en qualité haute : repli de la définition, et « lent » même déjà au plus bas', () => {
    const b = new B.PixelBudget({ fallback: B.HIGH_FALLBACK_RATIO, high: true });
    const out = [];
    for (let i = 0; i < 400 && !b.done; i++) out.push(b.frame(0.04, 2));
    expect(out.filter((r) => r !== null)).toEqual([B.HIGH_FALLBACK_RATIO]);
    expect(b.slow).toBe(true);
    const flat = new B.PixelBudget({ fallback: B.HIGH_FALLBACK_RATIO, high: true });
    let r = null;
    for (let i = 0; i < 400 && !flat.done; i++) r = flat.frame(0.04, 1) ?? r;
    expect(r).toBeNull();
    expect(flat.slow).toBe(true);
    const fluid = new B.PixelBudget({ fallback: B.HIGH_FALLBACK_RATIO, high: true });
    for (let i = 0; i < 600 && !fluid.done; i++) fluid.frame(0.016, 2);
    expect(fluid.slow).toBe(false);
  });

  it('Game.lightenHigh : moins de pixels, plus d\'ombres du soleil (pour la partie en cours)', async () => {
    const { Game } = await import('../src/game/Game.js');
    const store = fakeStorage();
    vi.stubGlobal('localStorage', store);
    const g = { renderer: { setPixelRatio: vi.fn(), shadowMap: { enabled: true } }, world: { sun: { castShadow: true } } };
    Game.prototype.lightenHigh.call(g, B.HIGH_FALLBACK_RATIO);
    expect(g.renderer.setPixelRatio).toHaveBeenCalledWith(B.HIGH_FALLBACK_RATIO);
    expect(g.renderer.shadowMap.enabled).toBe(false);
    expect(g.world.sun.castShadow).toBe(false);
    expect(store.getItem(B.HIGH_SLOW_KEY)).toBeNull(); // (le compte des parties lentes : Game.measureHigh)
    // (définition déjà au plus bas : seulement les ombres)
    const g2 = { renderer: { setPixelRatio: vi.fn(), shadowMap: { enabled: true } }, world: { sun: { castShadow: true } } };
    Game.prototype.lightenHigh.call(g2, null);
    expect(g2.renderer.setPixelRatio).not.toHaveBeenCalled();
    expect(g2.renderer.shadowMap.enabled).toBe(false);
  }, 120000);

  it('le compte des parties lentes se lit sans risque', () => {
    expect(B.slowHighGames(null)).toBe(0);
    expect(B.slowHighGames('abc')).toBe(0);
    expect(B.slowHighGames('-3')).toBe(0);
    expect(B.slowHighGames('1')).toBe(1);
    expect(B.slowHighGames('2')).toBe(2);
    expect(B.HIGH_SLOW_GAMES).toBe(2);
  });

  describe('une partie lente ne marque plus l\'appareil pour toujours', () => {
    let Game;
    let store;
    beforeAll(async () => {
      ({ Game } = await import('../src/game/Game.js'));
    }, 120000);
    beforeEach(() => {
      store = fakeStorage();
      vi.stubGlobal('localStorage', store);
    });
    // Le réglage de la partie suivante, lu comme dans le constructeur de Game (📱 l'appli).
    const nextGame = () => B.renderSetup('high', 2, false, { highSlow: B.slowHighGames(store.getItem(B.HIGH_SLOW_KEY)) >= B.HIGH_SLOW_GAMES });
    // Une fausse partie en qualité haute, avec le réglage de nextGame().
    function fakeGame(setup = nextGame()) {
      const renderer = { ratio: setup.ratio, setPixelRatio(r) { this.ratio = r; }, getPixelRatio() { return this.ratio; }, shadowMap: { enabled: setup.shadows } };
      return Object.assign(Object.create(Game.prototype), {
        renderer,
        world: { sun: { castShadow: setup.shadows } },
        pixelBudget: setup.budget ? new B.PixelBudget({ fallback: setup.fallback, high: true }) : null,
      });
    }
    // Les premières secondes d'une partie, à frameMs par image (Game.measureHigh, comme Game.frame).
    function play(frameMs) {
      const setup = nextGame();
      const g = fakeGame(setup);
      for (let i = 0; i < 1000 && g.pixelBudget; i++) g.measureHigh(frameMs / 1000);
      return { setup, renderer: g.renderer, g };
    }

    it('lente une fois (par ex. iOS bridé à 30 images/s) : allégée pour cette partie seulement', () => {
      const first = play(33.4);
      expect(first.setup.shadows).toBe(true);
      expect(first.g.pixelBudget).toBeNull();
      expect(first.renderer.ratio).toBe(B.HIGH_FALLBACK_RATIO);
      expect(first.renderer.shadowMap.enabled).toBe(false);
      expect(first.g.world.sun.castShadow).toBe(false);
      expect(store.getItem(B.HIGH_SLOW_KEY)).toBe('1');
      // (la partie suivante démarre en qualité haute complète, et elle est mesurée à nouveau)
      expect(nextGame()).toMatchObject({ ratio: 2, budget: true, shadows: true });
    });

    it('lente deux parties de suite : les suivantes démarrent allégées (sans nouvelle mesure)', () => {
      play(40);
      play(40);
      expect(store.getItem(B.HIGH_SLOW_KEY)).toBe('2');
      const third = play(40);
      expect(third.setup).toMatchObject({ ratio: B.HIGH_FALLBACK_RATIO, budget: false, shadows: false });
      expect(store.getItem(B.HIGH_SLOW_KEY)).toBe('2');
    });

    it('une partie fluide entre deux lentes remet le compte à zéro', () => {
      play(40);
      const fluid = play(16);
      expect(fluid.renderer.ratio).toBe(2);
      expect(fluid.renderer.shadowMap.enabled).toBe(true);
      expect(store.getItem(B.HIGH_SLOW_KEY)).toBeNull();
      play(40);
      expect(nextGame()).toMatchObject({ ratio: 2, budget: true, shadows: true });
    });

    it('⚙️ Réglages : choisir une qualité efface la qualité haute allégée d\'office (le choix du joueur gagne)', () => {
      play(40);
      play(40);
      expect(nextGame().shadows).toBe(false);
      Game.prototype.setQuality.call({}, 'high');
      expect(store.getItem(W.QUALITY_KEY)).toBe('high');
      expect(store.getItem(B.HIGH_SLOW_KEY)).toBeNull();
      expect(nextGame()).toMatchObject({ ratio: 2, budget: true, shadows: true });
      store.setItem(B.HIGH_SLOW_KEY, '2');
      Game.prototype.setQuality.call({}, 'low');
      expect(store.getItem(W.QUALITY_KEY)).toBe('low');
      expect(store.getItem(B.HIGH_SLOW_KEY)).toBeNull();
    });

    it('stockage indisponible : la mesure ne casse rien', () => {
      const g = fakeGame();
      const boom = () => { throw new Error('SecurityError'); };
      vi.stubGlobal('localStorage', { getItem: boom, setItem: boom, removeItem: boom });
      for (let i = 0; i < 1000 && g.pixelBudget; i++) g.measureHigh(0.04);
      expect(g.pixelBudget).toBeNull();
      expect(g.renderer.shadowMap.enabled).toBe(false);
      expect(() => Game.prototype.setQuality.call({}, 'high')).not.toThrow();
    });
  });
});

describe('l\'aperçu de l\'avatar rend son contexte WebGL en quittant l\'éditeur', () => {
  let screens;
  let frames;
  beforeAll(async () => {
    screens = await import('../src/ui/screens.js');
  }, 120000);
  beforeEach(() => {
    gl.renderers.length = 0;
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (fn) => { frames.push(fn); return frames.length; });
    vi.stubGlobal('localStorage', fakeStorage());
  });
  const step = () => {
    const f = frames.splice(0);
    for (const fn of f) fn();
  };
  const editor = () => {
    const ui = { screen: document.createElement('div'), game: null };
    document.body.append(ui.screen);
    const done = vi.fn();
    const profile = { id: 'p1', name: 'Léa', mode: 'sandbox', animals: [], avatar: { skin: 0xf1c27d, hair: 0x3b2a1a, hairStyle: 'short', top: 0x3a7bd5, bottom: 0x333333, shoes: 0x222222, hat: false } };
    screens.showAvatarEditor(ui, profile, done);
    return { ui, done };
  };

  it('« Terminé » : le rendu de l\'aperçu est libéré (contexte rendu), un nouveau à la prochaine ouverture', () => {
    const { ui, done } = editor();
    expect(gl.renderers).toHaveLength(1);
    const r = gl.renderers[0];
    step(); // (une image de l'aperçu)
    const finish = ui.screen.findAll('big').find((b) => b.tagName === 'BUTTON');
    click(finish);
    expect(done).toHaveBeenCalledTimes(1);
    expect(r.disposed).toBe(1);
    expect(r.lostForced).toBe(1);
    expect(r.domElement.isConnected).toBe(false);
    step(); // (la boucle s'arrête sans rien rendre de plus)
    expect(frames).toHaveLength(0);
    const again = editor();
    expect(gl.renderers).toHaveLength(2);
    click(again.ui.screen.findAll('big').find((b) => b.tagName === 'BUTTON'));
    expect(gl.renderers[1].disposed).toBe(1);
  });

  it('éditeur quitté autrement (écran remplacé) : libéré à l\'image suivante', () => {
    const { ui } = editor();
    const r = gl.renderers[0];
    step();
    expect(r.disposed).toBe(0);
    ui.screen.replaceChildren();
    step();
    expect(r.disposed).toBe(1);
    expect(r.lostForced).toBe(1);
    expect(frames).toHaveLength(0);
  });
});
