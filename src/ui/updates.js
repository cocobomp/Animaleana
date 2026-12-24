// Les nouvelles versions du jeu installé. Le service worker (tools/build/sw.template.js) en prépare une à côté de celle qui
// tourne ; quand elle est complète, le jeu y passe tout seul, sans rien demander : sur l'accueil, quand rien n'est ouvert et
// que personne ne touche l'écran. Jamais pendant une partie : ce sera au retour à l'accueil, ou au prochain lancement.
// 📱 Dans l'appli des stores : jamais rien ; ses mises à jour passent par l'App Store et Google Play.

import { APP } from '../native/platform.js';
import { showStartScreen } from './startScreen.js';

const LOOK_MS = 1000; // une version attend peut-être : on regarde si c'est le moment
const CALM_MS = 1500; // aucun doigt posé, aucune touche depuis ce temps
const ANSWER_MS = 2000;
const TAKE_OVER_MS = 4000;
const DOWNLOAD_MS = 20000; // « Rechercher une mise à jour » : on attend le téléchargement ce temps au plus
const CHECK_AGAIN_MS = 10 * 60 * 1000; // de retour dans le jeu : on redemande au serveur, pas plus souvent
const DONE_KEY = 'animaleana.update'; // la version à laquelle on est déjà passé : jamais deux fois de suite la même

/** Ce qu'on dit après « Rechercher une mise à jour » (rien pour 'ready' : le jeu repart avec elle). */
export const UPDATE_TEXTS = {
  none: 'updateNone', coming: 'updateComing', offline: 'updateOffline', unavailable: 'updateUnavailable',
};

const workers = () => (typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : null);
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const fileName = (path) => String(path ?? '').split('/').pop();

/** La version de la page ouverte : le nom du script du jeu, unique par version (assets/index-….js). */
const pageVersion = () => fileName(document.querySelector('script[type="module"][src]')?.src);

let isAtRest = () => false;
let save = () => {};
let isSwitching = false;
let isLooking = false;
let isStale = false; // une autre fenêtre est passée à une nouvelle version : celle-ci la suivra, une fois sur l'accueil
const versions = new WeakMap(); // service worker → sa version, une fois qu'il l'a dite

function askVersion(worker) {
  const channel = new MessageChannel();
  const answer = new Promise((resolve) => { channel.port1.onmessage = (e) => resolve(fileName(e.data)); });
  worker.postMessage('version', [channel.port2]);
  return Promise.race([answer, wait(ANSWER_MS).then(() => null)]);
}

/** La version d'un service worker ; null : il n'a pas répondu à temps (on lui redemandera). */
async function versionOf(worker) {
  if (!worker) return null;
  if (!versions.has(worker)) {
    const version = await askVersion(worker);
    if (!version) return null;
    versions.set(worker, version);
  }
  return versions.get(worker);
}

function isDone(version) {
  try {
    return sessionStorage.getItem(DONE_KEY) === version;
  } catch {
    return true; // (sans mémoire de l'onglet, on ne risque pas de recharger sans fin : au prochain lancement)
  }
}

/** La page repart avec cette version. worker : celui qui attend encore, s'il n'a pas déjà la main. */
async function switchTo(version, worker) {
  if (isSwitching) return;
  isSwitching = true;
  try {
    sessionStorage.setItem(DONE_KEY, version);
    save();
  } catch {
    /* on y passe quand même */
  }
  await showStartScreen();
  if (worker) {
    const taken = new Promise((resolve) => { workers().addEventListener('controllerchange', resolve, { once: true }); });
    worker.postMessage('skip-waiting');
    await Promise.race([taken, wait(TAKE_OVER_MS)]);
  }
  location.reload();
}

/** Une version attend : le jeu y passe si c'est le moment. Si c'est déjà celle de la page, elle prend la main sans bruit. */
async function look(registration) {
  const { waiting } = registration;
  if (isSwitching || isLooking || !isAtRest() || (!waiting && !isStale)) return;
  isLooking = true;
  const version = await versionOf(waiting ?? workers().controller);
  isLooking = false;
  if (!version) return;
  if (version !== pageVersion()) {
    if (!isDone(version) && isAtRest()) await switchTo(version, waiting);
    return;
  }
  isStale = false;
  waiting?.postMessage('skip-waiting');
}

/**
 * À appeler une fois au démarrage (src/main.js). isHome : l'accueil est affiché et rien n'est ouvert dessus ; onSave : garde
 * la partie ouverte avant de recharger (« Rechercher une mise à jour » pendant une partie).
 */
export async function initUpdates({ isHome, onSave }) {
  const container = workers();
  if (APP.native || !container) return;
  let touchedAt = -Infinity;
  let checkedAt = performance.now();
  isAtRest = () => isHome() && performance.now() - touchedAt > CALM_MS;
  save = onSave;
  const onTouch = () => { touchedAt = performance.now(); };
  addEventListener('pointerdown', onTouch, true);
  addEventListener('keydown', onTouch, true);
  let hadController = Boolean(container.controller); // (sinon, c'est la première installation : la page est déjà la bonne)
  container.addEventListener('controllerchange', () => {
    isStale = hadController;
    hadController = true;
  });
  const registration = await container.ready;
  registration.update().catch(() => {}); // (le navigateur peut attendre longtemps avant de le faire lui-même)
  setInterval(() => look(registration), LOOK_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || performance.now() - checkedAt < CHECK_AGAIN_MS) return;
    checkedAt = performance.now();
    registration.update().catch(() => {}); // (sans réseau : la prochaine fois)
  });
}

/** Attend qu'une version soit complète. false : pas encore, ou elle a échoué. */
function isComplete(worker) {
  const done = new Promise((resolve) => {
    const see = () => { if (worker.state !== 'installing') resolve(worker.state !== 'redundant'); };
    worker.addEventListener('statechange', see);
    see();
  });
  return Promise.race([done, wait(DOWNLOAD_MS).then(() => false)]);
}

/**
 * « Rechercher une mise à jour » : 'ready' (elle s'ouvre tout de suite, partie gardée), 'coming' (elle se télécharge encore),
 * 'none' (déjà la dernière), 'offline' (pas de réseau) ou 'unavailable' (rien d'installé ici : http, développement, appli).
 */
export async function checkForUpdate() {
  const container = workers();
  if (APP.native || !container || !window.isSecureContext) return 'unavailable';
  const registration = await container.getRegistration().catch(() => null);
  if (!registration) return 'unavailable';
  const isReached = await registration.update().then(() => true, () => false);
  const next = registration.installing ?? registration.waiting;
  if (!next) return isReached ? 'none' : 'offline';
  if (!await isComplete(next)) return 'coming';
  const version = await versionOf(next);
  if (version === pageVersion()) return 'none';
  switchTo(version, next);
  return 'ready';
}
