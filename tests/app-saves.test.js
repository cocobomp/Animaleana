// 📱 Les parties dans l'appli des stores (src/native/saveFiles.js, src/ui/saveGame.js, src/ui/screens.js), avec de
// faux plugins Capacitor (FAKE_PLUGINS : Filesystem en mémoire, App, Share) : chaque sauvegarde recopiée dans un
// fichier (une écriture par seconde au plus, tout de suite en arrière-plan, jamais à moitié), les parties effacées
// aussi (tout de suite, effacement refait, jamais de retour au démarrage) ; au démarrage, ce qui manque revient des
// fichiers, jamais une partie plus récente écrasée, fichier abîmé ignoré, stockage plein sans rien perdre ;
// « 💾 Sauvegarder ma partie » : 👪 la question pour les adultes, puis la feuille de partage (fait, fermée, raté) ;
// « 📂 » et ses fichiers ; profil illisible, réparé par un fichier ; et le site, qui ne change pas (aucun auditeur,
// aucun plugin, aucune question).
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { installFakeDom, FakeEl } from './helpers/fakeDom.js';

let P; // src/native/platform.js
let S; // src/native/saveFiles.js
let PR; // src/sim/profile.js
let SG; // src/ui/saveGame.js
let GATE; // src/ui/parentGate.js (sa pause d'une minute après 3 erreurs)
let i18n;

const INDEX = 'animaleana.profiles';
const KEY = (id) => `animaleana.profile.${id}`;
const FILE = (dir, key) => `${dir}:parties/${key}.json`;

/** Faux localStorage (clés dans l'ordre, length / key comme le vrai) ; failOn(clé) : stockage plein pour cette clé. */
function fakeStorage(init = {}, { failOn = null } = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      if (failOn?.(k)) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      m.set(k, String(v));
    },
    removeItem: (k) => m.delete(k),
  };
}

/** Faux plugin Filesystem : fichiers en mémoire (« DOSSIER:chemin » → texte), appels notés. */
function fakeFs(init = {}) {
  const files = new Map(Object.entries(init));
  const calls = [];
  const at = (dir, path) => `${dir}:${path}`;
  const fs = {
    files,
    calls,
    failWrite: null, // (chemin) => true : écriture refusée (appareil plein)
    failRename: null,
    async readdir({ path, directory }) {
      calls.push(['readdir', directory, path]);
      const pre = `${at(directory, path)}/`;
      const names = [...files.keys()].filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length)).filter((n) => !n.includes('/'));
      if (!names.length) throw new Error('Directory does not exist');
      return { files: names.map((name) => ({ name, type: 'file', size: files.get(pre + name).length, mtime: 0, uri: `file:///${directory}/${path}/${name}` })) };
    },
    async readFile({ path, directory, encoding }) {
      calls.push(['readFile', directory, path, encoding]);
      if (!files.has(at(directory, path))) throw new Error('File does not exist');
      return { data: files.get(at(directory, path)) };
    },
    async writeFile({ path, data, directory, encoding, recursive }) {
      calls.push(['writeFile', directory, path, encoding, recursive]);
      if (fs.failWrite?.(path)) throw new Error('No space left on device');
      files.set(at(directory, path), data);
      return { uri: `file:///${directory.toLowerCase()}/${encodeURI(path)}` };
    },
    async rename({ from, to, directory, toDirectory }) {
      calls.push(['rename', directory, from, to]);
      if (fs.failRename?.(to, files.has(at(toDirectory ?? directory, to)))) throw new Error('rename refused');
      if (!files.has(at(directory, from))) throw new Error('File does not exist');
      files.set(at(toDirectory ?? directory, to), files.get(at(directory, from)));
      files.delete(at(directory, from));
    },
    async deleteFile({ path, directory }) {
      calls.push(['deleteFile', directory, path]);
      if (!files.delete(at(directory, path))) throw new Error('File does not exist');
    },
  };
  return fs;
}

function fakeApp() {
  const handlers = {};
  return {
    handlers,
    calls: [],
    async addListener(name, fn) {
      this.calls.push(name);
      (handlers[name] ??= []).push(fn);
      return { remove: async () => { handlers[name] = handlers[name].filter((f) => f !== fn); } };
    },
    fire(name, data) { for (const fn of handlers[name] ?? []) fn(data); },
  };
}

function fakeShare(result) {
  const share = {
    calls: [],
    async share(opts) {
      share.calls.push(opts);
      if (result instanceof Error) throw result;
      return result ?? { activityType: 'com.apple.DocumentManagerUICore.SaveToFiles' };
    },
  };
  return share;
}

/** Une enveloppe de fichier, comme l'appli l'écrit. */
const wrapped = (key, value) => JSON.stringify({ v: 1, key, data: value });
const prof = (id, name, updatedAt, extra = {}) => ({ version: 1, id, name, mode: 'sandbox', createdAt: 1000, updatedAt, money: 500, animals: [], ...extra });
const entry = (p, savedAt = p.updatedAt) => ({ id: p.id, name: p.name, mode: p.mode, animals: p.animals.length, savedAt, updatedAt: p.updatedAt });
const tick = () => new Promise((r) => setTimeout(r, 0));
/** Les éléments de ce tag sous root (faux DOM). */
const tagged = (root, tag) => {
  const out = [];
  const walk = (n) => { for (const c of n.children ?? []) { if (c.tagName === tag) out.push(c); walk(c); } };
  walk(root);
  return out;
};

let ls;
let fs;
let app;
let share;

function setup({ native = true, platform = 'ios', storage = {}, files = {}, failOn = null, shareResult } = {}) {
  ls = fakeStorage(storage, { failOn });
  vi.stubGlobal('localStorage', ls);
  fs = fakeFs(files);
  app = fakeApp();
  share = fakeShare(shareResult);
  P.APP.native = native;
  P.APP.platform = platform;
  Object.assign(P.FAKE_PLUGINS, {
    Filesystem: fs,
    App: app,
    Share: share,
    Directory: { Library: 'LIBRARY', Data: 'DATA', Cache: 'CACHE', Documents: 'DOCUMENTS' },
    Encoding: { UTF8: 'utf8' },
  });
}

beforeAll(async () => {
  installFakeDom({ width: 390, height: 844 });
  FakeEl.prototype.click = function click() { this.clicks = (this.clicks ?? 0) + 1; };
  vi.resetModules();
  P = await import('../src/native/platform.js');
  S = await import('../src/native/saveFiles.js');
  PR = await import('../src/sim/profile.js');
  SG = await import('../src/ui/saveGame.js');
  GATE = await import('../src/ui/parentGate.js');
  i18n = await import('../src/i18n.js');
  i18n.setLang('fr');
}, 120000);

afterEach(() => {
  GATE.gatePause.until = 0; // (pas de pause du contrôle parental d'un test à l'autre)
  S.stopMirror();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const k of Object.keys(P.FAKE_PLUGINS)) delete P.FAKE_PLUGINS[k];
  P.APP.native = false;
  P.APP.platform = null;
  i18n.setLang('fr');
});

// ---------------------------------------------------------------- le miroir

