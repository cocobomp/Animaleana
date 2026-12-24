// Le service worker du site (tools/build/offline.mjs et sw.template.js), rejoué sans navigateur : faux caches, faux réseau,
// vraies empreintes.
import { workerSource } from '../../tools/build/offline.mjs';

export const ORIGIN = 'https://lafermeamadichelle.web.app';
const BASE = `${ORIGIN}/sw.js`;
const urlOf = (request) => new URL(typeof request === 'string' ? request : request.url, BASE);
const PAGE_HTML = (script) => `<!doctype html><script type="module" crossorigin src="./assets/${script}"></script><div id="app"></div>`;

/** Les fichiers d'une version du jeu : [[chemin, contenu]…]. */
export function siteFiles(script, others = {}) {
  return Object.entries({
    'index.html': PAGE_HTML(script), 'confidentialite.html': 'LA POLITIQUE', 'models/cow.glb': 'vache', 'sounds/moo.mp3': 'meuh',
    [`assets/${script}`]: `code de ${script}`, ...others,
  });
}

/** Le stockage des caches de l'appareil, commun à toutes les versions. */
export function fakeCaches() {
  const store = new Map();
  const open = (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const files = store.get(name);
    const match = async (request, { ignoreSearch = false } = {}) => {
      const wanted = urlOf(request);
      if (ignoreSearch) wanted.search = '';
      return files.get(wanted.href)?.clone();
    };
    return { match, put: async (request, response) => { files.set(urlOf(request).href, response); } };
  };
  return {
    open: async (name) => open(name),
    keys: async () => [...store.keys()],
    delete: async (name) => store.delete(name),
    match: async (request, options) => {
      for (const name of store.keys()) {
        const hit = await open(name).match(request, options);
        if (hit) return hit;
      }
      return undefined;
    },
    /** Ce que garde un cache : les chemins. */
    paths: (name) => [...(store.get(name)?.keys() ?? [])].map((href) => new URL(href).pathname),
  };
}

/** Le serveur du jeu : files (une version), asked (les chemins demandés), isOnline. */
export function fakeServer(files) {
  const server = { files: new Map(files), asked: [], isOnline: true };
  server.fetch = async (request) => {
    const { pathname } = urlOf(request);
    server.asked.push(pathname);
    if (!server.isOnline) throw new TypeError('Failed to fetch');
    const body = server.files.get(pathname.slice(1) || 'index.html');
    return body === undefined ? new Response('Not found', { status: 404 }) : new Response(body);
  };
  return server;
}

/** Lance le service worker d'une version. windows : le nombre de fenêtres du jeu ouvertes. */
export function startWorker({ files, caches, server, windows = 1 }) {
  const listeners = {};
  const calls = { skipWaiting: 0, claim: 0 };
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: async () => { calls.skipWaiting += 1; },
    clients: { claim: async () => { calls.claim += 1; }, matchAll: async () => Array.from({ length: windows }, () => ({})) },
    location: new URL(BASE),
  };
  const now = (fn) => { fn(); }; // (les reprises n'attendent pas)
  // eslint-disable-next-line no-new-func
  new Function('self', 'caches', 'fetch', 'setTimeout', workerSource(files))(self, caches, server.fetch, now);
  const run = (type) => new Promise((resolve, reject) => { listeners[type]({ waitUntil: (p) => p.then(resolve, reject) }); });
  return {
    calls,
    install: () => run('install'),
    activate: () => run('activate'),
    say: (data, ports = []) => listeners.message({ data, ports }),
    /** La réponse à une demande de la page ; null : pas interceptée, le navigateur s'en occupe. */
    answer: async (url, mode = 'no-cors') => {
      let promise = null;
      listeners.fetch({ request: { method: 'GET', mode, url: new URL(url, BASE).href }, respondWith: (p) => { promise = p; } });
      return promise;
    },
  };
}
