// Vrais enregistrements (public/sounds, CC0 de BigSoundBank, fabriqués par tools/sons/build.py) pour le moteur
// sonore. Chargés en arrière-plan à la création du contexte ; tant qu'un son n'est pas là (ou sans réseau, dans
// les tests, dans la version « à emporter »), audio.js garde son son fabriqué par le code. Sauf les voix (animaux,
// bouche) : le silence plutôt qu'une voix de synthèse.

// Famille → nombre de variantes (fichier sounds/<famille>-<n>.mp3, ou sounds/<famille>.mp3 pour 1 seule).
export const SAMPLE_FAMILIES = {
  'horse-neigh': 4,
  'horse-nicker': 3,
  'horse-snort': 1,
  cow: 4,
  sheep: 4,
  goat: 2,
  'goat-sad': 1,
  'goat-kid': 1,
  'dog-bark': 3,
  'dog-growl': 1,
  'dog-whine': 2,
  'dog-small': 4,
  'cat-meow': 4,
  'cat-sad': 1,
  'cat-purr': 1,
  kitten: 4,
  'rabbit-thump': 1,
  'hen-calm': 3,
  'hen-proud': 2,
  'hen-fuss': 2,
  rooster: 2,
  duck: 3,
  gull: 2,
  'tongue-click': 4,
  kiss: 2,
  'step-grass': 2,
  'step-dirt': 2,
  'step-wood': 2,
  'step-snow': 2,
  'step-hoof': 2,
  broom: 3,
  brush: 2,
  drop: 1,
  splash: 1,
  bucket: 1,
  owl: 1,
  thunder: 1,
  'amb-birds': 1,
  'amb-crickets': 1,
  'amb-rain': 1,
  coin: 3,
  click: 1,
  chime: 2,
  applause: 1,
  'horse-eat': 1,
};

const BASE = 'sounds/';
const LOAD_TIMEOUT_MS = 15000;

function fileNames(family, count) {
  if (count === 1) return [`${family}.mp3`];
  return Array.from({ length: count }, (_, i) => `${family}-${i + 1}.mp3`);
}

/** Peut-on charger des fichiers ici ? (navigateur avec fetch et un contexte qui sait décoder) */
function canLoad(ctx) {
  return typeof document !== 'undefined' && typeof fetch === 'function' && typeof ctx?.decodeAudioData === 'function';
}

async function loadOne(ctx, name) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), LOAD_TIMEOUT_MS);
  try {
    const res = await fetch(BASE + name, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) throw new Error(`son ${name} : HTTP ${res.status}`);
    const data = await res.arrayBuffer();
    return await new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(data, resolve, reject);
      if (p && typeof p.then === 'function') p.then(resolve, reject);
    });
  } finally {
    clearTimeout(timer);
  }
}

export class SampleBank {
  constructor(ctx, { random = Math.random } = {}) {
    this.ctx = ctx;
    this.random = random;
    this.buffers = {}; // famille → [AudioBuffer]
    this.last = {}; // famille → dernière variante jouée (pas deux fois la même d'affilée)
    this.loading = null;
  }

  /** Charge tous les sons ; onLoaded est appelé une fois la plupart arrivés. Ne lève jamais d'exception. */
  load(onLoaded) {
    if (this.loading || !canLoad(this.ctx)) return this.loading;
    const jobs = [];
    for (const [family, count] of Object.entries(SAMPLE_FAMILIES)) {
      for (const name of fileNames(family, count)) {
        jobs.push(
          loadOne(this.ctx, name).then(
            (buf) => { (this.buffers[family] ??= []).push(buf); },
            (err) => { console.warn('[audio] son non chargé, son fabriqué à la place', name, err?.message ?? err); },
          ),
        );
      }
    }
    this.loading = Promise.all(jobs).then(() => onLoaded?.());
    return this.loading;
  }

  has(family) {
    return (this.buffers[family]?.length ?? 0) > 0;
  }

  /** Une variante au hasard (jamais la même que la fois d'avant quand il y en a plusieurs), ou null. */
  pick(family) {
    const list = this.buffers[family];
    if (!list?.length) return null;
    let i = Math.floor(this.random() * list.length) % list.length;
    if (list.length > 1 && i === this.last[family]) i = (i + 1) % list.length;
    this.last[family] = i;
    return list[i];
  }
}