describe('📱 chaque partie écrite est recopiée dans un fichier de l\'appli', () => {
  it('iPhone : dans Library, une seconde après la sauvegarde ; la liste et le profil ; jamais de « .tmp » qui reste', async () => {
    setup();
    vi.useFakeTimers();
    expect(await S.restoreSaves()).toEqual({ restored: [], replaced: [], failed: [], index: false });
    const p = PR.createProfile('Léa');
    expect(PR.saveProfile(p)).toBe(true);
    await vi.advanceTimersByTimeAsync(990);
    expect(fs.calls.filter((c) => c[0] === 'writeFile')).toEqual([]); // (pas encore)
    await vi.advanceTimersByTimeAsync(20);
    await S.flushSaves();
    const profFile = JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id))));
    expect(profFile).toEqual({ v: 1, key: KEY(p.id), data: JSON.parse(ls.getItem(KEY(p.id))) });
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', INDEX))).data).toEqual(JSON.parse(ls.getItem(INDEX)));
    expect([...fs.files.keys()].filter((k) => k.endsWith('.tmp'))).toEqual([]);
    // Écrit d'abord à côté (.tmp, dossier créé au besoin), puis renommé à la place : jamais un fichier à moitié écrit.
    const w = fs.calls.find((c) => c[0] === 'writeFile' && c[2].includes(p.id));
    expect(w).toEqual(['writeFile', 'LIBRARY', `parties/${KEY(p.id)}.json.tmp`, 'utf8', true]);
    expect(fs.calls).toContainEqual(['rename', 'LIBRARY', `parties/${KEY(p.id)}.json.tmp`, `parties/${KEY(p.id)}.json`]);
  });

  it('Android : dans les fichiers de l\'appli (Directory.Data)', async () => {
    setup({ platform: 'android' });
    vi.useFakeTimers();
    await S.restoreSaves();
    const p = PR.createProfile('Tom');
    PR.saveProfile(p);
    await vi.advanceTimersByTimeAsync(1000);
    await S.flushSaves();
    expect(fs.files.has(FILE('DATA', KEY(p.id)))).toBe(true);
    expect([...fs.files.keys()].some((k) => k.startsWith('LIBRARY:'))).toBe(false);
  });

  it('plusieurs sauvegardes dans la même seconde : une seule écriture par clé, la dernière version', async () => {
    setup();
    vi.useFakeTimers();
    await S.restoreSaves();
    const p = PR.createProfile('Léa');
    for (let i = 0; i < 5; i++) {
      p.money = 100 + i;
      PR.saveProfile(p);
      await vi.advanceTimersByTimeAsync(150);
    }
    await vi.advanceTimersByTimeAsync(1000);
    await S.flushSaves();
    const writes = fs.calls.filter((c) => c[0] === 'writeFile' && c[2].includes(p.id));
    expect(writes.length).toBeLessThanOrEqual(2); // (une par seconde au plus : 5 sauvegardes en 0,75 s)
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id)))).data.money).toBe(104);
  });

  it('une partie effacée l\'est aussi des fichiers (et son « .tmp ») ; la liste suit', async () => {
    const a = prof('a', 'Léa', 2000);
    const b = prof('b', 'Tom', 3000);
    setup({
      storage: { [INDEX]: JSON.stringify([entry(b), entry(a)]), [KEY('a')]: JSON.stringify(a), [KEY('b')]: JSON.stringify(b) },
      files: {
        [FILE('LIBRARY', INDEX)]: wrapped(INDEX, [entry(b), entry(a)]),
        [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), a),
        [`${FILE('LIBRARY', KEY('a'))}.tmp`]: '{"v":1,"key":"animaleana.profile.a","da', // (coupé)
        [FILE('LIBRARY', KEY('b'))]: wrapped(KEY('b'), b),
      },
    });
    vi.useFakeTimers();
    await S.restoreSaves();
    await S.flushSaves();
    PR.deleteProfile('a');
    await vi.advanceTimersByTimeAsync(1000);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(false);
    expect(fs.files.has(`${FILE('LIBRARY', KEY('a'))}.tmp`)).toBe(false);
    expect(fs.files.has(FILE('LIBRARY', KEY('b')))).toBe(true);
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', INDEX))).data.map((e) => e.id)).toEqual(['b']);
  });

  it('l\'appli passe en arrière-plan (« pause », « appStateChange », page cachée) : écrit tout de suite, puis chaque sauvegarde aussi', async () => {
    setup();
    vi.useFakeTimers();
    const hidden = { state: 'visible', handlers: [] };
    vi.stubGlobal('document', {
      ...globalThis.document,
      get visibilityState() { return hidden.state; },
      addEventListener: (type, fn) => { if (type === 'visibilitychange') hidden.handlers.push(fn); },
      removeEventListener: () => {},
    });
    await S.restoreSaves();
    expect(app.calls).toEqual(expect.arrayContaining(['pause', 'resume', 'appStateChange']));
    const p = PR.createProfile('Léa');
    PR.saveProfile(p);
    app.fire('pause');
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY(p.id)))).toBe(true); // (sans attendre la seconde)
    // Encore en arrière-plan : la sauvegarde que le jeu fait en se cachant part tout de suite.
    p.money = 42;
    PR.saveProfile(p);
    await vi.advanceTimersByTimeAsync(0);
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id)))).data.money).toBe(42);
    // De retour : une seconde d'attente à nouveau.
    app.fire('resume');
    p.money = 43;
    PR.saveProfile(p);
    await vi.advanceTimersByTimeAsync(10);
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id)))).data.money).toBe(42);
    // appStateChange inactive (centre de contrôle, multitâche) : écrit tout de suite.
    app.fire('appStateChange', { isActive: false });
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id)))).data.money).toBe(43);
    app.fire('appStateChange', { isActive: true });
    // Page cachée (visibilitychange) : pareil.
    p.money = 44;
    PR.saveProfile(p);
    hidden.state = 'hidden';
    hidden.handlers.forEach((fn) => fn());
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id)))).data.money).toBe(44);
  });

  it('appareil plein : rien n\'est perdu, on réessaie plus tard (de plus en plus espacé)', async () => {
    setup();
    vi.useFakeTimers();
    await S.restoreSaves();
    fs.failWrite = () => true;
    const p = PR.createProfile('Léa');
    PR.saveProfile(p);
    await vi.advanceTimersByTimeAsync(1000);
    await S.flushSaves();
    expect(fs.files.size).toBe(0);
    fs.failWrite = null;
    await vi.advanceTimersByTimeAsync(S.RETRY_MS);
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id)))).data.name).toBe('Léa');
  });

  it('une écriture ratée ne revient jamais par-dessus une version plus récente déjà écrite', async () => {
    setup();
    vi.useFakeTimers();
    await S.restoreSaves();
    const p = PR.createProfile('Léa');
    let release;
    let fail = true;
    const realWrite = fs.writeFile;
    // La première écriture du profil traîne puis rate (appareil plein un instant) ; les suivantes passent.
    fs.writeFile = async (o) => {
      if (o.path.includes(p.id) && fail) {
        fail = false;
        await new Promise((r) => { release = r; });
        throw new Error('No space left on device');
      }
      return realWrite(o);
    };
    p.money = 1;
    PR.saveProfile(p);
    await vi.advanceTimersByTimeAsync(1000); // (v1 part, et attend)
    p.money = 2;
    PR.saveProfile(p);
    const done = S.flushSaves(); // (v2 attend son tour)
    release();
    await done;
    await vi.advanceTimersByTimeAsync(S.RETRY_MS * 4);
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY(p.id)))).data.money).toBe(2);
  });

  it('le système refuse de renommer par-dessus un fichier : l\'ancien est enlevé, puis le nouveau prend sa place', async () => {
    const a = prof('a', 'Léa', 2000);
    setup({ storage: { [KEY('a')]: JSON.stringify(a) }, files: { [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), prof('a', 'Léa', 1000)) } });
    fs.failRename = (to, exists) => exists;
    await S.restoreSaves();
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('a')))).data.updatedAt).toBe(2000);
    expect(fs.files.has(`${FILE('LIBRARY', KEY('a'))}.tmp`)).toBe(false);
  });

  it('pas une partie (langue, réglages, parties ouvertes, avis en attente) : pas recopiée', async () => {
    setup({ storage: { 'animaleana.lang': 'fr', 'animaleana.open': '{"t":{"id":"a","at":1}}', 'animaleana.feedback.queue': '[]', 'animaleana.quality': 'high' } });
    await S.restoreSaves();
    await S.flushSaves();
    expect(fs.calls.filter((c) => c[0] === 'writeFile')).toEqual([]);
    expect(S.fileOf('animaleana.profile.a/b é')).toBe('animaleana.profile.a_002fb_0020_00e9.json');
    expect(S.keyOfFile(S.fileOf('animaleana.profile.a/b é'))).toBe('animaleana.profile.a/b é');
    expect(PR.isSaveKey('animaleana.profiles')).toBe(true);
    expect(PR.isSaveKey('animaleana.profile.x')).toBe(true);
    expect(PR.isSaveKey('animaleana.profile.')).toBe(false);
    expect(PR.isSaveKey('animaleana.open')).toBe(false);
  });
});

