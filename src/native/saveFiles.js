// 📱 Dans l'appli : les parties sont aussi gardées dans des fichiers de l'appli (voir src/native/platform.js).
//
// Le navigateur intégré (WebView) garde les parties dans son stockage (localStorage, src/sim/profile.js), mais le
// système peut le vider (iPhone surtout, quand la place manque) : dans l'appli, ce stockage ne suffit pas. Chaque
// clé d'une partie (la liste des profils, chaque profil, les copies de secours) est donc recopiée dans un fichier :
// - iPhone / iPad : dossier Library de l'appli (sauvegardé avec l'appareil, jamais vidé par le système) ;
// - Android : dossier des fichiers de l'appli (Directory.Data).
// Écriture un peu après la sauvegarde (une fois par seconde au plus), tout de suite quand l'appli passe en
// arrière-plan, jamais à moitié : d'abord un fichier « .tmp », puis renommé à la place de l'ancien (un « .tmp »
// complet resté là est relu au démarrage). Une partie effacée l'est aussi des fichiers, tout de suite (sans attendre
// la seconde), et l'effacement raté est refait ; jusqu'à ce que son fichier soit sûrement parti, la partie est notée
// « effacée » dans le stockage (GONE_KEY) : elle ne revient jamais au démarrage.
// Au démarrage (restoreSaves, avant l'écran des profils) : ce qui manque dans le stockage revient des fichiers ;
// une partie déjà là n'est remplacée que par une copie strictement plus récente (updatedAt) ; un fichier abîmé
// est ignoré. Le stockage plein n'efface rien : les fichiers restent, le jeu réessaiera au prochain lancement.
// Ce qui n'est pas une partie (langue, réglages d'affichage, parties ouvertes, avis en attente) n'est pas recopié.
//
// Aussi : « 💾 Sauvegarder ma partie » dans l'appli (shareSaveFile) : le fichier est écrit dans le cache de
// l'appli puis proposé par la feuille de partage du système (src/ui/saveGame.js).
// Sur le site, rien de tout ça : pas d'auditeur sur les sauvegardes, aucun plugin appelé.

import { isApp, appPlatform, plugin } from './platform.js';
import { onSaveWrite, isSaveKey, SAVE_KEYS } from '../sim/profile.js';
import { t } from '../i18n.js';

/** Dossier des parties, dans Library (iPhone) ou les fichiers de l'appli (Android). */
export const SAVE_DIR = 'parties';
/** Dossier (dans le cache de l'appli) des fichiers « 💾 Sauvegarder ma partie » à partager. */
export const SHARE_DIR = 'partage';
/** Délai d'écriture après une sauvegarde (plusieurs sauvegardes rapprochées : une seule écriture). */
export const DELAY_MS = 1000;
/** Une écriture ratée (appareil plein…) : nouvel essai après 5 s, puis de plus en plus espacé (1 min au plus). */
export const RETRY_MS = 5000;
const RETRY_MAX_MS = 60000;
/** Lecture des fichiers au démarrage : au-delà, l'écran des profils s'ouvre quand même (rien n'est réécrit). */
export const READ_TIMEOUT_MS = 8000;
/**
 * Les parties effacées dont le fichier n'est peut-être pas encore effacé (liste de clés, dans le stockage : écrite
 * dans le même geste que l'effacement). Pas une partie : jamais recopiée dans un fichier.
 */
export const GONE_KEY = 'animaleana.savesGone';
const TMP = '.tmp';
const FORMAT = 1; // enveloppe d'un fichier : { v, key, data }

const INDEX = SAVE_KEYS.index;
const PREFIX = SAVE_KEYS.profilePrefix;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- noms et contenu des fichiers

/**
 * Nom du fichier d'une clé : « animaleana.profile.<id>.json » (lettres, chiffres, point et tiret gardés ; tout
 * autre caractère devient « _xxxx », son code en hexadécimal).
 */
