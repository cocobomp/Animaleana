// Le jeu installé (tools/build/offline.mjs, sw.template.js) : il s'ouvre sans attendre le réseau, ses nouvelles versions se
// préparent sans tout retélécharger, et les pages de connexion Firebase (/__/auth/…) ne sont jamais interceptées.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import viteConfig from '../vite.config.js';
import { gameFiles, hashOf, mainScriptOf, workerSource } from '../tools/build/offline.mjs';
import { startScreenFirst } from '../tools/build/start-screen.mjs';
import { fakeCaches, fakeServer, gameWindow, siteFiles, startWorker } from './helpers/fakeWorker.js';

const V1 = siteFiles('index-un.js');
const V2 = siteFiles('index-deux.js', { 'sounds/moo.mp3': 'meuh, en mieux' });
const nameOf = (files) => `animaleana-${workerSource(files).match(/const VERSION = "([^"]+)"/)[1]}`;

/** Une version installée et en service : { caches, server, worker }. */
async function installed(files = V1, options = {}) {
  const caches = options.caches ?? fakeCaches();
  const server = fakeServer(files);
  const worker = startWorker({ files, caches, server, ...options });
  await worker.install();
  await worker.activate();
  server.asked.length = 0;
  return { caches, server, worker };
}

describe('les deux builds', () => {
  it('le site a le service worker et la version à emporter ; l\'appli des stores, ni l\'un ni l\'autre', () => {
    const names = (c) => c.plugins.map((p) => p.name);
    const site = viteConfig({ mode: 'production', command: 'build' });
    expect(names(site)).toEqual(expect.arrayContaining(['animaleana-offline', 'animaleana-portable']));
    const app = viteConfig({ mode: 'native', command: 'build' });
    expect(names(app)).not.toContain('animaleana-offline');
    expect(names(app)).not.toContain('animaleana-portable');
    expect(app.build.outDir).toBe('dist-native');
    expect(app.define.__NATIVE__).toBe('true');
    expect(site.define.__NATIVE__).toBe('false');
  });

  it('la feuille de style du jeu passe après l\'écran de lancement, qui s\'affiche sans l\'attendre', () => {
    const link = '<link rel="stylesheet" crossorigin href="./assets/index-x.css">';
    const html = `<head>\n    ${link}\n</head><body><div id="start"></div><!-- styles du jeu --></body>`;
    const out = startScreenFirst().transformIndexHtml.handler(html);
    expect(out.indexOf(link)).toBeGreaterThan(out.indexOf('id="start"'));
    expect(out.split(link).length).toBe(2);
  });
});

describe('la liste des fichiers', () => {
  it('tout ce qu\'il faut pour jouer, rien d\'autre ; la même liste donne la même version', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jeu-'));
    try {
      for (const f of ['models', 'sounds', 'assets']) mkdirSync(join(dir, f));
      const kept = ['index.html', 'icon.svg', 'privacy.html', 'models/cow.glb', 'sounds/moo.mp3', 'assets/index-a.js'];
      for (const f of [...kept, 'models/LICENSES', 'ferme-madichelle.html', 'apercu.jpg']) writeFileSync(join(dir, f), f);
      expect(gameFiles(dir).sort()).toEqual(kept.sort());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(workerSource(V1)).toBe(workerSource(V1));
    expect(nameOf(V1)).not.toBe(nameOf(V2));
    expect(mainScriptOf(V1[0][1])).toBe('assets/index-un.js');
    expect(workerSource(V1)).toContain(hashOf('meuh'));
  });
});