// ---------------------------------------------------------------- au démarrage

describe('📱 au démarrage, les parties reviennent des fichiers', () => {
  it('stockage vidé par le système : la liste et chaque partie reviennent, et se rejouent', async () => {
    const a = prof('a', 'Léa', 2000);
    const b = prof('b', 'Tom', 3000, { backupOf: 'x', backupAt: 3000 });
    setup({
      files: {
        [FILE('LIBRARY', INDEX)]: wrapped(INDEX, [{ ...entry(b), backup: true }, entry(a)]),
        [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), a),
        [FILE('LIBRARY', KEY('b'))]: wrapped(KEY('b'), b),
      },
    });
    const r = await S.restoreSaves();
    expect(r.restored.sort()).toEqual([KEY('a'), KEY('b')]);
    expect(r.replaced).toEqual([]);
    expect(r.index).toBe(true);
    expect(PR.listProfiles().map((e) => [e.id, e.name, e.backup ?? false])).toEqual([['b', 'Tom', true], ['a', 'Léa', false]]);
    expect(PR.loadProfile('a').name).toBe('Léa');
    expect(PR.loadProfile('b').backupOf).toBe('x');
    // Rien à réécrire : les fichiers ont déjà exactement tout.
    await S.flushSaves();
    expect(fs.calls.filter((c) => c[0] === 'writeFile')).toEqual([]);
  });

  it('jamais une partie plus récente écrasée par un fichier plus ancien ; un fichier strictement plus récent la remplace', async () => {
    const aHere = prof('a', 'Léa', 5000, { money: 900 });
    const aFile = prof('a', 'Léa', 4000, { money: 1 });
    const bHere = prof('b', 'Tom', 4000, { money: 2 });
    const bFile = prof('b', 'Tom', 6000, { money: 777 });
    const cHere = prof('c', 'Zoé', 7000, { money: 3 });
    const cFile = prof('c', 'Zoé', 7000, { money: 4 }); // (même date : celle de l'appareil reste)
    setup({
      storage: {
        [INDEX]: JSON.stringify([entry(cHere), entry(aHere), entry(bHere)]),
        [KEY('a')]: JSON.stringify(aHere), [KEY('b')]: JSON.stringify(bHere), [KEY('c')]: JSON.stringify(cHere),
      },
      files: {
        [FILE('LIBRARY', INDEX)]: wrapped(INDEX, [entry(cFile), entry(bFile), entry(aFile)]),
        [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), aFile),
        [FILE('LIBRARY', KEY('b'))]: wrapped(KEY('b'), bFile),
        [FILE('LIBRARY', KEY('c'))]: wrapped(KEY('c'), cFile),
      },
    });
    const r = await S.restoreSaves();
    expect(r.restored).toEqual([]);
    expect(r.replaced).toEqual([KEY('b')]);
    expect(PR.loadProfile('a').money).toBe(900);
    expect(PR.loadProfile('b').money).toBe(777);
    expect(PR.loadProfile('c').money).toBe(3);
    expect(PR.listProfiles().find((e) => e.id === 'b').updatedAt).toBe(6000);
    // Puis les fichiers prennent les parties plus récentes de l'appareil.
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('a')))).data.money).toBe(900);
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('c')))).data.money).toBe(3);
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('b')))).data.money).toBe(777);
  });

  it('fichier abîmé : ignoré (pas d\'erreur, pas effacé) ; les autres parties reviennent quand même', async () => {
    const a = prof('a', 'Léa', 2000);
    setup({
      files: {
        [FILE('LIBRARY', INDEX)]: 'pas du json',
        [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), a),
        [FILE('LIBRARY', KEY('b'))]: '{"v":1,"key":"animaleana.profile.b","data":{"id":"b","na', // (coupé)
        [FILE('LIBRARY', KEY('c'))]: wrapped(KEY('d'), prof('d', 'Mauvaise clé', 1)), // (pas le fichier de cette clé)
        [FILE('LIBRARY', KEY('e'))]: JSON.stringify({ v: 99, key: KEY('e'), data: prof('e', 'Futur', 1) }), // (format inconnu)
        'LIBRARY:parties/notes.txt': 'rien à voir',
      },
    });
    const r = await S.restoreSaves();
    expect(r.restored).toEqual([KEY('a')]);
    expect(PR.listProfiles().map((e) => e.id)).toEqual(['a']); // (liste refaite depuis la partie)
    expect(PR.loadProfile('a').name).toBe('Léa');
    for (const k of ['b', 'c', 'd', 'e']) expect(ls.getItem(KEY(k))).toBeNull();
    await S.flushSaves();
    // Les fichiers abîmés restent là (rien n'est effacé sans raison) ; la liste est réécrite, propre.
    expect(fs.files.get(FILE('LIBRARY', KEY('b')))).toContain('"na');
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', INDEX))).data.map((e) => e.id)).toEqual(['a']);
  });

  it('un « .tmp » complet (dernière écriture pas encore renommée) est la bonne copie', async () => {
    const old = prof('a', 'Léa', 1000, { money: 1 });
    const last = prof('a', 'Léa', 2000, { money: 2 });
    setup({
      files: {
        [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), old),
        [`${FILE('LIBRARY', KEY('a'))}.tmp`]: wrapped(KEY('a'), last),
        [`${FILE('LIBRARY', KEY('b'))}.tmp`]: wrapped(KEY('b'), prof('b', 'Tom', 3000)), // (l'ancien fichier enlevé, pas encore renommé)
      },
    });
    await S.restoreSaves();
    expect(PR.loadProfile('a').money).toBe(2);
    expect(PR.loadProfile('b').name).toBe('Tom');
    expect(PR.listProfiles().map((e) => e.id)).toEqual(['b', 'a']);
  });

  it('seule la liste a disparu : refaite avec les parties qui ont un fichier', async () => {
    const a = prof('a', 'Léa', 2000);
    const b = prof('b', 'Tom', 3000);
    setup({
      storage: { [KEY('a')]: JSON.stringify(a), [KEY('b')]: JSON.stringify(b) },
      files: {
        [FILE('LIBRARY', INDEX)]: wrapped(INDEX, [entry(b), entry(a)]),
        [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), a),
        [FILE('LIBRARY', KEY('b'))]: wrapped(KEY('b'), b),
      },
    });
    const r = await S.restoreSaves();
    expect(r.restored).toEqual([]);
    expect(r.index).toBe(true);
    expect(PR.listProfiles().map((e) => e.id)).toEqual(['b', 'a']);
  });

  it('stockage plein : la partie ne revient pas cette fois, son fichier reste intact, l\'enfant est prévenu', async () => {
    const a = prof('a', 'Léa', 2000);
    const b = prof('b', 'Tom', 3000);
    setup({
      failOn: (k) => k === KEY('b'),
      files: {
        [FILE('LIBRARY', INDEX)]: wrapped(INDEX, [entry(b), entry(a)]),
        [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), a),
        [FILE('LIBRARY', KEY('b'))]: wrapped(KEY('b'), b),
      },
    });
    const toasts = [];
    const r = await S.restoreSaves({ ui: { toast: (m) => toasts.push(m) } });
    expect(r.restored).toEqual([KEY('a')]);
    expect(r.failed).toEqual([KEY('b')]);
    expect(PR.listProfiles().map((e) => e.id)).toEqual(['a']);
    expect(toasts).toEqual([i18n.t('svf_restoreFull')]);
    await S.flushSaves();
    // Le fichier de Tom et la liste complète restent : au prochain lancement, Tom reviendra.
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('b')))).data.name).toBe('Tom');
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', INDEX))).data.map((e) => e.id)).toEqual(['b', 'a']);
    expect(fs.calls.filter((c) => c[0] === 'writeFile')).toEqual([]);
    // Prochain lancement, avec de la place : Tom revient, et la liste l'a de nouveau.
    S.stopMirror();
    vi.stubGlobal('localStorage', fakeStorage(Object.fromEntries(ls.m)));
    ls = globalThis.localStorage;
    const r2 = await S.restoreSaves();
    expect(r2.restored).toEqual([KEY('b')]);
    expect(PR.listProfiles().map((e) => e.id).sort()).toEqual(['a', 'b']);
  });

  it('pas de dossier (premier lancement) : rien ne change, puis le stockage est recopié une fois', async () => {
    const a = prof('a', 'Léa', 2000);
    setup({ storage: { [INDEX]: JSON.stringify([entry(a)]), [KEY('a')]: JSON.stringify(a) } });
    const r = await S.restoreSaves();
    expect(r).toEqual({ restored: [], replaced: [], failed: [], index: false });
    expect(ls.getItem(INDEX)).toBe(JSON.stringify([entry(a)]));
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('a')))).data).toEqual(a);
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', INDEX))).data).toEqual([entry(a)]);
    expect(await S.restoreSaves()).toBe(false); // (une seule fois par lancement)
  });

  it('les fichiers ne répondent pas : l\'écran des profils s\'ouvre quand même, rien n\'est réécrit d\'avance', async () => {
    const a = prof('a', 'Léa', 2000);
    setup({ storage: { [INDEX]: JSON.stringify([entry(a)]), [KEY('a')]: JSON.stringify(a) }, files: { [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), prof('a', 'Léa', 9000)) } });
    fs.readdir = () => new Promise(() => {}); // (jamais de réponse)
    vi.useFakeTimers();
    const p = S.restoreSaves();
    await vi.advanceTimersByTimeAsync(S.READ_TIMEOUT_MS);
    expect(await p).toEqual({ restored: [], replaced: [], failed: [], index: false });
    await S.flushSaves();
    expect(fs.calls.filter((c) => c[0] === 'writeFile')).toEqual([]); // (le fichier, plus récent, n'est pas écrasé)
    // Une partie jouée ensuite est bien recopiée.
    const q = PR.createProfile('Tom');
    PR.saveProfile(q);
    await vi.advanceTimersByTimeAsync(1000);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY(q.id)))).toBe(true);
  });

  it('le site : restoreSaves ne fait rien, aucun auditeur, aucun plugin appelé, saveProfile comme avant', async () => {
    setup({ native: false, platform: null });
    vi.useFakeTimers();
    expect(await S.restoreSaves()).toBe(false);
    const p = PR.createProfile('Léa');
    expect(PR.saveProfile(p)).toBe(true);
    PR.deleteProfile(p.id);
    PR.saveProfile(PR.createProfile('Tom'));
    await vi.advanceTimersByTimeAsync(10000);
    await S.flushSaves();
    expect(fs.calls).toEqual([]);
    expect(app.calls).toEqual([]);
    expect(share.calls).toEqual([]);
    expect(PR.listProfiles().map((e) => e.name)).toEqual(['Tom']);
    expect(ls.getItem(S.GONE_KEY)).toBeNull(); // (rien de noté sur le site)
    expect(await S.shareSaveFile('{}', 'x.json')).toBe('failed');
    expect(fs.calls).toEqual([]);
    // Et un auditeur ajouté puis retiré ne laisse rien derrière lui.
    const seen = [];
    const stop = PR.onSaveWrite((k, v) => seen.push([k, v === null]));
    const q = PR.createProfile('Zoé');
    PR.saveProfile(q);
    PR.deleteProfile(q.id);
    stop();
    PR.saveProfile(q);
    expect(seen).toEqual([[KEY(q.id), false], [INDEX, false], [KEY(q.id), true], [INDEX, false]]);
  });

  it('mergeIntoStorage seul : liste abîmée refaite, rien ajouté sans partie sur l\'appareil', () => {
    const a = prof('a', 'Léa', 2000);
    const store = fakeStorage({ [INDEX]: '{abîmée', [KEY('a')]: JSON.stringify(a) });
    const found = new Map([[KEY('a'), { data: a, raw: JSON.stringify(a) }], [INDEX, { data: [entry(a), { id: 'zz', name: 'Fantôme' }], raw: '' }]]);
    const r = S.mergeIntoStorage(store, found);
    expect(r.index).toBe(true);
    expect(JSON.parse(store.getItem(INDEX)).map((e) => e.id)).toEqual(['a']); // (« zz » n'a de partie nulle part)
    // Rien à remettre : la liste abîmée n'est pas touchée pour rien.
    const store2 = fakeStorage({ [INDEX]: '{abîmée' });
    expect(S.mergeIntoStorage(store2, new Map()).index).toBe(false);
    expect(store2.getItem(INDEX)).toBe('{abîmée');
  });
});

