#!/usr/bin/env node
// Les captures des fiches App Store et Google Play (store/captures) : la version appli du jeu (`npm run build:native`),
// photographiée dans Chromium à la taille de chaque appareil, puis une phrase posée dans un bandeau en haut. Voir LISEZMOI.md.

import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { equip } from '../../src/sim/gear.js';
import { installerCompteur, installerPartie } from './page.mjs';
import { preparerPartie } from './partie.mjs';

const RACINE = fileURLToPath(new URL('../..', import.meta.url));
const JEU = join(RACINE, 'dist-native');
const ATTENTE = 900_000; // (sans carte graphique, une image peut prendre plus d'une seconde)

// Taille exigée par chaque store (pixels), et l'appareil simulé : écran (points CSS) × densité = la taille exigée.
// bandeau : la hauteur de la phrase, en points CSS ; le jeu occupe le reste de l'écran.
const APPAREILS = {
  iphone: { ecran: [440, 956], densite: 3, bandeau: 144 }, // 1320 × 2868 : iPhone 6,9 pouces
  ipad: { ecran: [1032, 1376], densite: 2, bandeau: 206 }, // 2064 × 2752 : iPad 13 pouces
  android: { ecran: [432, 768], densite: 2.5, bandeau: 114 }, // 1080 × 1920 : téléphone Android
  tablet: { ecran: [800, 1280], densite: 2, bandeau: 192 }, // 1600 × 2560 : tablette Android
};

const PHRASES = {
  fr: ['Ta ferme, tes chevaux', 'Brosse-le comme en vrai', 'Selle-le toi-même', 'Saute de vrais obstacles', 'Examine-le comme un vrai véto', 'Pars en balade au galop'],
  en: ['Your farm, your horses', 'Groom your horse for real', 'Tack up your horse yourself', 'Clear real show jumps', 'Examine your horse like a vet', 'Gallop across the countryside'],
};
const NOMS = ['ferme', 'pansage', 'seller', 'saut', 'veto', 'balade'];
const COULEUR = '#2f5a46'; // (le vert de l'icône et de l'écran de lancement)
const QUALITE_JPG = 85;
const suivi = (m) => { if (process.env.SUIVI) console.log(`    ${new Date().toISOString().slice(11, 19)} ${m}`); };

const { values: options } = parseArgs({
  options: {
    sortie: { type: 'string', default: join(RACINE, 'store/captures') },
    appareils: { type: 'string', default: Object.keys(APPAREILS).join(',') },
    langues: { type: 'string', default: 'fr,en' },
    scenes: { type: 'string', default: '1,2,3,4,5,6' },
    port: { type: 'string', default: '5392' },
    apercu: { type: 'boolean', default: false }, // (densité 1 : bien plus rapide, pour régler une scène ; pas pour les stores)
  },
});

function liste(texte, connus, nom) {
  const choix = texte.split(',').map((s) => s.trim()).filter(Boolean);
  const inconnu = choix.find((c) => !connus.includes(c));
  if (inconnu || !choix.length) throw new Error(`--${nom} : « ${inconnu ?? ''} » inconnu. Choix : ${connus.join(', ')}`);
  return choix;
}

