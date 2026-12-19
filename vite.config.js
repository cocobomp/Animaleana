import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// Version affichée sur l'écran d'accueil : numéro du package.json, date du build et commit.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
let commit = '';
try {
  commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch {
  /* pas de dépôt git : pas de commit affiché */
}
const built = new Date().toISOString().slice(0, 16).replace('T', ' ');

// Génère sw.js avec la liste de tous les fichiers du jeu,
// pour qu'il fonctionne entièrement hors ligne après la première ouverture.
function offlineServiceWorker() {
  return {
    name: 'animaleana-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      // Les modèles 3D (public/models/*.glb) ne passent pas par le bundle : on les ajoute à la main.
      const modelDir = path.resolve('public/models');
      const models = fs.existsSync(modelDir)
        ? fs.readdirSync(modelDir, { recursive: true }).filter((f) => /\.(glb|gltf|bin|png|jpg|webp)$/i.test(String(f))).map((f) => `./models/${String(f).split(path.sep).join('/')}`)
        : [];
      // Les vrais bruitages (public/sounds/*.mp3, voir src/game/audioSamples.js) : aussi hors ligne.
      const soundDir = path.resolve('public/sounds');
      const sounds = fs.existsSync(soundDir)
        ? fs.readdirSync(soundDir).filter((f) => /\.mp3$/i.test(f)).map((f) => `./sounds/${f}`)
        : [];
      // Les textures photographiées (public/textures/*.webp, voir src/game/textureAssets.js) : aussi hors ligne.
      const textureDir = path.resolve('public/textures');
      const textures = fs.existsSync(textureDir)
        ? fs.readdirSync(textureDir).filter((f) => /\.(webp|hdr)$/i.test(f)).map((f) => `./textures/${f}`)
        : [];
      // (et les pages de la politique de confidentialité, lues dans le coin des parents : aussi hors ligne)
      const files = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
        './icon-maskable-512.png', './apple-touch-icon.png', './confidentialite.html', './privacy.html',
        ...Object.keys(bundle).map((f) => `./${f}`), ...models, ...sounds, ...textures];
      const version = Date.now().toString(36);
      const source = `// Généré automatiquement au build.
const CACHE = 'animaleana-${version}';
const FILES = ${JSON.stringify([...new Set(files)], null, 2)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const scope = new URL('./', self.location).pathname;
  // Autres adresses (Google, Firestore…) et pages réservées de Firebase (/__/auth/handler, /__/auth/iframe…) :
  // le navigateur s'en occupe, jamais le cache (elles prendraient sinon la place du jeu).
  if (url.origin !== self.location.origin || url.pathname.includes('/__/')) return;
  // La page elle-même : d'abord le réseau (un seul rechargement suffit pour avoir la nouvelle version),
  // le cache seulement hors ligne. Seule la vraie page du jeu est gardée comme index.html.
  // Hors ligne, une autre page gardée (la politique de confidentialité, lue dans le coin des parents) est servie
  // telle quelle ; les autres, le jeu.
  // Les fichiers du jeu ont un nom unique par version : cache d'abord.
  if (e.request.mode === 'navigate') {
    const page = url.pathname === scope || url.pathname === scope + 'index.html';
    e.respondWith(fetch(e.request).then((res) => {
      if (page && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy));
      }
      return res;
    }).catch(() => (page ? Promise.resolve(null) : caches.match(e.request, { ignoreSearch: true }))
      .then((hit) => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match('./index.html'))));
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Version « à emporter » : un seul fichier HTML (script et styles inclus) qui s'ouvre en double-cliquant,
// sans serveur ni réseau — pour passer le jeu sur un ordinateur par AirDrop, clé USB ou mail.
function portableFile() {
  let outDir = 'dist';
  return {
    name: 'animaleana-portable',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const read = (f) => readFileSync(join(outDir, f), 'utf8');
      let html = read('index.html');
      // Script et feuille de style inclus dans la page ; les liens vers le manifeste et les icônes ne servent à rien ici.
      html = html.replace(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"><\/script>/, (_, f) => `<script type="module">\n${read(f).replace(/<\/script/gi, '<\\/script')}\n</script>`);
      html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)">/, (_, f) => {
        // (l'image de l'accueil, src/ui/hud.css : incluse aussi, le fichier est seul sur le disque)
        const dir = path.dirname(join(outDir, f));
        const css = read(f).replace(/url\(["']?\.\/([^"')]+\.webp)["']?\)/g, (__, img) => `url(data:image/webp;base64,${readFileSync(join(dir, img)).toString('base64')})`);
        return `<style>\n${css}\n</style>`;
      });
      html = html.replace(/\s*<link rel="manifest"[^>]*>/, '').replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '');
      html = html.replace(/<link rel="icon" href="\.\/icon\.svg"/, `<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(read('icon.svg')).toString('base64')}"`);
      // Modèles 3D (public/models) inclus en data: URI : la version à emporter a les mêmes graphismes.
      const modelDir = join(outDir, 'models');
      if (fs.existsSync(modelDir)) {
        const models = Object.fromEntries(fs.readdirSync(modelDir).filter((f) => /\.glb$/i.test(f))
          .map((f) => [f, `data:model/gltf-binary;base64,${fs.readFileSync(join(modelDir, f)).toString('base64')}`]));
        html = html.replace('<script type="module">', () => `<script>window.__ANIMADICHELLE_MODELS__ = ${JSON.stringify(models)};</script>\n<script type="module">`);
      }
      // Textures photographiées (public/textures) : incluses de même (src/game/textureAssets.js).
      const textureDir = join(outDir, 'textures');
      if (fs.existsSync(textureDir)) {
        // (et la photo du ciel, src/game/hdri.js : une image HDR, lue par HDRLoader)
        const textures = Object.fromEntries(fs.readdirSync(textureDir).filter((f) => /\.(webp|hdr)$/i.test(f))
          .map((f) => [f, `data:${/\.hdr$/i.test(f) ? 'application/octet-stream' : 'image/webp'};base64,${fs.readFileSync(join(textureDir, f)).toString('base64')}`]));
        html = html.replace('<script type="module">', () => `<script>window.__ANIMADICHELLE_TEXTURES__ = ${JSON.stringify(textures)};</script>\n<script type="module">`);
      }
      writeFileSync(join(outDir, 'ferme-madichelle.html'), html);
    },
  };
}