describe('ouvrir le jeu', () => {
  it('la page et son script viennent du même cache, sans rien demander au réseau', async () => {
    const { server, worker } = await installed();
    server.files = new Map(V2); // (une autre version vient d'être mise en ligne)
    for (const url of ['/', '/index.html', '/?depuis=ami']) {
      expect(await (await worker.answer(url, 'navigate')).text(), url).toContain('index-un.js');
    }
    expect(await (await worker.answer('/assets/index-un.js')).text()).toBe('code de index-un.js');
    expect(server.asked).toEqual([]);
  });

  it('un script introuvable reste une erreur : jamais la page à sa place (l\'écran restait bleu)', async () => {
    const { server, worker } = await installed();
    expect((await worker.answer('/assets/index-autre.js')).status).toBe(404);
    server.isOnline = false;
    await expect((async () => (await worker.answer('/assets/index-autre.js')).text())()).rejects.toThrow('Failed to fetch');
  });

  it('une autre page : le réseau d\'abord ; sans réseau, celle qui est gardée, sinon le jeu', async () => {
    const { server, worker } = await installed();
    server.files.set('confidentialite.html', 'LA POLITIQUE, À JOUR');
    expect(await (await worker.answer('/confidentialite.html', 'navigate')).text()).toBe('LA POLITIQUE, À JOUR');
    server.isOnline = false;
    expect(await (await worker.answer('/confidentialite.html', 'navigate')).text()).toBe('LA POLITIQUE');
    expect(await (await worker.answer('/ferme-madichelle.html', 'navigate')).text()).toContain('id="app"');
  });

  it('la connexion Firebase (/__/auth/…) et les autres adresses : jamais interceptées', async () => {
    const { worker } = await installed();
    for (const [url, mode] of [['/__/auth/iframe?apiKey=A&v=12', 'navigate'], ['/__/auth/handler?apiKey=A', 'navigate'], ['/__/auth/iframe.js'],
      ['https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel?VER=8', 'cors'], ['https://www.gstatic.com/firebasejs/x.js'],
      ['https://accounts.google.com/o/oauth2/auth', 'navigate']]) {
      expect(await worker.answer(url, mode), url).toBeNull();
    }
  });
});

