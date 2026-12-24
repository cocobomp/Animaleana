// Les nouvelles versions s'ouvrent toutes seules (src/ui/updates.js) : sur l'accueil au repos, jamais pendant une partie, jamais
// deux fois de suite la même, et sans rien recharger quand la page est déjà la bonne.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SECOND = 1000;
let env = null;

function fakeStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

/** Un service worker d'une version : il répond à « version » et prend la main à « skip-waiting ». */
function fakeWorker(version, { onSkip = () => {}, state = 'installed', deafTimes = 0 } = {}) {
  const worker = Object.assign(new EventTarget(), { state, asked: [] });
  worker.postMessage = (message, ports = []) => {
    worker.asked.push(message);
    if (message === 'version' && version && worker.asked.length > deafTimes) ports[0].postMessage(`./assets/${version}`);
    if (message === 'skip-waiting') onSkip(worker);
  };
  return worker;
}

/** La page ouverte avec le script page ; controller et waiting : les service workers en place. */
async function openPage({ page = 'index-un.js', controller = fakeWorker('index-un.js'), storage = fakeStorage(), isHome = true } = {}) {
  vi.resetModules();
  const container = Object.assign(new EventTarget(), { controller });
  const registration = { waiting: null, installing: null, update: vi.fn(async () => {}) };
  Object.assign(container, { ready: Promise.resolve(registration), getRegistration: async () => registration });
  const start = { hidden: true, dataset: { done: '' }, classList: { add() {}, remove() {} } };
  const listeners = {};
  const state = { isHome, isSaved: 0 };
  vi.stubGlobal('navigator', { serviceWorker: container, language: 'fr-CH' });
  vi.stubGlobal('sessionStorage', storage);
  vi.stubGlobal('location', { reload: vi.fn() });
  vi.stubGlobal('window', { isSecureContext: true });
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 16));
  vi.stubGlobal('addEventListener', (type, fn) => { listeners[type] = (event = {}) => fn(event); });
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    hidden: false, getElementById: () => start, querySelector: () => ({ src: `https://jeu.test/assets/${page}` }),
  }));
  const updates = await import('../src/ui/updates.js');
  await updates.initUpdates({ isHome: () => state.isHome, onSave: () => { state.isSaved += 1; } });
  const takeOver = (worker) => {
    registration.waiting = null;
    container.controller = worker;
    container.dispatchEvent(new Event('controllerchange'));
  };
  const arrives = (version) => { registration.waiting = fakeWorker(version, { onSkip: takeOver }); return registration.waiting; };
  return { updates, container, registration, start, listeners, state, takeOver, arrives, reload: location.reload };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] }); });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  env = null;
});

/** Laisse passer du temps (les messages entre la page et le service worker, eux, sont de vrais messages). */
async function pass(ms) {
  for (let done = 0; done < ms; done += 250) {
    await vi.advanceTimersByTimeAsync(250);
    await new Promise((resolve) => { setImmediate(resolve); });
  }
}

