// 📈 Compter les retours des joueurs, sans savoir qui joue : reviennent-ils le lendemain, ou une semaine après ?
//
// Une fois par jour au plus, quand une partie s'ouvre, le site écrit un petit document dans Firestore (collection
// « visits », à Zurich) : jours écoulés depuis la première partie, nombre de jours joués, sorte d'appareil, langue et
// version. AUCUN identifiant : deux visites du même joueur ne peuvent pas être reliées entre elles. Le calcul des
// retours se fait sur les totaux (tools/retours.mjs). Les dates restent sur l'appareil (localStorage).
//
// Jamais dans l'appli des stores (elle ne collecte rien), ni en développement, ni par un navigateur piloté (nos essais).
// On peut le couper dans le 👪 Coin des parents ; « Do Not Track » et « Global Privacy Control » le coupent aussi.
// Pas de réseau : la visite n'est pas comptée, sans rien montrer. Règles : firestore.rules.

import { FIREBASE_CONFIG } from './firebase.js';
import { appVersion, deviceKind } from './feedback.js';
import { APP } from '../native/platform.js';

// 📱 Le build de l'appli ne contient même pas l'envoi : Rollup retire la branche (comme dans src/cloud/firebase.js).
const BUILD_NATIVE = typeof __NATIVE__ !== 'undefined' && __NATIVE__ === true;
export const AUDIENCE_KEY = 'animaleana.audience'; // { first, last, days } ou { known: true } ou { off: true }
export const MAX_DAYS_SINCE = 60; // au-delà, la même valeur pour tous : trop peu de joueurs pour rester anonyme
export const MAX_DAYS_PLAYED = 30;
const COUNTED_HOSTS = ['lafermeamadichelle.web.app', 'cocobomp.github.io'];
const PROFILE_INDEX_KEY = 'animaleana.profiles';
const DAY_MS = 86400000;
const SEND_TIMEOUT_MS = 10000;

const defaultStore = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // stockage bloqué : rien n'est compté
  }
};

function readState(store) {
  try {
    const state = JSON.parse(store?.getItem(AUDIENCE_KEY) ?? 'null');
    return state && typeof state === 'object' ? state : {};
  } catch {
    return {};
  }
}

function writeState(store, state) {
  try {
    store.setItem(AUDIENCE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false; // stockage plein : mieux vaut ne pas compter que compter deux fois
  }
}

/** Le jour du calendrier de l'appareil, « 2026-12-19 ». */
export function localDay(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** Le site en ligne seulement, et pas pour un navigateur qui demande à ne pas être suivi ou qui est piloté. */
export function audienceAvailable({ loc = globalThis.location, nav = globalThis.navigator } = {}) {
  if (APP.native || !COUNTED_HOSTS.includes(loc?.hostname)) return false;
  return !nav?.webdriver && nav?.doNotTrack !== '1' && nav?.globalPrivacyControl !== true;
}

export const audienceOn = (store = defaultStore()) => readState(store).off !== true;

/** Le choix du 👪 Coin des parents. Couper efface aussi les dates gardées sur l'appareil. */
export function setAudience(on, store = defaultStore()) {
  // (rallumé : cet appareil a déjà joué, il ne doit pas compter comme un nouveau joueur)
  return writeState(store, on ? { known: true } : { off: true });
}

/**
 * La visite du jour à envoyer, et l'état à garder une fois envoyée ; null s'il n'y a rien à compter (déjà fait
 * aujourd'hui, coupé, joueur d'avant la mesure, horloge reculée).
 */
export function nextVisit(state, today) {
  if (state.off || state.known || state.last === today) return null;
  const first = state.first ?? today;
  const since = daysBetween(first, today);
  if (!Number.isFinite(since) || since < 0) return null;
  const days = (state.days ?? 0) + 1;
  return {
    visit: { since: Math.min(since, MAX_DAYS_SINCE), days: Math.min(days, MAX_DAYS_PLAYED) },
    state: { first, last: today, days },
  };
}

/** Le document, au format de l'API REST de Firestore (pas besoin de charger Firebase pour si peu). */
function toDocument({ since, days, device, lang, version }) {
  return { fields: {
    since: { integerValue: String(since) },
    days: { integerValue: String(days) },
    device: { stringValue: device },
    lang: { stringValue: lang },
    version: { stringValue: version },
  } };
}

async function sendVisit(visit, fetchFn) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/visits?key=${FIREBASE_CONFIG.apiKey}`;
  const res = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toDocument(visit)),
    credentials: 'omit',
    referrerPolicy: 'strict-origin', // (la clé du projet peut être limitée aux adresses du jeu)
    signal: globalThis.AbortSignal?.timeout?.(SEND_TIMEOUT_MS),
  });
  return res.ok;
}

function currentDevice() {
  const matches = (query) => Boolean(globalThis.matchMedia?.(query)?.matches);
  return deviceKind({
    desk: matches('(hover: hover) and (pointer: fine)'),
    coarse: matches('(pointer: coarse)'),
    width: globalThis.innerWidth,
    height: globalThis.innerHeight,
  });
}

let sending = false;

/** Compte la visite du jour (une partie vient de s'ouvrir). Renvoie true si elle est partie. Ne lève jamais d'erreur. */
export async function countVisit({ lang = 'fr', store = defaultStore(), fetchFn = globalThis.fetch, now = new Date() } = {}) {
  if (BUILD_NATIVE) return false;
  if (sending || !store || !audienceAvailable()) return false;
  const next = nextVisit(readState(store), localDay(now));
  if (!next) return false;
  sending = true;
  try {
    const sent = await sendVisit({ ...next.visit, device: currentDevice(), lang, version: appVersion() }, fetchFn);
    // (coupé dans le coin des parents pendant l'envoi : ne rien réécrire)
    if (sent && audienceOn(store)) writeState(store, next.state);
    return sent;
  } catch {
    return false; // hors ligne ou réseau muet : la prochaine partie ouverte réessaie (rien n'est gardé d'ici là)
  } finally {
    sending = false;
  }
}

/** À appeler au démarrage, avant toute partie : un appareil qui a déjà des parties n'est pas un nouveau joueur. */
export function startAudience(game, { getLang, store = defaultStore() } = {}) {
  if (!store || !audienceAvailable()) return;
  try {
    const isFirstRun = store.getItem(AUDIENCE_KEY) === null;
    const hasGames = JSON.parse(store.getItem(PROFILE_INDEX_KEY) ?? '[]').length > 0;
    if (isFirstRun && hasGames) writeState(store, { known: true });
  } catch {
    return; // index illisible : dans le doute, ne pas compter
  }
  game.on('start', () => countVisit({ lang: getLang(), store }));
}