describe('préparer une nouvelle version', () => {
  it('seuls les fichiers qui ont changé sont téléchargés', async () => {
    const { caches } = await installed(V1);
    const server = fakeServer(V2);
    await startWorker({ files: V2, caches, server }).install();
    expect(server.asked.sort()).toEqual(['/assets/index-deux.js', '/index.html', '/sounds/moo.mp3']);
    expect(caches.paths(nameOf(V2)).sort()).toEqual(V2.map(([path]) => `/${path}`).sort());
    expect(await (await (await caches.open(nameOf(V2))).match('./models/cow.glb')).text()).toBe('vache');
  });

  it('un téléchargement coupé reprend où il en était, et la page n\'est gardée qu\'à la fin', async () => {
    const caches = fakeCaches();
    const server = fakeServer(V1.filter(([path]) => path !== 'sounds/moo.mp3'));
    await expect(startWorker({ files: V1, caches, server }).install()).rejects.toThrow('sounds/moo.mp3');
    await new Promise((resolve) => { setTimeout(resolve, 5); }); // (les autres téléchargements en route finissent)
    expect(caches.paths(nameOf(V1))).not.toContain('/index.html');
    expect(server.asked.filter((path) => path === '/sounds/moo.mp3').length).toBe(3); // (essayé trois fois)
    const later = fakeServer(V1);
    await startWorker({ files: V1, caches, server: later }).install();
    expect(later.asked.sort()).toEqual(['/index.html', '/sounds/moo.mp3']);
  });

  it('une autre version mise en ligne pendant ce temps, ou un fichier encore périmé : elle n\'est pas d\'un seul morceau, on attend', async () => {
    for (const other of ['index.html', 'sounds/moo.mp3']) {
      const caches = fakeCaches();
      const server = fakeServer([...V1.filter(([path]) => path !== other), V2.find(([path]) => path === other)]);
      await expect(startWorker({ files: V1, caches, server }).install()).rejects.toThrow('autre version');
      expect(caches.paths(nameOf(V1))).not.toContain('/index.html');
    }
  });

  it('elle attend que la page la laisse prendre la main, et dit quelle version elle est', async () => {
    const { caches } = await installed(V1);
    const worker = startWorker({ files: V2, caches, server: fakeServer(V2) });
    await worker.install();
    expect(worker.calls.skipWaiting).toBe(0);
    const answers = [];
    worker.say('version', [{ postMessage: (version) => answers.push(version) }]);
    expect(answers).toEqual(['./assets/index-deux.js']);
    worker.say('skip-waiting');
    expect(worker.calls.skipWaiting).toBe(1);
  });

  it('en prenant la main, elle efface les anciennes, mais rien des autres jeux de la même adresse', async () => {
    const { caches } = await installed(V1);
    await (await caches.open('un-autre-projet')).put('./x', new Response('x'));
    await installed(V2, { caches });
    expect((await caches.keys()).sort()).toEqual([nameOf(V2), 'un-autre-projet'].sort());
  });

  it('une autre fenêtre joue encore avec l\'ancienne : ses fichiers restent là pour elle', async () => {
    const { caches } = await installed(V1);
    const { server, worker } = await installed(V2, { caches, windows: [gameWindow(), gameWindow('/?depuis=ami')] });
    expect(await (await worker.answer('/assets/index-un.js')).text()).toBe('code de index-un.js');
    expect(await (await worker.answer('/sounds/moo.mp3')).text()).toBe('meuh, en mieux');
    expect(server.asked).toEqual([]);
  });

  it('la page cachée de la connexion Google et un autre site de la même adresse ne sont pas des fenêtres du jeu', async () => {
    const { caches } = await installed(V1);
    await installed(V2, { caches, windows: [gameWindow(), gameWindow('/__/auth/iframe', 'nested')] });
    expect(await caches.keys()).toEqual([nameOf(V2)]);
  });

  it('une version plus récente se prépare déjà : en prenant la main, celle-ci n\'y touche pas', async () => {
    for (const registration of [{ installing: {} }, { waiting: {} }]) {
      const { caches } = await installed(V1);
      const { worker } = await installed(V2, { caches, registration });
      expect((await caches.keys()).sort()).toEqual([nameOf(V1), nameOf(V2)].sort());
      await worker.sweep();
      expect(await caches.keys()).toHaveLength(2);
    }
  });

  it('en service sans être passée par « activate » (iPhone) : la page lui demande le ménage', async () => {
    const { caches } = await installed(V1);
    const worker = startWorker({ files: V2, caches, server: fakeServer(V2) });
    await worker.install();
    await worker.sweep();
    expect(await caches.keys()).toEqual([nameOf(V2)]);
  });
});

describe('un cache qui manque de place, ou vidé', () => {
  it('pas la place pour deux versions : la nouvelle prend la main, efface l\'ancienne, puis se remplit', async () => {
    const caches = fakeCaches({ room: V1.length + 2 });
    await installed(V1, { caches });
    const { server, worker } = await installed(V2, { caches });
    expect(await caches.keys()).toEqual([]);
    expect(await (await worker.answer('/', 'navigate')).text()).toContain('index-deux.js'); // (du réseau)
    await worker.settled();
    expect(caches.paths(nameOf(V2)).sort()).toEqual(V2.map(([path]) => `/${path}`).sort());
    server.isOnline = false;
    expect(await (await worker.answer('/', 'navigate')).text()).toContain('index-deux.js');
  });

  it('vidé : le jeu vient du réseau, et le cache se refait derrière, une seule fois', async () => {
    const { caches, server, worker } = await installed();
    await caches.delete(nameOf(V1));
    await Promise.all([worker.answer('/', 'navigate'), worker.answer('/', 'navigate')]);
    await worker.settled();
    expect(server.asked.filter((path) => path === '/models/cow.glb')).toHaveLength(1);
    server.isOnline = false;
    expect(await (await worker.answer('/', 'navigate')).text()).toContain('index-un.js');
  });
});
