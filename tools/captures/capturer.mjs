#!/usr/bin/env node
// Captures du jeu, sans fenêtre (Chromium headless). Voir LISEZMOI.md.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { createServer } from 'vite';

import { installerCompteur, installerPartie } from './page.mjs';
import { preparerPartie } from './partie.mjs';
import { GROUPES } from './scenes.mjs';

const RACINE = fileURLToPath(new URL('../..', import.meta.url));
const MOIS = { printemps: 3, ete: 6, automne: 9, hiver: 0 };
const METEOS = { soleil: 'clear', nuages: 'cloudy', pluie: 'rain', orage: 'storm', neige: 'snow' };
const FORMATS = {
  ordinateur: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const ESSAIS = 2;
const DUREE_MAX = 240_000; // le navigateur headless peut se déconnecter après 4 à 6 minutes
const QUALITE_JPG = 88;

const { values: options } = parseArgs({
  options: {
    sortie: { type: 'string', default: 'captures' },
    port: { type: 'string', default: '5391' },
    url: { type: 'string' },
    groupes: { type: 'string', default: Object.keys(GROUPES).join(',') },
    formats: { type: 'string', default: Object.keys(FORMATS).join(',') },
    saison: { type: 'string', default: 'ete' },
    meteo: { type: 'string', default: 'soleil' },
    heure: { type: 'string', default: '10' },
    langue: { type: 'string', default: 'fr' },
    qualite: { type: 'string' },
  },
});

/** Lit une liste « a,b » et refuse tout nom inconnu. */
function choisir(texte, connus, nom) {
  const choix = texte.split(',').map((s) => s.trim()).filter(Boolean);
  const inconnu = choix.find((c) => !Object.hasOwn(connus, c));
  if (inconnu || !choix.length) throw new Error(`--${nom} : « ${inconnu ?? ''} » inconnu. Choix : ${Object.keys(connus).join(', ')}`);
  return choix;
}

function trouverNavigateur() {
  const paquet = process.env.PLAYWRIGHT_CORE ?? join(homedir(), 'quiz_game/node_modules/playwright-core');
  const executablePath = process.env.CHROMIUM
    ?? join(homedir(), 'Library/Caches/ms-playwright/chromium-1194/chrome-mac/Chromium.app/Contents/MacOS/Chromium');
  for (const chemin of [paquet, executablePath]) if (!existsSync(chemin)) throw new Error(`Introuvable : ${chemin} (voir LISEZMOI.md)`);
  const { chromium } = createRequire(import.meta.url)(paquet);
  return { chromium, executablePath };
}

/** Un groupe de scènes dans un navigateur à lui, toujours refermé. */
async function passe({ chromium, executablePath }, { url, format, groupe, partie, reglages, sortie, garderPartie }) {
  const navigateur = await chromium.launch({ headless: true, executablePath, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const minuterie = setTimeout(() => navigateur.close(), DUREE_MAX);
  const mesures = {};
  const erreurs = [];
  try {
    const contexte = await navigateur.newContext({ ...FORMATS[format], locale: 'fr-CH', serviceWorkers: 'block' });
    const page = await contexte.newPage();
    page.on('console', (m) => { if (m.type() === 'error') erreurs.push(`console : ${m.text()}`); });
    page.on('pageerror', (e) => erreurs.push(`page : ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 400) erreurs.push(`${r.status()} : ${r.url()}`); });
    await page.addInitScript(installerCompteur);
    await page.addInitScript(installerPartie, { ...reglages, partie });
    await page.goto(url);
    const capture = async (nom) => {
      mesures[nom] = await page.evaluate(() => globalThis.compteurCaptures.lire());
      await page.screenshot({ path: join(sortie, `${format}-${nom}.jpg`), type: 'jpeg', quality: QUALITE_JPG });
      console.log(`  ${format}-${nom}  ${mesures[nom].triangles} triangles, ${mesures[nom].appels} appels, ${mesures[nom].imagesParSeconde} i/s`);
    };
    await GROUPES[groupe]({ page, capture, garderPartie });
  } finally {
    clearTimeout(minuterie);
    await navigateur.close();
  }
  return { mesures, erreurs };
}

/** Recommence une fois si le navigateur s'est déconnecté en route. */
async function passeAvecReprise(outils, demande) {
  for (let essai = 1; ; essai += 1) {
    try {
      return await passe(outils, demande);
    } catch (err) {
      if (essai >= ESSAIS) throw new Error(`Passe ${demande.format}/${demande.groupe} ratée`, { cause: err });
      console.warn(`  reprise de ${demande.format}/${demande.groupe} : ${err.message.split('\n')[0]}`);
    }
  }
}

async function main() {
  const groupes = choisir(options.groupes, GROUPES, 'groupes');
  const formats = choisir(options.formats, FORMATS, 'formats');
  const [saison] = choisir(options.saison, MOIS, 'saison');
  const [meteo] = choisir(options.meteo, METEOS, 'meteo');
  const heure = Number(options.heure);
  if (!(heure >= 0 && heure < 24)) throw new Error('--heure : un nombre de 0 à 23');
  const sortie = resolve(options.sortie);
  mkdirSync(sortie, { recursive: true });
  const outils = trouverNavigateur();
  const reglages = { mois: MOIS[saison], langue: options.langue, qualite: options.qualite };
  // Serveur du jeu sans rechargement à chaud : un fichier modifié pendant la passe ne relance pas la page.
  const serveur = options.url ? null : await createServer({
    root: RACINE, configFile: join(RACINE, 'vite.config.js'), logLevel: 'warn',
    server: { port: Number(options.port), strictPort: true, host: '127.0.0.1', hmr: false, watch: null },
  });
  const fichier = join(sortie, 'mesures.json');
  const resultat = existsSync(fichier) ? JSON.parse(readFileSync(fichier, 'utf8')) : {};
  let creee = null; // la partie créée par l'interface (groupe accueil) sert aux groupes suivants
  let ratees = 0;
  try {
    await serveur?.listen();
    const url = options.url ?? `http://127.0.0.1:${options.port}/`;
    for (const format of formats) {
      for (const groupe of groupes) {
        console.log(`${format} / ${groupe}`);
        const partie = groupe === 'accueil' ? null : preparerPartie(creee, { meteo: METEOS[meteo], heure });
        try {
          const r = await passeAvecReprise(outils, { url, format, groupe, partie, reglages, sortie, garderPartie: (p) => { creee = p; } });
          resultat[`${format}/${groupe}`] = { saison, meteo, heure, ...r };
          for (const e of new Set(r.erreurs)) console.warn(`  ERREUR ${e}`);
        } catch (err) {
          ratees += 1;
          console.error(err);
        }
        writeFileSync(fichier, `${JSON.stringify(resultat, null, 2)}\n`);
      }
    }
  } finally {
    await serveur?.close();
  }
  process.exitCode = ratees ? 1 : 0;
}

await main();