// ---------------------------------------------------------------- une partie effacée

describe('🗑️ une partie effacée ne revient jamais des fichiers', () => {
  const a = prof('a', 'Léa', 2000);
  const b = prof('b', 'Tom', 3000);
  const both = () => ({
    storage: { [INDEX]: JSON.stringify([entry(b), entry(a)]), [KEY('a')]: JSON.stringify(a), [KEY('b')]: JSON.stringify(b) },
    files: {
      [FILE('LIBRARY', INDEX)]: wrapped(INDEX, [entry(b), entry(a)]),
      [FILE('LIBRARY', KEY('a'))]: wrapped(KEY('a'), a),
      [FILE('LIBRARY', KEY('b'))]: wrapped(KEY('b'), b),
    },
  });
  /** L'appli tuée puis relancée : le miroir s'arrête net (rien d'autre n'est écrit), le stockage reste tel quel. */
  async function relaunch() {
    S.stopMirror();
    ls = fakeStorage(Object.fromEntries(ls.m));
    vi.stubGlobal('localStorage', ls);
    return S.restoreSaves();
  }
  const ids = () => PR.listProfiles().map((e) => e.id);
  const fileIds = () => JSON.parse(fs.files.get(FILE('LIBRARY', INDEX))).data.map((e) => e.id);

  it('effacée : son fichier tout de suite (sans attendre la seconde), la liste avec ; puis plus rien de noté', async () => {
    setup(both());
    vi.useFakeTimers();
    await S.restoreSaves();
    await S.flushSaves();
    PR.deleteProfile('a');
    expect(JSON.parse(ls.getItem(S.GONE_KEY))).toEqual([KEY('a')]); // (noté dans le même geste que l'effacement)
    await vi.advanceTimersByTimeAsync(10);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(false);
    expect(fileIds()).toEqual(['b']);
    expect(ls.getItem(S.GONE_KEY)).toBeNull(); // (fichier sûrement effacé : plus rien à retenir)
    expect([...fs.files.keys()].some((k) => k.includes('savesGone'))).toBe(false); // (jamais recopié dans un fichier)
  });

  it('l\'appli tuée juste après l\'effacement, avant toute écriture : au lancement suivant, elle ne revient pas', async () => {
    setup(both());
    vi.useFakeTimers();
    await S.restoreSaves();
    await S.flushSaves();
    PR.deleteProfile('a'); // (et rien d'autre : pas même le délai de 0 ms)
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(true);
    expect(fileIds()).toEqual(['b', 'a']);
    const r = await relaunch();
    expect(r.restored).toEqual([]);
    expect(ids()).toEqual(['b']);
    expect(ls.getItem(KEY('a'))).toBeNull();
    // L'effacement est refait dès le démarrage, et la liste des fichiers suit.
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(false);
    expect(fileIds()).toEqual(['b']);
    expect(ls.getItem(S.GONE_KEY)).toBeNull();
    expect((await relaunch()).restored).toEqual([]);
    expect(ids()).toEqual(['b']);
  });

  it('effacement raté (erreur du système, pas « fichier absent ») : refait plus tard, jusqu\'à ce que le fichier soit parti', async () => {
    setup(both());
    vi.useFakeTimers();
    await S.restoreSaves();
    await S.flushSaves();
    const realDelete = fs.deleteFile;
    let broken = true; // (le « .tmp » absent, lui, n'est pas une erreur)
    fs.deleteFile = async (o) => {
      if (broken && o.path.endsWith(`${KEY('a')}.json`)) throw Object.assign(new Error('\'deleteFile\' failed with: I/O error'), { code: 'OS-PLUG-FILE-0013' });
      return realDelete(o);
    };
    PR.deleteProfile('a');
    await vi.advanceTimersByTimeAsync(10);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(true);
    expect(JSON.parse(ls.getItem(S.GONE_KEY))).toEqual([KEY('a')]); // (toujours notée « effacée »)
    broken = false;
    await vi.advanceTimersByTimeAsync(60000); // (nouvel essai, sans que rien d'autre ne soit sauvegardé)
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(false);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(false);
    expect(ls.getItem(S.GONE_KEY)).toBeNull();
  });

  it('effacement raté jusqu\'à la fermeture de l\'appli : au lancement suivant, elle ne revient pas et son fichier part', async () => {
    setup(both());
    vi.useFakeTimers();
    await S.restoreSaves();
    await S.flushSaves();
    const realDelete = fs.deleteFile;
    fs.deleteFile = async () => { throw new Error('EIO'); };
    PR.deleteProfile('a');
    await vi.advanceTimersByTimeAsync(120000);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(true);
    fs.deleteFile = realDelete;
    const r = await relaunch();
    expect(r.restored).toEqual([]);
    expect(ids()).toEqual(['b']);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(false);
    expect(ls.getItem(S.GONE_KEY)).toBeNull();
  });

  it('une copie de secours effacée (remplacement raté) ne revient pas non plus', async () => {
    setup(both());
    vi.useFakeTimers();
    await S.restoreSaves();
    await S.flushSaves();
    const { deviceStore, keepBackup } = await import('../src/sim/saveStore.js');
    const store = deviceStore();
    const copy = keepBackup(store, PR.loadProfile('a'));
    await vi.advanceTimersByTimeAsync(1000);
    await S.flushSaves();
    expect(fs.files.has(FILE('LIBRARY', KEY(copy.id)))).toBe(true);
    store.remove(copy.id);
    const r = await relaunch(); // (tuée avant l'effacement du fichier)
    expect(r.restored).toEqual([]);
    expect(ids()).toEqual(['b', 'a']);
  });

  it('effacée puis revenue sous la même clé (restaurée d\'un fichier) : une partie comme les autres, qui revient des fichiers', async () => {
    setup(both());
    vi.useFakeTimers();
    await S.restoreSaves();
    await S.flushSaves();
    PR.deleteProfile('a');
    expect(JSON.parse(ls.getItem(S.GONE_KEY))).toEqual([KEY('a')]);
    PR.saveProfile(JSON.parse(JSON.stringify(a)), { touch: false });
    expect(ls.getItem(S.GONE_KEY)).toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    await S.flushSaves();
    expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('a')))).data.name).toBe('Léa');
    // Stockage vidé par le système : elle revient, comme Tom.
    S.stopMirror();
    ls = fakeStorage({});
    vi.stubGlobal('localStorage', ls);
    const r = await S.restoreSaves();
    expect(r.restored.sort()).toEqual([KEY('a'), KEY('b')]);
  });

  it('notée « effacée » mais de nouveau là au démarrage : plus notée, rien n\'est effacé', async () => {
    setup({ ...both(), storage: { ...both().storage, [S.GONE_KEY]: JSON.stringify([KEY('a'), 'pas une clé']) } });
    await S.restoreSaves();
    await S.flushSaves();
    expect(ls.getItem(S.GONE_KEY)).toBeNull();
    expect(fs.files.has(FILE('LIBRARY', KEY('a')))).toBe(true);
    expect(fs.calls.filter((c) => c[0] === 'deleteFile')).toEqual([]);
    expect(ids()).toEqual(['b', 'a']);
  });

  it('mergeIntoStorage : une clé notée « effacée » ne revient pas et n\'est pas remise dans la liste ; les autres, si', () => {
    const store = fakeStorage({ [INDEX]: JSON.stringify([entry(b)]) });
    const found = new Map([
      [INDEX, { data: [entry(b), entry(a)], raw: '' }],
      [KEY('a'), { data: a, raw: JSON.stringify(a) }],
      [KEY('b'), { data: b, raw: JSON.stringify(b) }],
    ]);
    const r = S.mergeIntoStorage(store, found, new Set([KEY('a')]));
    expect(r.restored).toEqual([KEY('b')]);
    expect(store.getItem(KEY('a'))).toBeNull();
    expect(JSON.parse(store.getItem(INDEX)).map((e) => e.id)).toEqual(['b']);
    expect(S.readGone(fakeStorage({ [S.GONE_KEY]: '{abîmé' }))).toEqual(new Set());
  });
});

