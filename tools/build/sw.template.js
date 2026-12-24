// Le jeu installé : il s'ouvre sans réseau, et ses nouvelles versions se préparent toutes seules.
// tools/build/offline.mjs écrit au-dessus de ce fichier VERSION, MAIN_SCRIPT et FILES (chaque fichier du jeu et son
// empreinte), puis le range dans dist/sw.js.
//
// - La page et tous ses fichiers viennent du même cache, complet : le jeu s'ouvre tout de suite, même avec un réseau
//   faible, et jamais avec le script d'une autre version.
// - Une nouvelle version se prépare à côté, sans gêner celle qui tourne : les fichiers qui n'ont pas changé sont repris
//   des versions déjà là, les autres arrivent quelques-uns à la fois. Un téléchargement coupé reprend où il en était.
// - Puis elle attend. La page la laisse prendre la main sur l'accueil (src/ui/updates.js) ; sinon, au lancement suivant.
/* global VERSION, MAIN_SCRIPT, FILES */

const PREFIX = 'animaleana-';
const CACHE = PREFIX + VERSION;
const PAGE = './index.html';
const PARALLEL = 3; // téléchargements à la fois : la page, elle aussi, a besoin du réseau
const TRIES = 3;
const RETRY_MS = 1500;
const HASH_BYTES = 8; // (comme dans tools/build/offline.mjs)
const SCOPE = new URL('./', self.location).pathname;

/** Le début de l'empreinte SHA-256 d'une réponse, écrit comme au build. */
async function fingerprint(response) {
  const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return [...new Uint8Array(digest, 0, HASH_BYTES)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const olderNames = async () => (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);

/** Le même fichier, à l'octet près, dans une version déjà sur l'appareil. */
async function fromOlder(older, path) {
  for (const cache of older) {
    const hit = await cache.match(path);
    if (hit && await fingerprint(hit.clone()) === FILES[path]) return hit;
  }
  return undefined;
}

async function download(path) {
  // (dans assets/, un nom n'a qu'un contenu : le navigateur l'a peut-être déjà ; les autres, on demande s'ils ont changé)
  const response = await fetch(path, { cache: path.startsWith('./assets/') ? 'default' : 'no-cache' });
  if (!response.ok) throw new Error(`${path} : ${response.status}`);
  // Une autre version vient d'être mise en ligne : celle-ci ne serait plus d'un seul morceau, on s'arrête là.
  if (path === PAGE && await fingerprint(response.clone()) !== FILES[PAGE]) throw new Error(`${path} : autre version`);
  return response;
}

async function patiently(task, tries = TRIES) {
  try {
    return await task();
  } catch (err) {
    if (tries <= 1) throw err;
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    return patiently(task, tries - 1);
  }
}

async function keep(cache, older, path) {
  if (await cache.match(path)) return; // (téléchargement repris)
  const known = await fromOlder(older, path);
  if (known) await cache.put(path, known);
  else await patiently(async () => cache.put(path, await download(path)));
}

/** Prépare cette version. La page en dernier : quand elle est là, tout y est (src/main.js, « Prêt sans Internet »). */
async function prepare() {
  const cache = await caches.open(CACHE);
  const older = await Promise.all((await olderNames()).map((name) => caches.open(name)));
  const rest = Object.keys(FILES).filter((path) => path !== PAGE);
  const next = async () => {
    while (rest.length) await keep(cache, older, rest.shift());
  };
  await Promise.all(Array.from({ length: PARALLEL }, next));
  await keep(cache, older, PAGE);
}

/** Cette version prend la main. Si une autre fenêtre joue encore avec l'ancienne, on lui laisse ses fichiers. */
async function takeOver() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (windows.length <= 1) await Promise.all((await olderNames()).map((name) => caches.delete(name)));
  await self.clients.claim();
}

/** Une page : le jeu vient du cache ; les autres (la politique de confidentialité…) du réseau, ou du cache sans réseau. */
async function openPage(request, url) {
  const cache = await caches.open(CACHE);
  const game = await cache.match(PAGE);
  if (game && (url.pathname === SCOPE || url.pathname === `${SCOPE}index.html`)) return game;
  try {
    return await fetch(request);
  } catch {
    return await cache.match(request, { ignoreSearch: true }) ?? game ?? Response.error();
  }
}

/**
 * Un fichier du jeu : cette version d'abord, puis celle d'une autre fenêtre, puis le réseau. S'il manque partout, l'échec
 * reste un échec : la page rendue à la place d'un script laissait l'écran vide pour toujours.
 */
async function openFile(request) {
  const cache = await caches.open(CACHE);
  const options = { ignoreSearch: true };
  return await cache.match(request, options) ?? await caches.match(request, options) ?? fetch(request);
}

self.addEventListener('install', (e) => e.waitUntil(prepare()));
self.addEventListener('activate', (e) => e.waitUntil(takeOver()));
self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
  if (e.data === 'version') e.ports[0]?.postMessage(MAIN_SCRIPT);
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // Autres adresses (Google, Firestore…) et pages réservées de Firebase (/__/auth/handler, /__/auth/iframe…) :
  // le navigateur s'en occupe, jamais le cache (elles prendraient sinon la place du jeu).
  if (url.origin !== self.location.origin || url.pathname.includes('/__/')) return;
  e.respondWith(e.request.mode === 'navigate' ? openPage(e.request, url) : openFile(e.request));
});