const define = {
  __APP_VERSION__: JSON.stringify(pkg.version),
  __APP_COMMIT__: JSON.stringify(commit),
  __APP_BUILT__: JSON.stringify(built),
};

// Pages de comparaison (hors du jeu) : « Choisis ton chat et ton lapin » (chats-lapins.html,
// src/compare/chatsLapins.js) et, quand elle est là, « Choisis ton chien » (chiens.html).
// Elles sont construites par un second build, lancé après celui du jeu, dans le même dossier. Dans le même
// build que le jeu, three.js et le code des animaux partiraient dans un morceau commun : le jeu changerait
// de forme et la version « à emporter » (un seul script inclus) casserait. Elles ne sont ni dans le service
// worker ni dans la version à emporter (générés avant elles) ; leurs modèles sont dans public/compare-*/.
// Elles ne sont pas publiées avec le jeu : le build normal retire de dist/ les modèles de comparaison (public/
// est copié tel quel : 6,5 Mo de GLB qui ne servent pas au jeu) et ne construit pas les pages. Pour les avoir dans
// dist/ (aperçu local) : COMPARE=1 npx vite build. Au développement (npx vite), elles sont toujours servies.
const COMPARE_PAGES = { chiens: 'chiens.html', 'chats-lapins': 'chats-lapins.html' };
const WITH_COMPARE = !!process.env.COMPARE;
function comparePages() {
  let config = null;
  return {
    name: 'animaleana-compare',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    async closeBundle() {
      if (!WITH_COMPARE) {
        const out = path.resolve(config.root, config.build.outDir);
        if (fs.existsSync(out)) {
          for (const f of fs.readdirSync(out)) if (f.startsWith('compare-')) fs.rmSync(join(out, f), { recursive: true, force: true });
        }
        return;
      }
      const input = Object.fromEntries(Object.entries(COMPARE_PAGES)
        .map(([k, f]) => [k, path.resolve(config.root, f)]).filter(([, f]) => fs.existsSync(f)));
      if (!Object.keys(input).length) return;
      const { build } = await import('vite');
      await build({
        configFile: false,
        root: config.root,
        base: config.base,
        mode: config.mode,
        logLevel: 'warn',
        publicDir: false,
        define,
        build: {
          outDir: config.build.outDir,
          emptyOutDir: false,
          chunkSizeWarningLimit: 2000,
          rollupOptions: { input },
        },
      });
    },
  };
}

