// La page d'assistance (public/assistance.html, en anglais public/support.html) : l'« URL d'assistance » de l'App Store et
// le « site Web » de Google Play. Elle doit rester juste par rapport au jeu : les boutons qu'elle cite existent, l'adresse
// est celle du jeu, les appareils sont ceux des projets Xcode et Android.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTACT_EMAIL } from '../src/native/contact.js';
import { ROOT_FILES } from '../tools/build/offline.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const fr = read('public/assistance.html');
const en = read('public/support.html');
const PAGES = [['assistance.html', fr], ['support.html', en]];

const withoutComments = (html) => html.replace(/<!--[\s\S]*?-->/g, '');
const visible = (html) => withoutComments(html).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const count = (s, x) => s.split(x).length - 1;

// Tous les textes du jeu (src/), tels qu'un joueur les lit : les \' des chaînes redeviennent des apostrophes.
function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    if (f.isDirectory()) return sources(path);
    return /\.js$/.test(f.name) ? [readFileSync(path, 'utf8')] : [];
  });
}
const CODE = sources(new URL('../src', import.meta.url).pathname) // (sans les commentaires : un libellé doit être un vrai texte)
  .map((js) => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')).join('\n');
const unescape = (str) => str.replaceAll('\\\'', '\'').replaceAll('’', '\'');
const GAME_TEXT = unescape(CODE);
/** Chaque chaîne entière du jeu, sans son emoji du début : « On », « OK », « Menu » doivent être un libellé à eux seuls. */
const withoutIcon = (str) => str.replace(/^[^\p{L}\p{N}]+/u, '').trim();
const GAME_STRINGS = new Set([...CODE.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map((m) => withoutIcon(unescape(m[1]))));

// Ce qui est entre guillemets sans être un bouton du jeu : des exemples, un nom de fichier, un titre de la page elle-même.
const NOT_LABELS = new Set(['iPhone 12', 'tablette Samsung', 'Samsung tablet', 'Quelle version du jeu ?', 'Which version of the game?',
  'écran des parties', 'games screen', // (un nom donné ici à l'écran d'accueil, expliqué dans la page)
  'La ferme à Madichelle - prénom - date.json', 'La ferme à Madichelle - name - date.json', 'v1.0.0']);

/** Les libellés cités, sans l'emoji du début (le jeu les dessine en icônes) : « 🎓 Revoir le tutoriel » → Revoir le tutoriel. */
function quotedLabels(html, open, close) {
  const text = visible(html);
  const re = new RegExp(`${open}\\s*([^${close}]+?)\\s*${close}`, 'g');
  return [...text.matchAll(re)].map((m) => withoutIcon(m[1])).filter((s) => s && !NOT_LABELS.has(s));
}

describe('🛟 public/assistance.html et public/support.html', () => {
  it('pages autonomes, comme la politique : sans script, sans lien vers un autre site ni e-mail', () => {
    for (const [name, html] of PAGES) {
      expect(html, name).toMatch(/^<!doctype html>/i);
      expect(html, name).toContain('<meta name="viewport"');
      expect(html, name).not.toMatch(/<script/i);
      expect(html, name).not.toMatch(/<(iframe|form|img)\b/i);
      expect(withoutComments(html), name).not.toMatch(/<base\b|http-equiv|\bsrc=|\baction=|url\(|mailto:/i);
      const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
      for (const [, href] of html.matchAll(/href="([^"]*)"/g)) {
        if (href.startsWith('#')) expect(ids.has(href.slice(1)), `${name} : ${href}`).toBe(true);
        else expect(href, name).toMatch(/^\.\/(assistance|support|confidentialite|privacy)\.html$|^\.\/icon\.svg$/);
      }
    }
    expect(fr).toContain('<html lang="fr">');
    expect(en).toContain('<html lang="en">');
  });

  it('chaque langue mène à l\'autre (Google Play n\'a qu\'une adresse pour les deux) et à sa politique de confidentialité', () => {
    expect(fr).toContain('href="./support.html"');
    expect(en).toContain('href="./assistance.html"');
    expect(fr).toContain('href="./confidentialite.html"');
    expect(en).toContain('href="./privacy.html"');
  });

  it('l\'adresse de contact du jeu, en clair, une seule fois (Apple refuse une page d\'assistance sans moyen de contact)', () => {
    for (const [name, html] of PAGES) {
      expect(count(html, CONTACT_EMAIL), name).toBe(1);
      expect(count(html, 'ADRESSE DE CONTACT'), name).toBe(1);
      expect(visible(html), name).toContain(CONTACT_EMAIL);
    }
  });

  it('les deux versions ont les mêmes questions, aux mêmes ancres', () => {
    const ids = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids(en)).toEqual(ids(fr));
    expect(ids(fr).length).toBeGreaterThan(10);
    for (const tag of ['<h2>', '<h3', '<li>', '<ol>', '<p']) expect(count(en, tag), tag).toBe(count(fr, tag));
  });

  it('chaque bouton cité existe dans le jeu, avec ce nom-là', () => {
    const labels = [...quotedLabels(fr, '«', '»'), ...quotedLabels(en, '“', '”')];
    expect(labels.length).toBeGreaterThan(40);
    // (un libellé court doit être une chaîne entière du jeu ; une phrase citée peut être un morceau d'un texte du jeu)
    const missing = labels.filter((s) => !GAME_STRINGS.has(s) && !(s.length >= 16 && GAME_TEXT.includes(s)));
    expect(missing).toEqual([]);
  });

  it('les appareils annoncés sont ceux des projets : version d\'Android minimale (minSdk) et d\'iOS (cible de déploiement)', () => {
    const minSdk = Number(read('android/variables.gradle').match(/minSdkVersion\s*=\s*(\d+)/)[1]);
    const ANDROID = { 24: '7.0', 26: '8.0', 28: '9', 29: '10', 30: '11' };
    expect(fr).toContain(`Android ${ANDROID[minSdk]} ou plus récent`);
    expect(en).toContain(`Android ${ANDROID[minSdk]} or later`);
    const targets = [...read('ios/App/App.xcodeproj/project.pbxproj').matchAll(/IPHONEOS_DEPLOYMENT_TARGET = ([\d.]+);/g)].map((m) => m[1]);
    expect(new Set(targets).size).toBe(1); // (la même partout : le projet et la cible App)
    expect(fr).toContain(`iOS ${targets[0]} ou plus récent`);
    expect(en).toContain(`iOS ${targets[0]} or later`);
  });

  it('le site les garde hors ligne, comme la politique (sinon, sans réseau, elles ouvriraient le jeu)', () => {
    expect(ROOT_FILES).toEqual(expect.arrayContaining(['assistance.html', 'support.html']));
  });
});