/** Playwright et Chromium : ceux du Mac par défaut (comme capturer.mjs), sinon PLAYWRIGHT_CORE et CHROMIUM. */
function navigateur() {
  const mac = process.platform === 'darwin';
  const paquet = process.env.PLAYWRIGHT_CORE ?? join(homedir(), 'quiz_game/node_modules/playwright-core');
  const executablePath = process.env.CHROMIUM
    ?? join(homedir(), 'Library/Caches/ms-playwright/chromium-1194/chrome-mac/Chromium.app/Contents/MacOS/Chromium');
  for (const chemin of [paquet, executablePath]) if (!existsSync(chemin)) throw new Error(`Introuvable : ${chemin} (voir LISEZMOI.md)`);
  const { chromium } = createRequire(import.meta.url)(paquet);
  // (le Mac dessine avec sa carte graphique ; ailleurs, sans carte graphique, avec SwiftShader : lent mais identique)
  const args = mac ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  return { chromium, executablePath, args: [...args, '--mute-audio'] };
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wasm': 'application/wasm', '.webp': 'image/webp' };

/** Sert dist-native tel quel (l'appli, sans service worker). */
function serveur(port) {
  const srv = createServer((req, res) => {
    const chemin = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    let fichier = join(JEU, chemin || 'index.html');
    if (!fichier.startsWith(JEU)) { res.writeHead(403).end(); return; }
    if (existsSync(fichier) && statSync(fichier).isDirectory()) fichier = join(fichier, 'index.html');
    if (!existsSync(fichier)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
    res.end(readFileSync(fichier));
  });
  return new Promise((ok) => srv.listen(Number(port), '127.0.0.1', () => ok(srv)));
}

/** La partie des captures, sans ce qui viendrait couvrir les scènes : visiteurs de balade, métier proposé. */
function partie() {
  const p = preparerPartie(null, { meteo: 'clear', heure: 10 });
  p.trailGuide = { ...p.trailGuide, nextOfferAt: 1e12 };
  p.careers = { ...p.careers, proposedDay: 1e6 };
  const licol = equip(p, p.animals[4], 'halter'); // (Maya, menée en main dans la scène 01)
  if (!licol.ok) throw new Error(`Licol impossible : ${licol.reason}`);
  return p;
}

// ------------------------------------------------------------------ dans la page

/** Outils posés dans la page une fois la ferme ouverte : figer le temps, placer la caméra, fermer. */
function aides() {
  const { game: g, ui } = globalThis.animaleana;
  const vraiTemps = g.clock.getDelta.bind(g.clock);
  const vraieCamera = g.rig.update.bind(g.rig);
  globalThis.capture = {
    figer() { g.clock.getDelta = () => 0; },
    reprendre() { g.clock.getDelta = vraiTemps; g.rig.update = vraieCamera; },
    /** La caméra à dist m de cible, à l'angle az (rad) de cap, à hauteur h, qui regarde cible (hauteur vise). */
    cadrer({ cible, cap, az, dist, h, vise }) {
      g.rig.update = () => {};
      const a = cap + az;
      g.camera.position.set(cible.x + Math.sin(a) * dist, cible.y + h, cible.z + Math.cos(a) * dist);
      g.camera.lookAt(cible.x, cible.y + vise, cible.z);
    },
    /** Tout ce qui est ouvert se ferme, sans rien appliquer. */
    fermer() {
      document.querySelector('.mg-overlay .mg-close')?.click();
      ui.vetExam?.close?.();
      ui.hideModal();
      ui.closePanel();
    },
    cheval: (i) => g.profile.animals[i],
    entite: (i) => g.allEntities().find((e) => e.data?.id === g.profile.animals[i].id),
  };
}

/** Attend que la page ait dessiné n images de plus. */
async function images(page, n) {
  const fin = await page.evaluate((k) => globalThis.compteurCaptures.total + k, n);
  await page.waitForFunction((k) => globalThis.compteurCaptures.total >= k, fin, { timeout: ATTENTE, polling: 250 });
}

async function fermeOuverte(page) {
  await page.waitForFunction(() => globalThis.animaleana?.game, null, { timeout: ATTENTE });
  await page.locator('.profile-play').first().click({ timeout: ATTENTE });
  await page.waitForFunction(() => {
    const { game, ui } = globalThis.animaleana ?? {};
    if (!game?.running || !ui.screen.hidden || document.querySelector('.warm-cover')?.checkVisibility()) return false;
    return game.allEntities().every((e) => !e.waitingReal);
  }, null, { timeout: ATTENTE, polling: 1000 });
  await page.evaluate(() => globalThis.animaleana.ui.hideModal());
  await page.evaluate(aides);
  // Les petits messages du haut passent vite dans le jeu : sur une image fixe, ils couvriraient la scène. Les noms
  // au-dessus des animaux non plus (ils suivent la caméra du joueur, pas celle de la photo).
  await page.addStyleTag({ content: '#toasts, .animal-label { display: none !important; }' });
  await images(page, 20);
}

/** L'état de la page, pour comprendre une scène qui ne s'ouvre pas. */
const etat = (page) => page.evaluate(() => {
  const { game: g, ui } = globalThis.animaleana;
  return JSON.stringify({ pause: g.paused, fenetre: ui.modalOpen, texte: ui.modal?.textContent?.slice(0, 120), miniJeu: ui.minigameOpen, panneau: !!ui.panel, seance: !!g.activities.session });
});

/** Attend qu'un mini-jeu soit ouvert et dessiné. */
async function miniJeu(page, n = 40) {
  try {
    await page.waitForFunction(() => globalThis.animaleana.ui.minigameOpen, null, { timeout: 120_000, polling: 500 });
  } catch (err) {
    throw new Error(`Le mini-jeu ne s'ouvre pas : ${await etat(page)}`, { cause: err });
  }
  await images(page, n);
}

// Les 6 scènes : chacune prépare l'écran à photographier, la photo est prise ensuite.
const SCENES = [
  // 01 : devant la maison, Alex mène Maya (haflinger) en main ; la photo est prise de face, pendant qu'ils marchent
  async (page) => {
    await page.evaluate(() => {
      const { game: g } = globalThis.animaleana;
      g.player.position.set(0, 0, -5);
      g.player.heading = 0;
      g.rig.yaw = 0;
      g.toggleFollow(globalThis.capture.cheval(4));
      const e = globalThis.capture.entite(4);
      e.position?.set?.(1.2, 0, -5.6);
      e.root.position.set(1.2, 0, -5.6);
    });
    await page.keyboard.down('ArrowUp');
    await images(page, 30);
    await page.evaluate(() => globalThis.capture.figer());
    await page.keyboard.up('ArrowUp');
    await page.evaluate(() => {
      const { game: g } = globalThis.animaleana;
      const p = g.player.position;
      const c = globalThis.capture.entite(4).root.position;
      const h = g.player.heading;
      const cote = (c.x - p.x) * Math.cos(h) - (c.z - p.z) * Math.sin(h); // (le cheval à sa droite ou à sa gauche)
      globalThis.capture.cadrer({ cible: { x: (p.x + c.x) / 2, y: p.y, z: (p.z + c.z) / 2 }, cap: h, az: -Math.sign(cote || 1) * 0.4, dist: 4.8, h: 1.35, vise: 1.0 });
    });
    await images(page, 4);
  },
  // 02 : le pansage de Maya (l'étrille)
  async (page) => {
    await page.evaluate(() => {
      const { ui } = globalThis.animaleana;
      const a = globalThis.capture.cheval(4);
      Object.assign(a.needs, { grooming: 30, hygiene: 40 });
      ui.careWithGame(a, 'brush');
    });
    await miniJeu(page);
  },
  // 03 : seller Onyx (frison) dans son box
  async (page) => {
    // (sans attendre la fin du mini-jeu : evaluate attendrait la promesse jusqu'au bout)
    await page.evaluate(() => { globalThis.animaleana.ui.saddleWithGame(globalThis.capture.cheval(1)); });
    await miniJeu(page);
  },
  // 04 : le saut d'obstacles, en plein saut de l'oxer bleu (n° 2), vu de trois quarts
  async (page) => {
    await page.evaluate(() => {
      const { game: g } = globalThis.animaleana;
      const a = globalThis.capture.cheval(0);
      a.skills.jump = 80; // (le parcours du club : il ne refuse pas)
      const s = g.activities.start('jumping', { animal: a, stage: 2 });
      const elan = s.startJump.bind(s);
      s.startJump = (...args) => { // (un parcours sans faute : sinon « 4 points » s'affiche en haut)
        elan(...args);
        if (s.jump) s.jump.clean = true;
      };
      const saut = s.updateJump.bind(s);
      s.updateJump = (dt) => {
        saut(dt);
        if (s.jump?.counts && s.jump.o.n === 2 && s.jump.t >= 0.42 && !globalThis.capture.enLair) {
          globalThis.capture.enLair = true;
          globalThis.capture.figer();
        }
      };
    });
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => globalThis.capture.enLair, null, { timeout: ATTENTE, polling: 200 });
    await page.keyboard.up('ArrowUp');
    await page.evaluate(() => {
      const { game: g } = globalThis.animaleana;
      globalThis.capture.cadrer({ cible: g.player.root.position, cap: g.player.heading, az: 1.2, dist: 7, h: 1.6, vise: 1.1 });
    });
    await images(page, 4);
  },
  // 05 : l'examen du vétérinaire (Dakota, paint)
  async (page) => {
    await page.evaluate(() => { globalThis.animaleana.ui.openVet(globalThis.capture.cheval(3)); });
    await page.waitForFunction(() => globalThis.animaleana.ui.examView, null, { timeout: ATTENTE });
    await images(page, 30);
    // Trois examens déjà faits (le carnet se remplit), et le stéthoscope en main pour le suivant.
    await page.evaluate(() => {
      const v = globalThis.animaleana.ui.examView;
      for (const m of ['temp', 'eyes', 'gums']) v.stage.o.measure(m, {});
      v.setTool('stetho');
    });
    await images(page, 20);
  },
  // 06 : au galop dans la prairie, le moulin derrière, vu de côté (la vue 🎥 du jeu)
  async (page) => {
    await page.evaluate(() => {
      const { game: g } = globalThis.animaleana;
      g.profile.clock = Math.floor(g.profile.clock / 1440) * 1440 + 10 * 60 + 30;
      g.ride(globalThis.capture.cheval(0));
    });
    await page.waitForFunction(() => globalThis.animaleana.game.player.mount, null, { timeout: ATTENTE });
    await page.evaluate(() => {
      const { game: g } = globalThis.animaleana;
      const a = { x: -22, z: -56 };
      const cap = Math.atan2(16 - a.x, -62 - a.z);
      g.player.position.set(a.x, 0, a.z);
      g.player.heading = cap;
      g.rig.yaw = cap;
      g.rig.sideRide = true;
      g.player.grazeIn = 1e9; // (le cheval gourmand ne s'arrête pas pour brouter pendant la photo)
      g.setRideGait('canter', { isChosen: true });
    });
    await page.keyboard.down('ArrowUp');
    await images(page, 45);
    await page.evaluate(() => globalThis.capture.figer());
    await page.keyboard.up('ArrowUp');
    await images(page, 4);
  },
];

// ------------------------------------------------------------------ bandeau

/** La capture finale : la phrase dans le bandeau vert, la vraie image du jeu dessous. */
async function composer(navig, { appareil, phrase, jeu, fichier }) {
  const { ecran: [w, hauteur], bandeau } = APPAREILS[appareil];
  const densite = options.apercu ? 1 : APPAREILS[appareil].densite;
  const ctx = await navig.newContext({ viewport: { width: w, height: hauteur }, deviceScaleFactor: densite });
  try {
    const page = await ctx.newPage();
    const taille = Math.round(bandeau * (phrase.length > 22 ? 0.27 : 0.32));
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      html, body { margin: 0; width: ${w}px; height: ${hauteur}px; overflow: hidden; background: ${COULEUR}; }
      .phrase { height: ${bandeau}px; display: flex; align-items: center; justify-content: center; padding: 0 ${Math.round(w * 0.07)}px;
        box-sizing: border-box; color: #fff; text-align: center; font: 800 ${taille}px/1.12 Inter, system-ui, -apple-system, 'Segoe UI', sans-serif;
        letter-spacing: -0.01em; text-wrap: balance; }
      img { display: block; width: ${w}px; height: ${hauteur - bandeau}px; }
    </style><div class="phrase">${phrase}</div><img src="data:image/png;base64,${jeu.toString('base64')}">`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: fichier, type: 'jpeg', quality: QUALITE_JPG });
  } finally {
    await ctx.close();
  }
}

// ------------------------------------------------------------------ passes

async function passe(outils, { url, appareil, langue, scenes, sortie }) {
  const { ecran: [w, hauteur], bandeau } = APPAREILS[appareil];
  const densite = options.apercu ? 1 : APPAREILS[appareil].densite;
  const navig = await outils.chromium.launch({ headless: true, executablePath: outils.executablePath, args: outils.args });
  const erreurs = [];
  try {
    const ctx = await navig.newContext({
      viewport: { width: w, height: hauteur - bandeau }, deviceScaleFactor: densite, isMobile: true, hasTouch: true,
      locale: langue === 'fr' ? 'fr-FR' : 'en-US', serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') erreurs.push(`console : ${m.text()}`); });
    page.on('pageerror', (e) => erreurs.push(`page : ${e.message}`));
    await page.addInitScript(installerCompteur);
    await page.addInitScript(installerPartie, { partie: partie(), mois: 6, langue, qualite: 'high' });
    await page.goto(url);
    await fermeOuverte(page);
    for (const n of scenes) {
      const debut = Date.now();
      suivi(`scène ${n} : début ${await etat(page)}`);
      await SCENES[n - 1](page);
      suivi(`scène ${n} : prête`);
      const jeu = await page.screenshot({ type: 'png' });
      const fichier = join(sortie, langue, `${appareil}-0${n}-${NOMS[n - 1]}.jpg`);
      await composer(navig, { appareil, phrase: PHRASES[langue][n - 1], jeu, fichier });
      console.log(`  ${langue}/${appareil}-0${n}-${NOMS[n - 1]}  ${Math.round((Date.now() - debut) / 1000)} s`);
      suivi(`scène ${n} : photo faite`);
      await page.evaluate(() => {
        globalThis.capture.reprendre();
        globalThis.capture.fermer();
        const { game: g } = globalThis.animaleana;
        g.activities.session?.end(true);
        if (g.player.mount) g.dismount();
        for (const a of g.profile.animals) if (a.following) g.toggleFollow(a); // (Maya, menée en main dans la scène 01)
      });
      suivi(`scène ${n} : fermée ${await etat(page)}`);
      await images(page, 10);
      // (une fenêtre arrivée pendant la scène s'ouvre juste après : fermée aussi)
      await page.evaluate(() => { globalThis.capture.fermer(); });
      await images(page, 4);
    }
  } finally {
    await navig.close();
  }
  return erreurs;
}

async function main() {
  if (!existsSync(join(JEU, 'index.html'))) throw new Error('dist-native introuvable : lance d\'abord « npm run build:native »');
  const appareils = liste(options.appareils, Object.keys(APPAREILS), 'appareils');
  const langues = liste(options.langues, Object.keys(PHRASES), 'langues');
  const scenes = liste(options.scenes, ['1', '2', '3', '4', '5', '6'], 'scenes').map(Number);
  const sortie = resolve(options.sortie);
  for (const l of langues) mkdirSync(join(sortie, l), { recursive: true });
  const outils = navigateur();
  const srv = await serveur(options.port);
  let ratees = 0;
  try {
    for (const langue of langues) {
      for (const appareil of appareils) {
        console.log(`${langue} / ${appareil}`);
        try {
          const erreurs = await passe(outils, { url: `http://127.0.0.1:${options.port}/index.html`, appareil, langue, scenes, sortie });
          for (const e of new Set(erreurs)) console.warn(`  ERREUR ${e}`);
        } catch (err) {
          ratees += 1;
          console.error(err);
        }
      }
    }
  } finally {
    srv.close();
  }
  process.exitCode = ratees ? 1 : 0;
}

await main();