// ---------------------------------------------------------------- 💾 / 📂 dans l'appli

describe('📱 « 💾 Sauvegarder ma partie » et « 📂 » dans l\'appli', () => {
  /** Une fausse interface : la fenêtre est posée dans la page, hideModal l'enlève. */
  function fakeUi() {
    return {
      game: { running: false },
      shown: [],
      toasts: [],
      modalOpen: false,
      modalQueue: [],
      modal: { contains: () => false },
      showModal(c) { this.box = c; this.shown.push(c); document.body.append(c); },
      hideModal() { this.closed = (this.closed ?? 0) + 1; this.box?.remove(); },
      toast(m) { this.toasts.push(m); },
    };
  }
  const button = (root, text) => tagged(root, 'BUTTON').find((b) => b.textContent.includes(text));
  const click = (el) => el.listeners.click.forEach((fn) => fn({ currentTarget: el }));

  const a = prof('a', 'Léa', 2000);
  const withLea = (opts = {}) => setup({ storage: { [INDEX]: JSON.stringify([entry(a)]), [KEY('a')]: JSON.stringify(a) }, ...opts });

  /** 👪 Le contrôle parental (src/ui/parentGate.js) : la bonne réponse (right) ou une mauvaise, tapée sur le pavé. */
  const gateOpen = (ui) => Boolean(ui.box?.classList?.contains('pg-sheet') && ui.box.isConnected);
  function answerGate(ui, right = true) {
    expect(gateOpen(ui)).toBe(true);
    const [x, y] = ui.box.findAll('pg-question')[0].textContent.match(/\d+/g).map(Number);
    const digits = String(right ? x * y : x * y + 1);
    for (const d of digits) click(tagged(ui.box, 'BUTTON').find((b) => b.getAttribute('data-digit') === d));
    click(ui.box.findAll('pg-ok')[0]);
  }
  /** « 💾 Sauvegarder » dans la fenêtre, puis la question pour les adultes, bien répondue. */
  async function saveThroughGate(ui) {
    click(button(ui.box, 'Sauvegarder'));
    expect(share.calls).toEqual([]); // (pas encore : un adulte d'abord)
    expect(fs.calls).toEqual([]);
    answerGate(ui);
    await tick();
    await tick();
  }

  it('fait : un adulte répond d\'abord, puis fichier écrit dans le cache de l\'appli, feuille de partage du système, « ✅ »', async () => {
    withLea();
    const ui = fakeUi();
    SG.openExport(ui, { ids: ['a'] });
    expect(ui.box.textContent).not.toContain('Télécharger'); // (pas de téléchargement dans l'appli)
    expect(ui.box.findAll('sv-adult')[0].textContent).toBe(i18n.t('svf_askAdult'));
    const sheet = ui.box;
    click(button(ui.box, 'Sauvegarder'));
    // 👪 La fenêtre se ferme le temps de la question (sinon la question attendrait derrière elle).
    expect(sheet.isConnected).toBe(false);
    expect(gateOpen(ui)).toBe(true);
    expect(ui.box.textContent).toContain(i18n.t('par_gateTitle'));
    expect(share.calls).toEqual([]);
    answerGate(ui);
    await tick();
    await tick();
    const w = fs.calls.find((c) => c[0] === 'writeFile');
    expect(w[1]).toBe('CACHE');
    expect(w[2]).toMatch(/^partage\/La ferme à Madichelle - Léa - \d{4}-\d\d-\d\d\.json$/);
    const written = fs.files.get(`CACHE:${w[2]}`);
    expect(JSON.parse(written).profiles.map((p) => p.name)).toEqual(['Léa']);
    expect(share.calls).toHaveLength(1);
    expect(share.calls[0].files).toEqual([`file:///cache/${encodeURI(w[2])}`]);
    expect(share.calls[0].dialogTitle).toBe('Où garder ta partie ?');
    expect(ui.closed).toBe(2); // (la fenêtre, puis la question ; rien d'autre n'est fermé)
    expect(sheet.isConnected).toBe(false);
    expect(ui.toasts).toEqual([i18n.t('sv_shared')]);
  });

  it('👪 mauvaise réponse, ou Annuler : la feuille de partage ne s\'ouvre jamais, la fenêtre revient', async () => {
    withLea();
    const ui = fakeUi();
    SG.openExport(ui, { ids: ['a'] });
    const sheet = ui.box;
    click(button(ui.box, 'Sauvegarder'));
    for (let i = 0; i < 3; i++) answerGate(ui, false); // (trois erreurs : la question le dit, OK la ferme)
    click(button(ui.box, 'OK'));
    await tick();
    await tick();
    GATE.gatePause.until = 0; // (une minute plus tard : la pause qui suit les 3 erreurs est finie)
    expect(share.calls).toEqual([]);
    expect(fs.calls).toEqual([]); // (pas même le fichier dans le cache)
    expect(ui.toasts).toEqual([]);
    expect(ui.box).toBe(sheet); // (la fenêtre « 💾 » revient, on peut recommencer)
    expect(sheet.isConnected).toBe(true);
    expect(ui.box.findAll('warn')).toEqual([]);
    expect(button(ui.box, 'Sauvegarder').disabled).toBe(false);
    // Annuler : pareil.
    click(button(ui.box, 'Sauvegarder'));
    click(button(ui.box, 'Annuler'));
    await tick();
    await tick();
    expect(share.calls).toEqual([]);
    expect(ui.box).toBe(sheet);
    // Puis un adulte : là, oui.
    await saveThroughGate(ui);
    expect(share.calls).toHaveLength(1);
    expect(ui.toasts).toEqual([i18n.t('sv_shared')]);
  });

  it('feuille fermée sans rien choisir : pas une erreur, on reste ici, sans message', async () => {
    withLea({ shareResult: new Error('Share canceled') });
    const ui = fakeUi();
    SG.openExport(ui, { ids: ['a'] });
    const sheet = ui.box;
    await saveThroughGate(ui);
    expect(share.calls).toHaveLength(1);
    expect(ui.toasts).toEqual([]);
    expect(ui.box).toBe(sheet); // (la fenêtre « 💾 » est revenue)
    expect(ui.box.findAll('warn')).toEqual([]);
    expect(button(ui.box, 'Sauvegarder').disabled).toBe(false); // (on peut recommencer)
  });

  it('partage raté : on le dit (pas de « ✅ »), et « Sauvegarder » réessaie (pas de téléchargement)', async () => {
    withLea({ shareResult: new Error('Error sharing item') });
    const ui = fakeUi();
    SG.openExport(ui, { ids: ['a'] });
    await saveThroughGate(ui);
    expect(ui.toasts).toEqual([]);
    expect(ui.box.findAll('warn').map((w) => w.textContent)).toEqual([i18n.t('svf_shareFailed')]);
    expect(button(ui.box, 'Télécharger')).toBeUndefined();
    // L'écriture du fichier ratée (appareil plein) : pareil, sans ouvrir le partage.
    withLea();
    fs.failWrite = () => true;
    const ui2 = fakeUi();
    SG.openExport(ui2, { ids: ['a'] });
    await saveThroughGate(ui2);
    expect(share.calls).toEqual([]);
    expect(ui2.toasts).toEqual([]);
    expect(ui2.box.findAll('warn')).toHaveLength(1);
    // Réessayer (la question encore : chaque envoi est un nouveau départ hors du jeu), cette fois ça marche.
    fs.failWrite = null;
    fs.calls.length = 0;
    await saveThroughGate(ui2);
    expect(ui2.toasts).toEqual([i18n.t('sv_shared')]);
  });

  it('un double tap n\'ouvre ni deux questions ni deux feuilles de partage', async () => {
    withLea();
    let done;
    share.share = (opts) => { share.calls.push(opts); return new Promise((r) => { done = r; }); };
    const ui = fakeUi();
    SG.openExport(ui, { ids: ['a'] });
    const btn = button(ui.box, 'Sauvegarder');
    click(btn);
    click(btn);
    expect(ui.shown.filter((c) => c.classList.contains('pg-sheet'))).toHaveLength(1);
    answerGate(ui);
    await tick();
    await tick();
    expect(share.calls).toHaveLength(1);
    expect(btn.disabled).toBe(true);
    click(btn);
    await tick();
    expect(share.calls).toHaveLength(1);
    expect(ui.shown.filter((c) => c.classList.contains('pg-sheet'))).toHaveLength(1);
    done({});
    await tick();
    expect(ui.toasts).toEqual([i18n.t('sv_shared')]);
  });

  it('Android : l\'aide ne parle pas d\'AirDrop ; iPhone : si', () => {
    withLea({ platform: 'android' });
    const ui = fakeUi();
    SG.openExport(ui, { ids: ['a'] });
    expect(ui.box.findAll('sv-help')[0].textContent).toBe(i18n.t('svf_helpAndroid'));
    expect(ui.box.findAll('sv-help')[0].textContent).not.toContain('AirDrop');
    P.APP.platform = 'ios';
    const ui2 = fakeUi();
    SG.openExport(ui2, { ids: ['a'] });
    expect(ui2.box.findAll('sv-help')[0].textContent).toBe(i18n.t('sv_help'));
  });

  it('le site : le partage du navigateur comme avant, jamais le plugin', async () => {
    withLea({ native: false, platform: null });
    const shared = [];
    vi.stubGlobal('navigator', { share: async (d) => { shared.push(d); }, canShare: () => true });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const ui = fakeUi();
    SG.openExport(ui, { ids: ['a'] });
    expect(button(ui.box, 'Télécharger le fichier à la place')).toBeDefined();
    click(button(ui.box, 'Sauvegarder'));
    await tick();
    expect(shared).toHaveLength(1);
    expect(shared[0].files[0].name).toMatch(/^La ferme à Madichelle - Léa - /);
    expect(share.calls).toEqual([]);
    expect(fs.calls).toEqual([]);
    expect(ui.toasts).toEqual([i18n.t('sv_shared')]);
  });

  it('📂 : Android propose tous les fichiers (contenu vérifié de toute façon) ; iPhone et le site, les .json', () => {
    setup({ platform: 'android' });
    expect(SG.restoreAccept()).toBe('*/*');
    installFakeDom({ width: 390, height: 844 }); // (nouvelle page : le champ est refait)
    SG.pickRestoreFile(fakeUi());
    const input = tagged(document.body, 'INPUT').at(-1);
    expect(input.getAttribute('accept')).toBe('*/*');
    expect(input.clicks).toBe(1);
    P.APP.platform = 'ios';
    expect(SG.restoreAccept()).toBe('.json,application/json');
    P.APP.native = false;
    expect(SG.restoreAccept()).toBe('.json,application/json');
  });

  it('fichier d\'une version plus récente : dans l\'appli, pas de « 🔄 Rechercher une mise à jour » ; sur le site, si', async () => {
    const future = JSON.stringify({ kind: 'animadichelle-save', format: 99, profiles: [] });
    const file = { size: future.length, text: async () => future };
    setup();
    const ui = fakeUi();
    await SG.restoreFromFile(ui, file);
    // (le store de l'appareil seulement : sur Android, Google Play ; jamais l'App Store)
    expect(ui.box.textContent).toContain(i18n.t(P.appPlatform() === 'ios' ? 'app_tooNew_ios' : P.appPlatform() === 'android' ? 'app_tooNew_android' : 'app_tooNew'));
    expect(button(ui.box, 'Rechercher une mise à jour')).toBeUndefined();
    expect(button(ui.box, 'OK').classList.contains('primary')).toBe(true);
    P.APP.native = false;
    const ui2 = fakeUi();
    await SG.restoreFromFile(ui2, file);
    expect(ui2.box.textContent).toContain(i18n.t('sv_err_tooNew'));
    expect(button(ui2.box, 'Rechercher une mise à jour')).toBeDefined();
  });

  it('sous « 💾 / 📂 » : dans l\'appli, l\'astuce pour ramener une partie jouée sur le site ; sur le site, le texte d\'avant', () => {
    setup();
    expect(SG.saveWhy()).toBe(i18n.t('svf_why'));
    expect(SG.saveWhy()).toContain('📂 Restaurer une partie');
    P.APP.native = false;
    expect(SG.saveWhy()).toBe(i18n.t('sv_why'));
  });
});