describe('sur l\'accueil', () => {
  it('une nouvelle version s\'ouvre toute seule, derrière l\'écran de lancement', async () => {
    env = await openPage();
    await pass(3 * SECOND);
    expect(env.reload).not.toHaveBeenCalled();
    const waiting = env.arrives('index-deux.js');
    await pass(3 * SECOND);
    expect(waiting.asked).toEqual(['version', 'skip-waiting']);
    expect(env.start.hidden).toBe(false);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it('jamais sous un doigt : elle attend que plus personne ne touche l\'écran', async () => {
    env = await openPage();
    env.arrives('index-deux.js');
    for (let i = 0; i < 6; i += 1) {
      env.listeners.pointerdown();
      await pass(SECOND);
    }
    expect(env.reload).not.toHaveBeenCalled();
    await pass(4 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it('ni sous un doigt posé, ou qui fait défiler ; elle vient quand il est levé (ou si sa levée s\'est perdue)', async () => {
    env = await openPage();
    env.arrives('index-deux.js');
    env.listeners.touchstart({ touches: [{}] });
    env.listeners.pointercancel?.(); // (le défilement commence)
    await pass(20 * SECOND);
    expect(env.reload).not.toHaveBeenCalled();
    env.listeners.touchend({ touches: [] });
    await pass(4 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
    env = await openPage();
    env.arrives('index-deux.js');
    env.listeners.touchstart({ touches: [{}] });
    await pass(65 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it('la page est déjà la nouvelle (première ouverture après une mise en ligne) : le relais se fait sans rien recharger', async () => {
    env = await openPage({ page: 'index-deux.js', controller: fakeWorker(null) }); // (l'ancien service worker ne répond pas)
    const waiting = env.arrives('index-deux.js');
    await pass(5 * SECOND);
    expect(waiting.asked).toContain('skip-waiting');
    expect(env.container.controller).toBe(waiting);
    await pass(5 * SECOND);
    expect(env.reload).not.toHaveBeenCalled();
    expect(env.start.hidden).toBe(true);
  });

  it('jamais deux fois de suite la même version : pas de rechargement sans fin', async () => {
    const storage = fakeStorage();
    env = await openPage({ storage });
    env.arrives('index-deux.js');
    await pass(3 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
    env = await openPage({ storage }); // (la page est revenue avec l'ancien script)
    env.arrives('index-deux.js');
    await pass(10 * SECOND);
    expect(env.reload).not.toHaveBeenCalled();
    env.arrives('index-trois.js');
    await pass(3 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it('le serveur donne tantôt l\'une, tantôt l\'autre : on ne revient jamais à celle qu\'on a quittée', async () => {
    const storage = fakeStorage();
    env = await openPage({ storage });
    env.arrives('index-deux.js');
    await pass(3 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
    env = await openPage({ page: 'index-deux.js', controller: fakeWorker('index-deux.js'), storage });
    env.arrives('index-un.js');
    await pass(10 * SECOND);
    expect(env.reload).not.toHaveBeenCalled();
  });

  it('à l\'ouverture, elle demande le ménage des anciennes versions', async () => {
    env = await openPage();
    expect(env.container.controller.asked).toContain('sweep');
  });
});

describe('pendant une partie', () => {
  it('rien ne bouge ; de retour à l\'accueil, la nouvelle version s\'ouvre', async () => {
    env = await openPage({ isHome: false });
    const waiting = env.arrives('index-deux.js');
    await pass(60 * SECOND);
    expect(waiting.asked).toEqual([]);
    expect(env.reload).not.toHaveBeenCalled();
    env.state.isHome = true;
    await pass(3 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it('une autre fenêtre est passée à la nouvelle version : la partie continue, l\'accueil suivra, même si on tarde à répondre', async () => {
    env = await openPage({ isHome: false });
    env.takeOver(fakeWorker('index-deux.js', { deafTimes: 2 }));
    await pass(30 * SECOND);
    expect(env.reload).not.toHaveBeenCalled();
    env.state.isHome = true;
    await pass(12 * SECOND);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });
});

describe('la toute première installation', () => {
  it('le jeu vient de s\'installer : rien à recharger', async () => {
    env = await openPage({ controller: null });
    env.takeOver(fakeWorker('index-un.js'));
    await pass(5 * SECOND);
    expect(env.reload).not.toHaveBeenCalled();
  });
});

describe('demander au serveur', () => {
  it('à l\'ouverture, puis en revenant dans le jeu, pas plus d\'une fois toutes les dix minutes', async () => {
    env = await openPage();
    expect(env.registration.update).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(env.registration.update).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(11 * 60 * SECOND);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(env.registration.update).toHaveBeenCalledTimes(2);
  });

  it('« Rechercher une mise à jour » : rien de neuf, pas de réseau, encore en route, ou elle s\'ouvre tout de suite, partie gardée', async () => {
    env = await openPage({ isHome: false });
    const { updates, registration, state } = env;
    expect(await updates.checkForUpdate()).toBe('none');
    registration.update = async () => { throw new TypeError('Failed to fetch'); };
    expect(await updates.checkForUpdate()).toBe('offline');
    registration.update = async () => {};
    registration.installing = fakeWorker('index-deux.js', { state: 'installing' });
    const late = updates.checkForUpdate();
    await pass(21 * SECOND);
    expect(await late).toBe('coming');
    registration.installing = null;
    env.arrives('index-deux.js');
    expect(await updates.checkForUpdate({ isWanted: () => false })).toBe('coming'); // (réglages fermés entre-temps)
    await pass(SECOND);
    expect(env.reload).not.toHaveBeenCalled();
    expect(await updates.checkForUpdate()).toBe('ready');
    await pass(SECOND);
    expect(state.isSaved).toBe(1);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it('chaque réponse a son texte, en français et en anglais', async () => {
    env = await openPage();
    const { t, setLang } = await import('../src/i18n.js');
    vi.stubGlobal('localStorage', fakeStorage());
    document.documentElement = {};
    for (const key of Object.values(env.updates.UPDATE_TEXTS)) {
      setLang('fr');
      const french = t(key);
      setLang('en');
      expect(french, key).not.toBe(key);
      expect(t(key), key).not.toBe(french);
    }
    setLang('fr');
  });
});