export const fileOf = (key) => `${key.replace(/[^A-Za-z0-9.-]/g, (c) => `_${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}.json`;

/** La clé d'un nom de fichier (sans « .tmp »), ou null s'il n'a pas été fait par fileOf. */
export function keyOfFile(name) {
  if (!name.endsWith('.json')) return null;
  const key = name.slice(0, -5).replace(/_([0-9a-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  return fileOf(key) === name ? key : null;
}

/** Contenu du fichier : la clé et le texte du stockage, tel quel (déjà du JSON : pas relu pour l'écrire). */
export const wrap = (key, value) => `{"v":${FORMAT},"key":${JSON.stringify(key)},"data":${value}}`;

/**
 * Lit un fichier : { data, raw } (raw : le texte à remettre dans le stockage), ou null s'il est abîmé, coupé,
 * d'un autre format, ou pas celui de cette clé.
 */
export function unwrap(text, key) {
  if (typeof text !== 'string') return null;
  const env = parse(text);
  if (!isObj(env) || env.v !== FORMAT || env.key !== key || !('data' in env)) return null;
  const ok = key === INDEX ? Array.isArray(env.data) : isObj(env.data);
  return ok ? { data: env.data, raw: JSON.stringify(env.data) } : null;
}

// ---------------------------------------------------------------- au démarrage : ce qui revient des fichiers

/** Date de la partie (comme migrate de src/sim/profile.js : updatedAt, sinon la date de la liste, sinon la création). */
function stampOf(p, entry) {
  if (isNum(p?.updatedAt)) return p.updatedAt;
  if (isNum(entry?.savedAt)) return entry.savedAt;
  return isNum(p?.createdAt) ? p.createdAt : 0;
}

const isEntry = (e) => isObj(e) && typeof e.id === 'string' && e.id !== '';

/**
 * Ligne de la liste des profils pour une partie (même forme que saveProfile). hint : sa ligne dans la liste du
 * fichier, reprise telle quelle si elle est de la même version de la partie.
 */
function entryOf(id, p, hint) {
  if (isEntry(hint) && hint.id === id && isNum(p.updatedAt) && hint.updatedAt === p.updatedAt) return { ...hint };
  const e = {
    id,
    name: p.name,
    mode: p.mode,
    animals: Array.isArray(p.animals) ? p.animals.length : 0,
    savedAt: stampOf(p, hint),
  };
  if (isNum(p.updatedAt)) e.updatedAt = p.updatedAt;
  if (p.backupOf) e.backup = true;
  return e;
}

/**
 * Remet dans le stockage (ls : localStorage) les parties des fichiers (found : Map clé → { data, raw }) :
 * - une clé absente du stockage revient, sauf si elle est dans gone (partie effacée dont le fichier n'a pas encore pu
 *   être effacé : elle reste effacée, et n'est pas remise dans la liste) ;
 * - une clé présente n'est remplacée que si la copie du fichier est strictement plus récente (ou si celle du
 *   stockage est illisible) : jamais une partie plus récente écrasée par une plus ancienne ;
 * - la liste des profils : chaque partie qui a un fichier et qui est sur l'appareil y figure (lignes ajoutées,
 *   ou refaites pour une partie remplacée) ; rien n'en est retiré.
 * Stockage plein : la clé est notée dans failed (son fichier n'est pas réécrit : il reste le bon).
 * Renvoie { restored, replaced, failed } (des clés) et index (la liste a été réécrite).
 */
export function mergeIntoStorage(ls, found, gone = new Set()) {
  const report = { restored: [], replaced: [], failed: [], index: false };
  const fileIndex = found.get(INDEX)?.data ?? [];
  const fileEntry = new Map(fileIndex.filter(isEntry).map((e) => [e.id, e]));
  const rawIndex = ls.getItem(INDEX);
  const parsedIndex = rawIndex === null ? [] : parse(rawIndex);
  const localIndex = Array.isArray(parsedIndex) ? parsedIndex : []; // (abîmée : refaite si des parties reviennent)
  const localEntry = new Map(localIndex.filter(isEntry).map((e) => [e.id, e]));
  const fresh = new Map(); // id → partie remise depuis un fichier

  for (const [key, f] of found) {
    if (key === INDEX || !key.startsWith(PREFIX)) continue;
    const id = key.slice(PREFIX.length);
    const raw = ls.getItem(key);
    let why = null;
    if (raw === null && gone.has(key)) continue; // effacée exprès : son fichier sera effacé (restoreSaves)
    if (raw === null) why = 'restored';
    else {
      const here = parse(raw);
      if (!isObj(here) || stampOf(f.data, fileEntry.get(id)) > stampOf(here, localEntry.get(id))) why = 'replaced';
    }
    if (!why) continue;
    try {
      ls.setItem(key, f.raw);
      report[why].push(key);
      fresh.set(id, f.data);
    } catch {
      report.failed.push(key); // stockage plein : le fichier reste, on réessaiera au prochain lancement
    }
  }

  // La liste des profils.
  let changed = false;
  const list = localIndex.map((e) => {
    if (!isEntry(e) || !fresh.has(e.id)) return e;
    changed = true;
    return entryOf(e.id, fresh.get(e.id), fileEntry.get(e.id));
  });
  const listed = new Set(list.filter(isEntry).map((e) => e.id));
  const ids = new Set([...fileEntry.keys()]);
  for (const key of found.keys()) if (key !== INDEX && key.startsWith(PREFIX)) ids.add(key.slice(PREFIX.length));
  const added = [];
  for (const id of ids) {
    if (listed.has(id)) continue;
    const p = fresh.get(id) ?? parse(ls.getItem(PREFIX + id) ?? 'null');
    if (!isObj(p)) continue; // (pas sur l'appareil : stockage plein, ou fichier abîmé et rien ici)
    added.push(entryOf(id, p, fileEntry.get(id)));
  }
  if (added.length) {
    list.push(...added);
    // Les dernières sauvegardes en haut, comme saveProfile les range.
    list.sort((a, b) => (isEntry(b) && isNum(b.savedAt) ? b.savedAt : 0) - (isEntry(a) && isNum(a.savedAt) ? a.savedAt : 0));
    changed = true;
  }
  if (changed) {
    try {
      ls.setItem(INDEX, JSON.stringify(list));
      report.index = true;
    } catch {
      report.failed.push(INDEX);
    }
  }
  return report;
}

/** Où sont les fichiers : { directory, encoding } (Library sur iPhone, les fichiers de l'appli sur Android). */
async function place() {
  const [Directory, Encoding] = await Promise.all([plugin('Directory'), plugin('Encoding')]);
  return {
    directory: appPlatform() === 'ios' ? Directory?.Library ?? 'LIBRARY' : Directory?.Data ?? 'DATA',
    encoding: Encoding?.UTF8 ?? 'utf8',
  };
}

/**
 * Les parties gardées dans les fichiers : Map clé → { data, raw }. Pour chaque clé, le « .tmp » s'il est complet
 * (c'est la dernière écriture, pas encore renommée), sinon le fichier. Fichier abîmé ou illisible : ignoré.
 */
export async function readSaveFiles(fs, { directory, encoding }) {
  let names;
  try {
    const r = await fs.readdir({ path: SAVE_DIR, directory });
    names = (r?.files ?? []).map((f) => (typeof f === 'string' ? f : f?.name)).filter((n) => typeof n === 'string');
  } catch {
    return new Map(); // pas encore de dossier : rien à remettre
  }
  const byKey = new Map(); // clé → noms à essayer, le « .tmp » d'abord
  for (const name of names) {
    const tmp = name.endsWith(TMP);
    const key = keyOfFile(tmp ? name.slice(0, -TMP.length) : name);
    if (!key || !isSaveKey(key)) continue;
    const list = byKey.get(key) ?? [];
    if (tmp) list.unshift(name);
    else list.push(name);
    byKey.set(key, list);
  }
  const found = new Map();
  await Promise.all([...byKey].map(async ([key, list]) => {
    for (const name of list) {
      try {
        const r = await fs.readFile({ path: `${SAVE_DIR}/${name}`, directory, encoding });
        const f = unwrap(r?.data, key);
        if (f) {
          found.set(key, f);
          return;
        }
      } catch {
        /* illisible : le suivant */
      }
    }
  }));
  return found;
}

// ---------------------------------------------------------------- pendant le jeu : le miroir

let started = false;
let mirror = null; // { fs, directory, encoding } une fois lancé
const pending = new Map(); // clé → { value : texte à écrire (null : fichier à effacer), n : son numéro }
const latest = new Map(); // clé → numéro de sa dernière version demandée (une écriture ratée plus ancienne ne revient pas)
let seq = 0;
let timer = null;
let chain = Promise.resolve(); // les écritures, l'une après l'autre
let away = false; // l'appli passe (ou est) en arrière-plan : on écrit tout de suite
let retryMs = RETRY_MS;
let gone = new Set(); // clés effacées dont le fichier n'est pas encore sûrement effacé (copie de GONE_KEY)
const undo = []; // pour arrêter le miroir (tests)

function schedule(ms) {
  if (timer !== null) {
    if (ms > 0) return; // une écriture est déjà prévue : celle-ci partira avec
    clearTimeout(timer);
  }
  timer = setTimeout(() => {
    timer = null;
    flushSaves();
  }, ms);
}

function put(key, value) {
  latest.set(key, ++seq);
  pending.set(key, { value, n: seq });
}

/** Les clés notées « effacées » dans le stockage (une liste abîmée ou absente : aucune). */
export function readGone(ls) {
  let list;
  try {
    list = parse(ls?.getItem(GONE_KEY) ?? '[]');
  } catch {
    list = [];
  }
  return new Set(Array.isArray(list) ? list.filter(isSaveKey) : []);
}

/** Note (on = true) ou retire une clé de la liste des parties effacées ; écrite tout de suite dans le stockage. */
function markGone(key, on) {
  if (on === gone.has(key)) return;
  if (on) gone.add(key);
  else gone.delete(key);
  try {
    const ls = storage();
    if (gone.size) ls?.setItem(GONE_KEY, JSON.stringify([...gone]));
    else ls?.removeItem(GONE_KEY);
  } catch {
    /* stockage plein : l'effacement du fichier part quand même, tout de suite */
  }
}

function queue(key, value) {
  if (!isSaveKey(key)) return;
  put(key, value);
  markGone(key, value === null);
  // Une partie effacée : son fichier tout de suite (l'appli peut être fermée juste après) ; la liste part avec.
  schedule(away || value === null ? 0 : DELAY_MS);
}

/** Le fichier n'existe pas (Capacitor : code OS-PLUG-FILE-0008, « … does not exist. ») : rien à effacer. */
const missing = (err) => err?.code === 'OS-PLUG-FILE-0008' || /does not exist|no such file/i.test(String(err?.message ?? err ?? ''));

/** Efface un fichier ; déjà absent : c'est fait. Une autre erreur remonte (l'effacement sera refait). */
async function removeFile(fs, path, directory) {
  try {
    await fs.deleteFile({ path, directory });
  } catch (err) {
    if (!missing(err)) throw err;
  }
}

async function writeKey(key, value) {
  const { fs, directory, encoding } = mirror;
  const path = `${SAVE_DIR}/${fileOf(key)}`;
  if (value === null) {
    // Partie effacée : son fichier aussi (et d'abord un « .tmp » resté là, qui la ferait revenir).
    await removeFile(fs, path + TMP, directory);
    await removeFile(fs, path, directory);
    return;
  }
  await fs.writeFile({ path: path + TMP, data: wrap(key, value), directory, encoding, recursive: true });
  try {
    await fs.rename({ from: path + TMP, to: path, directory, toDirectory: directory });
  } catch {
    // Le système n'a pas voulu remplacer l'ancien fichier : on l'enlève, puis on renomme. Entre les deux, le
    // « .tmp » complet est là (restoreSaves le lit).
    await fs.deleteFile({ path, directory }).catch(() => {});
    await fs.rename({ from: path + TMP, to: path, directory, toDirectory: directory });
  }
}

async function writeBatch(batch) {
  let failed = false;
  await Promise.all(batch.map(([key, op]) => writeKey(key, op.value).then(() => {
    // Fichier sûrement effacé (et la partie pas réécrite depuis) : plus besoin de la noter « effacée ».
    if (op.value === null && latest.get(key) === op.n) markGone(key, false);
  }, () => {
    failed = true;
    // On réessaiera celle-ci, sauf si une version plus récente a été demandée depuis (en attente ou déjà partie).
    if (latest.get(key) === op.n && !pending.has(key)) pending.set(key, op);
  })));
  if (failed) {
    schedule(retryMs);
    retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
  } else retryMs = RETRY_MS;
}

/** Écrit tout de suite ce qui attend. Renvoie une promesse tenue quand c'est écrit (ou raté : on réessaiera). */
export function flushSaves() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (!mirror || !pending.size) return chain;
  const batch = [...pending];
  pending.clear();
  chain = chain.then(() => writeBatch(batch));
  return chain;
}

/**
 * Lance le miroir : chaque écriture d'une partie part vers son fichier ; l'arrière-plan écrit tout de suite.
 * found : les fichiers lus au démarrage (null : pas pu les lire à temps, alors rien n'est recopié d'avance).
 */
async function startMirror(fs, where, ls, found, skip) {
  mirror = { fs, ...where };
  undo.push(onSaveWrite(queue));
  // Premier miroir : tout ce que le stockage a et que les fichiers n'ont pas (ou pas pareil). Pas les clés que le
  // stockage plein n'a pas pu reprendre : leur fichier est la bonne copie.
  for (const key of found ? storageKeys(ls) : []) {
    if (!isSaveKey(key) || skip.has(key)) continue;
    const raw = ls.getItem(key);
    if (raw !== null && found.get(key)?.raw !== raw) put(key, raw);
  }
  const goAway = () => {
    away = true;
    flushSaves();
  };
  const comeBack = () => {
    away = false;
  };
  const App = await plugin('App');
  const listen = async (name, fn) => {
    try {
      const handle = await App?.addListener?.(name, fn);
      if (handle) undo.push(() => handle.remove?.());
    } catch {
      /* pas d'écouteur : visibilitychange suffit */
    }
  };
  // (sans les attendre : l'écran des profils ne dépend pas d'eux)
  listen('pause', goAway); // l'appli passe en arrière-plan
  listen('resume', comeBack);
  listen('appStateChange', (s) => (s?.isActive ? comeBack() : goAway()));
  if (typeof document !== 'undefined' && document.addEventListener) {
    const onVis = () => (document.visibilityState === 'hidden' ? goAway() : comeBack());
    document.addEventListener('visibilitychange', onVis);
    undo.push(() => document.removeEventListener?.('visibilitychange', onVis));
  }
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('pagehide', goAway);
    undo.push(() => globalThis.removeEventListener?.('pagehide', goAway));
  }
  if (pending.size) flushSaves();
}

function storageKeys(ls) {
  const keys = [];
  try {
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k !== null) keys.push(k);
    }
  } catch {
    /* stockage illisible : rien à recopier */
  }
  return keys;
}

/** Arrête le miroir (tests) : plus d'auditeur, plus rien en attente. */
export function stopMirror() {
  while (undo.length) {
    try {
      undo.pop()();
    } catch {
      /* déjà arrêté */
    }
  }
  if (timer !== null) clearTimeout(timer);
  timer = null;
  pending.clear();
  latest.clear();
  gone = new Set();
  mirror = null;
  started = false;
  away = false;
  retryMs = RETRY_MS;
  chain = Promise.resolve();
}

/**
 * Au démarrage de l'appli, avant l'écran des profils : les parties des fichiers reviennent dans le stockage (si
 * le système l'a vidé), puis le miroir démarre. opts.ui : pour dire (toast) si des parties n'ont pas pu revenir.
 * Hors de l'appli : rien (false). Sinon { restored, replaced, failed, index }. Ne lève jamais d'erreur.
 */
export async function restoreSaves({ ui = null } = {}) {
  if (!isApp() || started) return false;
  const fs = await plugin('Filesystem');
  const ls = storage();
  if (!fs || !ls) return false;
  started = true;
  gone = readGone(ls);
  const where = await place();
  // Les fichiers, pas plus de quelques secondes (un système qui ne répond pas ne bloque pas l'écran des profils).
  let found = null;
  let wait;
  try {
    found = await Promise.race([
      readSaveFiles(fs, where),
      new Promise((resolve) => { wait = setTimeout(() => resolve(null), READ_TIMEOUT_MS); }),
    ]);
  } catch {
    found = null;
  }
  clearTimeout(wait);
  let report = { restored: [], replaced: [], failed: [], index: false };
  try {
    if (found) report = mergeIntoStorage(ls, found, gone);
  } catch {
    /* rien remis : le stockage reste tel quel, et les fichiers aussi (voir skip) */
    report.failed = [...found.keys()];
  }
  // Pas réécrits au démarrage : les clés que le stockage plein n'a pas pu reprendre (leur fichier est la bonne
  // copie), et alors la liste aussi (celle du fichier les nomme encore).
  const skip = new Set(report.failed);
  if (skip.size) skip.add(INDEX);
  // Les parties effacées : leur fichier est effacé (ou l'effacement refait) dès le démarrage du miroir ; une partie
  // recréée depuis sous la même clé n'est plus « effacée ».
  for (const key of [...gone]) {
    try {
      if (ls.getItem(key) === null) put(key, null);
      else markGone(key, false);
    } catch {
      /* stockage illisible : on verra au prochain lancement */
    }
  }
  try {
    await startMirror(fs, where, ls, found, skip);
  } catch {
    /* le jeu marche quand même */
  }
  if (report.failed.length) {
    try {
      ui?.toast?.(t('svf_restoreFull'), 9000);
    } catch {
      /* (pas d'interface) */
    }
  }
  return report;
}

// ---------------------------------------------------------------- « 💾 Sauvegarder ma partie » dans l'appli

/**
 * Écrit le fichier dans le cache de l'appli, puis ouvre la feuille de partage du système (Enregistrer dans
 * Fichiers, Drive, AirDrop, mail…). Renvoie 'shared' (le système dit que c'est fait), 'canceled' (feuille
 * fermée sans rien choisir : pas une erreur) ou 'failed' (fichier pas écrit, ou partage impossible).
 * Ne demande rien : src/ui/saveGame.js passe d'abord par le contrôle parental (la feuille ouvre d'autres applis).
 */
export async function shareSaveFile(text, name) {
  if (!isApp()) return 'failed';
  const [fs, Share, Directory, Encoding] = await Promise.all([plugin('Filesystem'), plugin('Share'), plugin('Directory'), plugin('Encoding')]);
  if (!fs || !Share) return 'failed';
  let uri;
  try {
    const r = await fs.writeFile({
      path: `${SHARE_DIR}/${name}`, data: text, directory: Directory?.Cache ?? 'CACHE', encoding: Encoding?.UTF8 ?? 'utf8', recursive: true,
    });
    uri = r?.uri;
  } catch {
    return 'failed';
  }
  if (!uri) return 'failed';
  try {
    await Share.share({ files: [uri], title: name, dialogTitle: t('svf_shareTitle') });
    return 'shared';
  } catch (err) {
    // iPhone et Android rejettent avec « Share canceled » quand on ferme la feuille sans rien choisir.
    return /cancel/i.test(String(err?.message ?? err ?? '')) ? 'canceled' : 'failed';
  }
}