// ---------------------------------------------------------------- profil illisible

describe('😕 un profil dont la partie ne peut pas être lue', () => {
  beforeEach(() => vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0)));
  let screens;
  let SF; // src/sim/saveFile.js
  let SS; // src/sim/saveStore.js
  beforeAll(async () => {
    screens = await import('../src/ui/screens.js');
    SF = await import('../src/sim/saveFile.js');
    SS = await import('../src/sim/saveStore.js');
  }, 120000);
  const tom = prof('ok', 'Tom', 2000);
  /** Léa est dans la liste, mais sa partie ne se lit plus ; Tom va bien. */
  const brokenLea = (opts = {}) => setup({
    storage: {
      [INDEX]: JSON.stringify([{ id: 'gone', name: 'Léa', mode: 'sandbox', animals: 3, savedAt: 1000 }, entry(tom)]),
      [KEY('gone')]: '{"id":"gone","name":"Lé', // (coupée)
      [KEY('ok')]: JSON.stringify(tom),
    },
    ...opts,
  });
  /** Un fichier « 💾 » avec ces parties. */
  const saveFileOf = (...profiles) => {
    const text = SF.serializeSave(profiles, { appVersion: 'test' });
    return { size: text.length, text: async () => text };
  };
  const labels = (root) => tagged(root, 'BUTTON').map((b) => b.textContent);
  const press = (root, text) => {
    const b = tagged(root, 'BUTTON').find((x) => x.textContent.includes(text));
    b.listeners.click.forEach((fn) => fn({ currentTarget: b }));
  };
  function modalUi() {
    return {
      game: { running: false, start(p) { this.started = [...(this.started ?? []), p.name]; } },
      screen: document.createElement('div'),
      modalOpen: false,
      modalQueue: [],
      modal: { contains: () => false },
      toast() {},
      showModal(c) { this.box = c; document.body.append(c); },
      hideModal() { this.closed = (this.closed ?? 0) + 1; this.box?.remove(); },
      showProfiles() { screens.showProfiles(this); },
    };
  }

  it('le toucher le dit et propose « 📂 Restaurer une partie » (au lieu de ne rien faire)', async () => {
    installFakeDom({ width: 390, height: 844 });
    setup({ native: false, platform: null, storage: { [INDEX]: JSON.stringify([{ id: 'gone', name: 'Léa', mode: 'sandbox', animals: 3 }, entry(prof('ok', 'Tom', 2000))]), [KEY('ok')]: JSON.stringify(prof('ok', 'Tom', 2000)) } });
    vi.stubGlobal('location', { protocol: 'https:', hostname: 'lafermeamadichelle.web.app' });
    const started = [];
    const ui = {
      game: { running: false, start: (p) => started.push(p.name) },
      screen: document.createElement('div'),
      modalOpen: false,
      modalQueue: [],
      modal: { contains: () => false },
      toast() {},
      showModal(c) { this.box = c; document.body.append(c); },
      hideModal() { this.closed = (this.closed ?? 0) + 1; this.box?.remove(); },
    };
    screens.showProfiles(ui);
    const plays = ui.screen.findAll('profile-play');
    expect(plays.map((b) => b.textContent.slice(0, 3))).toEqual(['Léa', 'Tom']);
    plays[1].listeners.click.forEach((fn) => fn({}));
    await vi.waitFor(() => expect(started).toEqual(['Tom'])); // (« La ferme se prépare… » d'abord : src/ui/playProfile.js)
    plays[0].listeners.click.forEach((fn) => fn({}));
    expect(started).toEqual(['Tom']); // (rien ne démarre)
    expect(ui.box.textContent).toContain('La partie de Léa ne s\'ouvre pas');
    expect(ui.box.textContent).toContain(i18n.t('svf_unreadable'));
    const restore = tagged(ui.box, 'BUTTON').find((b) => b.textContent === '📂 Restaurer une partie');
    restore.listeners.click.forEach((fn) => fn({ currentTarget: restore }));
    expect(ui.closed).toBe(1);
    expect(tagged(document.body, 'INPUT').at(-1).clicks).toBe(1); // (le choix du fichier s'ouvre, dans le tap)
    // Le texte sous 💾 / 📂 : celui du site.
    expect(ui.screen.findAll('save-why')[0].textContent).toBe(i18n.t('sv_why'));
  });

  it('toucher Léa, puis 📂 un fichier (même joué ailleurs, avec un autre id) : « 🛠️ Réparer « Léa » », et il ne reste qu\'une Léa, qui s\'ouvre', async () => {
    installFakeDom({ width: 390, height: 844 });
    brokenLea({ native: false, platform: null });
    vi.stubGlobal('location', { protocol: 'https:', hostname: 'lafermeamadichelle.web.app' });
    const ui = modalUi();
    screens.showProfiles(ui);
    ui.screen.findAll('profile-play')[0].listeners.click.forEach((fn) => fn({}));
    press(ui.box, '📂 Restaurer une partie');
    const input = tagged(document.body, 'INPUT').at(-1);
    input.files = [saveFileOf(prof('web1', 'Léa', 1500, { money: 321 }))];
    await input.onchange();
    expect(ui.box.textContent).toContain(i18n.t('svf_brokenHere', { name: 'Léa' }));
    expect(labels(ui.box)).toEqual(['🛠️ Réparer « Léa » avec ce fichier', '➕ Ajouter comme nouveau profil', '🔁 Remplacer un profil existant', 'Annuler']);
    expect(tagged(ui.box, 'BUTTON')[0].classList.contains('primary')).toBe(true); // (le bouton principal)
    press(ui.box, 'Réparer');
    expect(PR.listProfiles().map((e) => [e.id, e.name])).toEqual([['web1', 'Léa'], ['ok', 'Tom']]); // (plus de « Léa (2) »)
    expect(ls.getItem(KEY('gone'))).toBeNull();
    expect(PR.loadProfile('web1').money).toBe(321);
    expect(ui.screen.findAll('profile-play').map((b) => b.textContent.slice(0, 3))).toEqual(['Léa', 'Tom']); // (écran redessiné)
    expect(ui.box.textContent).toContain(i18n.t('svf_repaired', { name: 'Léa' }));
    press(ui.box, 'Jouer avec Léa');
    await vi.waitFor(() => expect(ui.game.started).toEqual(['Léa']));
  });

  for (const native of [false, true]) {
    it(`${native ? '📱 appli' : 'site'} : 📂 un fichier de la même partie (même id) la répare à sa place${native ? ', et le fichier de l\'appli suit' : ''}`, async () => {
      installFakeDom({ width: 390, height: 844 });
      brokenLea({ native, platform: native ? 'ios' : null });
      vi.stubGlobal('location', { protocol: 'https:', hostname: 'lafermeamadichelle.web.app' });
      if (native) await S.restoreSaves();
      const ui = modalUi();
      await SG.restoreFromFile(ui, saveFileOf(prof('gone', 'Léa', 1500, { money: 77 })));
      expect(labels(ui.box)).toEqual(['🛠️ Réparer « Léa » avec ce fichier', '➕ Ajouter comme nouveau profil', '🔁 Remplacer un profil existant', 'Annuler']);
      press(ui.box, 'Réparer');
      expect(PR.listProfiles().map((e) => [e.id, e.name])).toEqual([['gone', 'Léa'], ['ok', 'Tom']]);
      const lea = PR.loadProfile('gone');
      expect(lea.money).toBe(77);
      expect(lea.updatedAt).toBeGreaterThan(1500); // (une restauration voulue : nouvelle date, comme « Remplacer »)
      expect(PR.loadProfile('ok').name).toBe('Tom'); // (Tom n'a pas bougé)
      if (native) {
        await S.flushSaves();
        expect(JSON.parse(fs.files.get(FILE('LIBRARY', KEY('gone')))).data.money).toBe(77);
      }
    });
  }

  it('restoreOverBroken : jamais par-dessus une partie lisible ; ligne absente ; stockage plein : rien ne change ; id déjà pris : celui de la ligne abîmée', () => {
    brokenLea({ native: false, platform: null });
    const store = SS.deviceStore();
    const before = new Map(ls.m);
    expect(SS.restoreOverBroken(store, 'ok', prof('x', 'Zoé', 1))).toEqual({ ok: false, error: 'readable' });
    expect(SS.restoreOverBroken(store, 'nope', prof('x', 'Zoé', 1))).toEqual({ ok: false, error: 'missing' });
    expect(ls.m).toEqual(before);
    // Stockage plein : la ligne abîmée reste telle quelle (rien d'écrit à moitié).
    brokenLea({ native: false, platform: null, failOn: (k) => k === KEY('gone') });
    const before2 = new Map(ls.m);
    expect(SS.restoreOverBroken(SS.deviceStore(), 'gone', prof('gone', 'Léa', 1))).toEqual({ ok: false, error: 'storage' });
    expect(ls.m).toEqual(before2);
    // L'id du fichier est celui de Tom : la partie prend celui de la ligne abîmée, et un prénom libre.
    brokenLea({ native: false, platform: null });
    const r = SS.restoreOverBroken(SS.deviceStore(), 'gone', prof('ok', 'Tom', 5000, { money: 9 }));
    expect(r.ok).toBe(true);
    expect(PR.listProfiles().map((e) => [e.id, e.name])).toEqual([['gone', 'Tom (2)'], ['ok', 'Tom']]);
    expect(PR.loadProfile('ok').money).toBe(500);
    expect(PR.loadProfile('gone').money).toBe(9);
  });
});

