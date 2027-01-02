// L'écran de lancement (index.html) : il s'affiche sans rien attendre, parle la langue du jeu, relance le jeu si un fichier
// s'est perdu en route (pas sans fin), et finit toujours par proposer un bouton. (Avant : un écran bleu, pour toujours.)
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
const SECOND = 1000;

class FakeElement {}
class FakeImage extends FakeElement {}

function fakeStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

/** Ce que rend le réseau à la place de sw.js. */
const answer = (type = 'text/javascript; charset=utf-8') => async () => ({ ok: true, headers: { get: () => type } });
const offline = async () => { throw new TypeError('Failed to fetch'); };
const silent = () => new Promise(() => {});

/** Lance le script de la page. Renvoie ce qui se voit et les écouteurs posés. isKept : un service worker tient la page. */
function launch({ language = 'fr-CH', chosen = {}, tab = fakeStorage(), fetch = answer(), registration = null, isKept = false, app = false } = {}) {
  const start = { dataset: {} };
  const parts = { steps: { hidden: false }, slow: { hidden: true }, retry: { hidden: true } };
  const listeners = {};
  const root = { classList: new Set() };
  vi.stubGlobal('Element', FakeElement);
  vi.stubGlobal('HTMLImageElement', FakeImage);
  vi.stubGlobal('localStorage', fakeStorage(chosen));
  vi.stubGlobal('sessionStorage', tab);
  vi.stubGlobal('window', app ? { Capacitor: { isNativePlatform: () => true } } : {});
  vi.stubGlobal('navigator', { language, serviceWorker: { controller: isKept ? {} : null, getRegistration: async () => registration } });
  vi.stubGlobal('location', { reload: vi.fn(), protocol: 'https:' });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('addEventListener', (type, fn) => { listeners[type] = fn; });
  vi.stubGlobal('document', {
    documentElement: root, getElementById: () => start, querySelector: (selector) => parts[selector.split('start-').pop()],
    addEventListener: (type, fn) => { listeners[type] = fn; },
  });
  // eslint-disable-next-line no-new-func
  new Function(script)();
  const lose = (address, Kind = FakeElement) => listeners.error({ target: Object.assign(new Kind(), address.endsWith('.css') ? { href: address } : { src: address }) });
  const crash = (filename) => listeners.error({ target: {}, message: 'une erreur', filename });
  const arrive = (src) => listeners.load({ target: { src } });
  const press = () => listeners.click({ target: Object.assign(new FakeElement(), { closest: (s) => s === '.start-again' }) });
  return { start, parts, root, lose, crash, arrive, press, reload: location.reload };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("dans l'appli des stores", () => {
  it("« vérifie la connexion » seulement sur le site : dans l'appli, le jeu est déjà sur l'appareil", () => {
    expect(launch().root.classList.has('in-app')).toBe(false);
    expect(launch({ app: true }).root.classList.has('in-app')).toBe(true);
    const retry = html.slice(html.indexOf('class="start-retry"'), html.indexOf('class="start-again"'));
    for (const lang of ['fr', 'en']) {
      const text = retry.slice(retry.indexOf(`lang="${lang}"`));
      expect(text, lang).toMatch(/class="start-web"/);
      expect(text, lang).toMatch(/class="start-app"/);
    }
    expect(html).toContain(":root.in-app #start .start-web, :root:not(.in-app) #start .start-app { display: none; }");
  });
});

describe('dans la page', () => {
  it('tout est écrit dedans : ni style ni script à attendre, et la feuille de style du jeu passe après', () => {
    const at = (text) => html.indexOf(text);
    expect(at('#start {')).toBeGreaterThan(0);
    expect(at('id="start"')).toBeGreaterThan(at('</head>'));
    expect(at('<!-- styles du jeu -->')).toBeGreaterThan(at('id="start"'));
    expect(at('src="./src/main.js"')).toBeGreaterThan(at('<!-- styles du jeu -->'));
  });

  it('chaque texte est là en français et en anglais, et le mouvement s\'arrête si on n\'en veut pas', () => {
    const screen = html.slice(html.indexOf('<div id="start"'), html.indexOf('<!-- styles du jeu -->'));
    expect(screen.match(/lang="fr"/g).length).toBe(screen.match(/lang="en"/g).length);
    expect(html).toContain('prefers-reduced-motion: reduce');
  });
});

describe('dans Safari', () => {
  const LETTERS = 200; // en dessous, il garde l'écran vide jusqu'à ce que tout soit arrivé (mesuré : 3 s au lieu de 0,2)

  it('la page a assez de lettres pour s\'afficher tout de suite, dans les deux langues', () => {
    const about = html.match(/<p class="start-about"[^>]*>(.*?)<\/p>/s)[1];
    for (const lang of ['fr', 'en']) {
      const text = about.match(new RegExp(`<span lang="${lang}">(.*?)</span>`, 's'))[1];
      expect(text.replace(/\s/g, '').length, lang).toBeGreaterThan(LETTERS * 1.2);
    }
  });
});

describe('la langue', () => {
  it('celle qu\'on a choisie, sinon celle de l\'appareil, comme dans le jeu', () => {
    expect(launch({ language: 'en-GB' }).root.lang).toBe('en');
    expect(launch({ language: 'de-CH' }).root.lang).toBe('fr');
    expect(launch({ language: 'en-GB', chosen: { 'animaleana.lang': 'fr' } }).root.lang).toBe('fr');
    expect(launch({ language: 'fr-CH', chosen: { 'animaleana.lang': 'en' } }).root.lang).toBe('en');
  });
});

const SCRIPT = 'https://jeu.test/assets/index-un.js';
const STYLES = 'https://jeu.test/assets/index-un.css';
const pass = (seconds) => vi.advanceTimersByTimeAsync(seconds * SECOND);

describe('quand ça n\'avance pas', () => {
  it('au bout d\'un moment on le dit, puis vient le bouton : plus de réseau, ou un réseau qui se tait', async () => {
    for (const [fetch, seconds] of [[offline, 26], [silent, 36]]) {
      const { parts } = launch({ fetch });
      await pass(8);
      expect(parts.slow.hidden).toBe(true);
      await pass(2);
      expect(parts.slow.hidden).toBe(false);
      expect(parts.retry.hidden).toBe(true);
      await pass(seconds - 10);
      expect([parts.slow.hidden, parts.steps.hidden, parts.retry.hidden]).toEqual([true, true, false]);
    }
  });

  it('réseau lent mais bon : pas de bouton, réessayer recommencerait tout ; mais pas pour toujours', async () => {
    const { parts } = launch();
    await pass(100);
    expect([parts.slow.hidden, parts.retry.hidden]).toEqual([false, true]);
    await pass(30);
    expect(parts.retry.hidden).toBe(false);
  });

  it('le jeu est arrivé, mais pas l\'accueil : le bouton, même si le réseau répond', async () => {
    const { parts, arrive } = launch();
    arrive(SCRIPT);
    await pass(26);
    expect(parts.retry.hidden).toBe(false);
  });

  it('l\'accueil est là : plus rien ne s\'affiche ni ne se relance', async () => {
    const { start, parts, lose, crash, reload } = launch();
    start.dataset.done = ''; // (src/ui/startScreen.js)
    lose(SCRIPT);
    crash(SCRIPT);
    await pass(150);
    expect(reload).not.toHaveBeenCalled();
    expect(parts.retry.hidden).toBe(true);
  });

  it('un fichier du jeu s\'est perdu, script ou feuille de style : trois relances au plus, puis le bouton', async () => {
    for (const lost of [[SCRIPT], [STYLES], [SCRIPT, STYLES]]) {
      const tab = fakeStorage();
      for (let i = 0; i < 3; i += 1) {
        const { lose, reload } = launch({ tab });
        lost.forEach((address) => lose(address));
        await pass(7);
        expect(reload, `relance ${i + 1}`).toHaveBeenCalledTimes(1);
      }
      const { lose, parts, reload } = launch({ tab });
      lost.forEach((address) => lose(address));
      expect(parts.retry.hidden).toBe(false);
      await pass(60);
      expect(reload).not.toHaveBeenCalled();
    }
  });

  it('un fichier perdu dans un tunnel, à la première visite : la relance attend le réseau (sinon, page d\'erreur du navigateur)', async () => {
    let isOnline = false;
    const { lose, reload } = launch({ fetch: () => (isOnline ? answer()() : offline()) });
    lose(SCRIPT);
    await pass(20);
    expect(reload).not.toHaveBeenCalled();
    isOnline = true;
    await pass(4);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('une image perdue ne relance rien ; sans mémoire de l\'onglet, le bouton tout de suite', async () => {
    const { lose, reload, parts } = launch();
    lose('https://jeu.test/assets/accueil-tel.webp', FakeImage);
    await pass(8);
    expect(reload).not.toHaveBeenCalled();
    expect(parts.retry.hidden).toBe(true);
    const none = () => { throw new Error('SecurityError'); };
    const closed = launch({ tab: { getItem: none, setItem: none } });
    closed.lose(SCRIPT);
    expect(closed.parts.retry.hidden).toBe(false);
  });

  it('une erreur du jeu au démarrage : le bouton, si l\'accueil n\'arrive toujours pas ; celle d\'une extension : rien', async () => {
    for (const [filename, isHidden] of [[SCRIPT, false], ['', true], [undefined, true], ['safari-web-extension://a/b.js', true]]) {
      const { crash, parts } = launch();
      crash(filename);
      await pass(3);
      expect(parts.retry.hidden).toBe(true);
      await pass(2);
      expect(parts.retry.hidden, filename).toBe(isHidden);
    }
  });
});

describe('« Réessayer »', () => {
  const worker = () => ({ unregister: vi.fn(async () => true) });

  it('le réseau répond : tout en vient, sans passer par ce qui est gardé', async () => {
    const registration = worker();
    const { press, reload } = launch({ registration, isKept: true });
    press();
    await pass(0.1);
    expect(registration.unregister).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('pas de réseau, un réseau qui se tait, ou l\'ancien service worker qui rend la page : on garde ce qu\'on a, et on réessaie', async () => {
    for (const fetch of [offline, silent, answer('text/html; charset=utf-8')]) {
      const registration = worker();
      const { press, arrive, reload } = launch({ registration, fetch, isKept: true });
      arrive(SCRIPT);
      press();
      await pass(5);
      expect(registration.unregister).not.toHaveBeenCalled();
      expect(reload).toHaveBeenCalledTimes(1);
    }
  });

  it('pas de réseau et rien de gardé, ou réseau très lent et jeu encore en route : l\'écran reste, avec son bouton', async () => {
    for (const [options, hasArrived] of [[{ fetch: offline }, true], [{ fetch: silent, isKept: true }, false]]) {
      const { press, arrive, parts, reload } = launch(options);
      if (hasArrived) arrive(SCRIPT);
      press();
      await pass(5);
      expect(reload).not.toHaveBeenCalled();
      expect(parts.retry.hidden).toBe(false);
    }
  });

  it('l\'accueil arrive pendant qu\'on réessaie : on ne recharge plus rien', async () => {
    const { start, press, arrive, reload } = launch({ fetch: silent, isKept: true });
    arrive(SCRIPT);
    press();
    await pass(1);
    start.dataset.done = '';
    await pass(5);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('src/ui/startScreen.js', () => {
  /** L'écran de lancement de la page, sans navigateur. isPainting : la fenêtre se dessine (cachée, non). */
  async function screen({ isPainting = true, styles = null } = {}) {
    const parts = { '.start-steps': { hidden: true }, '.start-slow': { hidden: false }, '.start-retry': { hidden: false } };
    const classes = new Set();
    const start = {
      hidden: false, dataset: {}, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
      querySelector: (s) => parts[s], querySelectorAll: (s) => s.split(', ').map((one) => parts[one]),
    };
    const tab = fakeStorage({ 'animaleana.start': '2' });
    vi.stubGlobal('document', { getElementById: () => start, querySelector: () => styles });
    vi.stubGlobal('sessionStorage', tab);
    vi.stubGlobal('requestAnimationFrame', (fn) => { if (isPainting) setTimeout(fn, 16); });
    return { start, parts, classes, tab, ...await import('../src/ui/startScreen.js') };
  }

  it('l\'accueil est prêt : l\'écran s\'efface, oublie les relances, et revient tout propre pour une nouvelle version', async () => {
    const { start, parts, classes, tab, hideStartScreen, showStartScreen } = await screen();
    const hidden = hideStartScreen();
    await vi.advanceTimersByTimeAsync(0);
    expect('done' in start.dataset).toBe(true);
    await vi.advanceTimersByTimeAsync(SECOND);
    await hidden;
    expect(start.hidden).toBe(true);
    expect(tab.getItem('animaleana.start')).toBeNull();
    expect([parts['.start-steps'].hidden, parts['.start-slow'].hidden, parts['.start-retry'].hidden]).toEqual([false, true, true]);
    const shown = showStartScreen();
    await vi.advanceTimersByTimeAsync(SECOND);
    await shown;
    expect(start.hidden).toBe(false);
    expect(classes.has('out')).toBe(false);
  });

  it('la feuille de style du jeu manque (dans Chrome, elle est là mais vide) : l\'écran reste, et les relances restent comptées', async () => {
    for (const sheet of [null, { cssRules: [] }]) {
      const styles = Object.assign(new EventTarget(), { sheet });
      const { start, tab, hideStartScreen } = await screen({ styles });
      hideStartScreen();
      await vi.advanceTimersByTimeAsync(20 * SECOND);
      expect([start.hidden, 'done' in start.dataset, tab.getItem('animaleana.start')]).toEqual([false, false, '2']);
      styles.dispatchEvent(new Event('load')); // (elle était seulement en retard)
      await vi.advanceTimersByTimeAsync(SECOND);
      expect(start.hidden).toBe(true);
    }
  });

  it('src/main.js l\'enlève dans tous les cas : le site, l\'appli, et un appareil sans 3D', () => {
    const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    expect(main.match(/^\s+hideStartScreen\(\);/gm)).toHaveLength(3);
  });

  it('dans une fenêtre cachée, qui ne se dessine pas, il n\'attend pas pour toujours', async () => {
    const { start, hideStartScreen, showStartScreen } = await screen({ isPainting: false });
    hideStartScreen();
    await vi.advanceTimersByTimeAsync(SECOND);
    expect(start.hidden).toBe(true);
    let isShown = false;
    showStartScreen().then(() => { isShown = true; });
    await vi.advanceTimersByTimeAsync(SECOND);
    expect(isShown).toBe(true);
  });
});