// Deux versions du jeu sortent du même code :
// - le site (npx vite build → dist/) : service worker hors ligne, version « à emporter », mises à jour du site ;
// - l'appli des stores (npm run build:native = vite build --mode native → dist-native/, emballée par Capacitor dans
//   ios/ et android/) : ni service worker ni fichier « à emporter » (l'appli marche déjà sans réseau, ses mises à jour
//   passent par l'App Store et Google Play). __NATIVE__ le dit au code (src/native/platform.js) ; dans le site, tout ce
//   qui ne sert qu'à l'appli (les plugins Capacitor) disparaît du build.
// Tests : ce qui n'en est pas (copies de travail, projets natifs), et les tests « lourds » (voir test.projects).
const TEST_EXCLUDE = ['**/node_modules/**', '.claude/**', 'ios/**', 'android/**'];
const HEAVY_TESTS = ['tests/decors-vie.test.js', 'tests/dogFinish.test.js'];
const TEST_TIMEOUT_MS = 15000;
const HEAVY_TIMEOUT_MS = 20000;

export default defineConfig(({ mode }) => {
  const native = mode === 'native';
  return {
    base: './',
    // Les copies de travail (.claude/worktrees/…) ne font pas partie du jeu : le serveur de développement ne
    // doit ni les surveiller (rechargements de page intempestifs) ni y chercher des dépendances.
    server: { watch: { ignored: ['**/.claude/**'] } },
    optimizeDeps: { entries: ['index.html'] },
    define: { ...define, __NATIVE__: JSON.stringify(native) },
    plugins: native ? [comparePages()] : [offlineServiceWorker(), portableFile(), comparePages()],
    build: { chunkSizeWarningLimit: 1200, ...(native ? { outDir: 'dist-native' } : {}) },
    // (setupFiles : l'appareil des tests parle français, quelle que soit la langue de l'ordinateur : voir le fichier)
    // Deux projets, lancés ensemble :
    // - « rapides » : presque tout, en parallèle. 15 s par test au lieu de 5 : les tests qui construisent des modèles
    //   complets (vache, cheval réaliste, lagotto…) prennent 5 à 7 s sur une machine chargée, sans rien de cassé ;
    // - « lourds » (HEAVY_TESTS : modèles en série et mesures de temps) : tous dans un seul processus, l'un après
    //   l'autre (ils ne se disputent plus la machine entre eux), 20 s par test ; leurs seuils de temps sont rapportés
    //   à la charge mesurée pendant le test (tests/helpers/loadGauge.js).
    // (Pas de sequence.groupOrder pour les faire passer après : une erreur interne de vitest dans le premier groupe —
    // « Timeout calling onTaskUpdate » sur une machine saturée — empêchait alors le second de tourner du tout.)
    test: {
      exclude: TEST_EXCLUDE,
      setupFiles: ['./tests/helpers/frenchDevice.js'],
      projects: [
        { extends: true, test: { name: 'rapides', exclude: [...TEST_EXCLUDE, ...HEAVY_TESTS], testTimeout: TEST_TIMEOUT_MS } },
        {
          extends: true,
          test: {
            name: 'lourds',
            include: HEAVY_TESTS,
            testTimeout: HEAVY_TIMEOUT_MS,
            pool: 'forks',
            poolOptions: { forks: { singleFork: true } },
          },
        },
      ],
    },
  };
});
