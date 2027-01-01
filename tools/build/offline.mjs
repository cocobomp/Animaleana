// Le service worker du site (dist/sw.js) : tools/build/sw.template.js, avec la liste des fichiers du jeu et l'empreinte de
// chacun. L'empreinte dit ce qui a vraiment changé d'une version à l'autre : le reste n'est pas téléchargé une deuxième fois.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TEMPLATE = new URL('./sw.template.js', import.meta.url);
const HASH_CHARS = 16; // (8 octets, comme dans sw.template.js)
const PAGE = 'index.html';

/**
 * Les fichiers à la racine. Les pages de la politique de confidentialité se lisent dans le coin des parents, sans réseau ;
 * celles de l'assistance aussi (sinon, ouvertes sans réseau, elles montreraient le jeu).
 */
export const ROOT_FILES = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'apple-touch-icon.png', 'confidentialite.html', 'privacy.html', 'assistance.html', 'support.html'];

// Les modèles 3D, les vrais bruitages et les textures photographiées (public/), puis le code et ses images (assets/).
const FOLDERS = {
  models: /\.(glb|gltf|bin|png|jpg|webp)$/i,
  sounds: /\.mp3$/i,
  textures: /\.(webp|hdr)$/i,
  assets: /./,
};

export const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, HASH_CHARS);

/** Le script du jeu, tel que la page le demande (assets/index-….js) : son nom change à chaque version. */
export function mainScriptOf(html) {
  return String(html).match(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/)?.[1] ?? '';
}

/** Les fichiers du jeu dans dir (dist/) : ce qu'il faut pour jouer sans réseau, et rien d'autre. */
export function gameFiles(dir) {
  const inFolder = ([folder, kind]) => (existsSync(join(dir, folder))
    ? readdirSync(join(dir, folder), { recursive: true }).map((f) => `${folder}/${String(f).replaceAll('\\', '/')}`).filter((f) => kind.test(f)).sort()
    : []);
  return [PAGE, ...ROOT_FILES.filter((f) => existsSync(join(dir, f))), ...Object.entries(FOLDERS).flatMap(inFolder)];
}

/**
 * Le code du service worker. files : [[chemin, contenu]…], avec la page. Le script du jeu passe en dernier : au passage
 * d'une version à l'autre, la page ouverte le télécharge aussi, et le navigateur ne le demande alors qu'une fois.
 */
export function workerSource(files) {
  const byPath = new Map(files);
  const main = mainScriptOf(byPath.get(PAGE));
  const paths = [...byPath.keys()].sort((a, b) => Number(a === main) - Number(b === main));
  const hashes = Object.fromEntries(paths.map((path) => [`./${path}`, hashOf(byPath.get(path))]));
  const constants = { VERSION: hashOf(JSON.stringify(hashes)), MAIN_SCRIPT: `./${main}`, FILES: hashes };
  const head = Object.entries(constants).map(([name, value]) => `const ${name} = ${JSON.stringify(value, null, 1)};`).join('\n');
  return `// Écrit au build par tools/build/offline.mjs : ne pas modifier.\n${head}\n\n${readFileSync(TEMPLATE, 'utf8')}`;
}

/** Vite : écrit dist/sw.js quand tous les fichiers du site sont là. */
export function offlineServiceWorker() {
  let outDir = 'dist';
  return {
    name: 'animaleana-offline',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      if (!existsSync(join(outDir, PAGE))) return; // (build interrompu)
      writeFileSync(join(outDir, 'sw.js'), workerSource(gameFiles(outDir).map((f) => [f, readFileSync(join(outDir, f))])));
    },
  };
}