// ---------------------------------------------------------------- textes

describe('📝 textes svf_* en français et en anglais', () => {
  it('mêmes clés, rien de vide, les {noms} gardés, pas de français en anglais', async () => {
    const { SAVEFILES_FR, SAVEFILES_EN } = await import('../src/ui/saveFilesTexts.js');
    expect(Object.keys(SAVEFILES_EN).sort()).toEqual(Object.keys(SAVEFILES_FR).sort());
    for (const k of Object.keys(SAVEFILES_FR)) {
      expect(k.startsWith('svf_'), k).toBe(true);
      expect(SAVEFILES_FR[k].trim(), k).not.toBe('');
      expect(SAVEFILES_EN[k].trim(), k).not.toBe('');
      expect(SAVEFILES_EN[k].match(/\{\w+\}/g) ?? [], k).toEqual(SAVEFILES_FR[k].match(/\{\w+\}/g) ?? []);
      expect(SAVEFILES_EN[k], k).not.toMatch(/ partie|Sauvegarder|appli /);
    }
    i18n.setLang('en');
    expect(i18n.t('svf_unreadable_title', { name: 'Tom' })).toBe('Tom\'s game won\'t open');
    expect(i18n.t('svf_why')).toContain('“📂 Restore a game”');
    i18n.setLang('fr');
    expect(i18n.t('svf_why')).toContain('« 📂 Restaurer une partie »');
  });

  it('un seul texte par chose (fusion avec app/storeui) : sous « 💾 / 📂 », svf_why ; « version plus récente », app_tooNew', async () => {
    const { SAVEFILES_FR } = await import('../src/ui/saveFilesTexts.js');
    const { APP_FR, APP_EN } = await import('../src/ui/appTexts.js');
    expect(Object.keys(APP_FR)).not.toContain('app_svWhy');
    expect(Object.keys(APP_EN)).not.toContain('app_svWhy');
    expect(Object.keys(SAVEFILES_FR)).not.toContain('svf_err_tooNew');
    // (la première phrase, la même que celle qu'affichait l'appli)
    expect(i18n.t('svf_why').startsWith('Pour changer d\'appareil : garde ta partie dans un fichier.')).toBe(true);
    // 👪 Le coin des parents le dit : envoyer un fichier de partie passe aussi par la question.
    expect(i18n.t('par_linksGated')).toContain('« 💾 Sauvegarder ma partie »');
  });
});
