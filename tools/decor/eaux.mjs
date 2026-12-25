// Les photos des alentours de chaque bassin (src/game/waterPhotos.js), prises dans le jeu lui-même :
//   node tools/decor/eaux.mjs [--sortie public/textures] [--url http://localhost:5173/] [--seulement cour,lavoir]
// Chaque lieu est ouvert deux fois (l'été, puis l'hiver), à midi par beau temps ; on photographie depuis le milieu de l'eau,
// sans bêtes, ni personne, ni herbe, ni ciel. Écrit eau-<nom>.webp et eau-<nom>-hiver.webp (256 × 256, ronds). À relancer
// quand le décor, la courbe des couleurs ou la brume changent. Il lui faut ImageMagick, playwright-core et un Chromium (voir
// tools/captures/LISEZMOI.md).
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { createServer } from 'vite';

import { photoFile, WATER_PHOTOS } from '../../src/game/waterPhotos.js';
import { installerCompteur, installerPartie } from '../captures/page.mjs';
import { preparerPartie } from '../captures/partie.mjs';

const RACINE = fileURLToPath(new URL('../..', import.meta.url));
const { values: options } = parseArgs({
  options: {
    sortie: { type: 'string', default: join(RACINE, 'public/textures') },
    url: { type: 'string' },
    seulement: { type: 'string', default: Object.keys(WATER_PHOTOS).join(',') },
  },
});
const LIEUX = { maison: ['cour', 'paddock', 'lavoir'], ville: ['fontaine'], japon: ['rizieres'] };
const SAISONS = { summer: 6, winter: 0 }; // (le mois)
const HEURE = 12;
const ECRAN = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }; // (fin : l'anticrénelage est en route, les rameaux nus sont justes)
const PRISE = { taille: 256, face: 640, finesse: 3 };
// (m : rien de plus proche. La pompe et la colonne de la fontaine cacheraient tout ; une ferme au bord des rizières s'y verrait
// à la mauvaise place)
const PRES = { lavoir: 0.6, rizieres: 45, autres: 1.5 };
const QUALITE = 74;
const COTE_PAGE = '/tools/decor/eaux-page.mjs';
const PORT = 5392;
const DUREE_MAX = 240_000;

const chemins = {
  paquet: process.env.PLAYWRIGHT_CORE ?? join(homedir(), 'quiz_game/node_modules/playwright-core'),
  chromium: process.env.CHROMIUM ?? join(homedir(), 'Library/Caches/ms-playwright/chromium-1194/chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
};

/** Ouvre la partie d'essai dans un navigateur sans fenêtre, à la bonne saison. */
async function ouvrir(navigateur, url, mois) {
  const page = await navigateur.newPage({ ...ECRAN, locale: 'fr-CH' });
  await page.addInitScript(installerCompteur);
  await page.addInitScript(installerPartie, { mois, langue: 'fr', qualite: 'low', partie: preparerPartie(null, { meteo: 'clear', heure: HEURE }) });
  await page.goto(url);
  await page.locator('.profile-play').first().click({ timeout: 90_000 });
  await page.waitForFunction(() => {
    const { game, ui } = globalThis.animaleana ?? {};
    return game?.running && ui.screen.hidden && !document.querySelector('.warm-cover')?.checkVisibility();
  }, null, { timeout: 90_000 });
  return page;
}

async function attendre(page, images) {
  const but = await page.evaluate((n) => globalThis.compteurCaptures.total + n, images);
  await page.waitForFunction((n) => globalThis.compteurCaptures.total >= n, but, { timeout: 60_000 });
}

/** Va dans un lieu ; toute la qualité, quelle que soit la charge de cette machine. */
async function aller(page, lieu) {
  await page.evaluate(async (id) => {
    const { game } = globalThis.animaleana;
    if (id === 'ville') game.goToTown([]);
    else if (id !== game.profile.place) {
      game.profile.place = id;
      game.loadPlace(id);
    }
    game.weather = 'clear';
    Object.assign(game.world.detail, { isAuto: false, level: 3 });
    game.world.matchDetail();
  }, lieu);
  await attendre(page, 90);
}

/** Appelle une fonction de eaux-page.mjs dans la page. */
const dansLaPage = (page, nom, demande) => page.evaluate(async ([fichier, n, d]) => (await import(fichier))[n](d), [COTE_PAGE, nom, demande]);

async function photographier(page, nom, saison) {
  const { [nom]: milieu } = await dansLaPage(page, 'trouverEaux');
  if (!milieu) throw new Error(`Aucune eau « ${nom} » dans ce lieu`);
  await dansLaPage(page, 'approcher', milieu);
  await attendre(page, 60);
  const oeil = [milieu[0], milieu[1] + WATER_PHOTOS[nom].up, milieu[2]];
  const pixels = Buffer.from(await dansLaPage(page, 'photoRonde', { oeil, ...PRISE, pres: PRES[nom] ?? PRES.autres }), 'base64');
  const fichier = join(resolve(options.sortie), photoFile(nom, saison));
  const taille = `${PRISE.taille}x${PRISE.taille}`;
  const webp = ['exact=true', 'alpha-quality=70', 'method=6'].flatMap((r) => ['-define', `webp:${r}`]);
  execFileSync('magick', ['-size', taille, '-depth', '8', 'rgba:-', '-quality', `${QUALITE}`, ...webp, fichier], { input: pixels });
  console.log(`${fichier} : ${(statSync(fichier).size / 1024).toFixed(1)} Ko`);
}

async function main() {
  const voulus = options.seulement.split(',');
  const serveur = options.url ? null : await createServer({ root: RACINE, configFile: join(RACINE, 'vite.config.js'), logLevel: 'warn', server: { port: PORT, strictPort: true, hmr: false, watch: null } });
  await serveur?.listen();
  const { chromium } = createRequire(import.meta.url)(chemins.paquet);
  try {
    for (const [saison, mois] of Object.entries(SAISONS)) {
      const navigateur = await chromium.launch({ headless: true, executablePath: chemins.chromium, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
      const minuterie = setTimeout(() => navigateur.close(), DUREE_MAX);
      try {
        const page = await ouvrir(navigateur, options.url ?? `http://localhost:${PORT}/`, mois);
        for (const [lieu, noms] of Object.entries(LIEUX)) {
          const ici = noms.filter((n) => voulus.includes(n) && (saison === 'summer' || WATER_PHOTOS[n].hasWinter));
          if (ici.length) await aller(page, lieu);
          for (const nom of ici) await photographier(page, nom, saison);
        }
      } finally {
        clearTimeout(minuterie);
        await navigateur.close();
      }
    }
  } finally {
    await serveur?.close();
  }
}

await main();
