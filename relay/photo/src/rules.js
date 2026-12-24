// Les règles du relais « D'après une photo », sans réseau ni horloge cachée (testées par tests/photoRelay.test.js) :
// qui a le droit d'envoyer, quelle image est acceptée, combien par jour.

/** Le jeu en ligne. */
const GAME_SITES = new Set([
  'https://lafermeamadichelle.web.app',
  'https://lafermeamadichelle.firebaseapp.com',
  'https://cocobomp.github.io',
]);
/** Le jeu ouvert depuis cet ordinateur (npm run dev, npm run preview). */
const LOCAL_SITE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export const isAllowedOrigin = (origin) => GAME_SITES.has(origin) || LOCAL_SITE.test(origin ?? '');

/** Le jeu envoie un carré de 512 px (30 à 90 Ko) : au-delà, ce n'est pas lui. */
export const MAX_PHOTO_BYTES = 200_000;
const MIN_PHOTO_BYTES = 500;
const JPEG_START = [0xff, 0xd8, 0xff];

export function isJpeg(bytes) {
  return bytes.length >= MIN_PHOTO_BYTES && JPEG_START.every((b, i) => bytes[i] === b);
}

/**
 * Photos par jour : par personne (par adresse : une famille partage la sienne), et en tout. Une photo coûte environ
 * 20 « neurones » de Workers AI, qui en offre 10 000 par jour ; jusqu'à 70 un jour où le modèle de secours répondrait à
 * tout (estimé). Même ce jour-là, le relais reste gratuit.
 */
export const DAILY_LIMITS = { person: 20, everyone: 130 };

/** Le jour (UTC) d'une date en ms : '2026-12-23'. Les compteurs repartent de zéro avec la part gratuite, à minuit UTC. */
export const dayOf = (now) => new Date(now).toISOString().slice(0, 10);
const DAY_MS = 86_400_000;
export const nextMidnight = (now) => (Math.floor(now / DAY_MS) + 1) * DAY_MS;

export const emptyDay = (day, salt) => ({ day, salt, total: 0, people: {} });

/**
 * Une photo de plus pour cette personne (une empreinte, jamais l'adresse elle-même). Renvoie { state, reason, left } :
 * reason null si c'est permis, sinon 'person' (ses photos du jour sont utilisées) ou 'everyone' (celles de tous).
 */
export function countPhoto(state, person, limits = DAILY_LIMITS) {
  const used = state.people[person] ?? 0;
  if (used >= limits.person) return { state, reason: 'person', left: 0 };
  if (state.total >= limits.everyone) return { state, reason: 'everyone', left: 0 };
  return {
    state: { ...state, total: state.total + 1, people: { ...state.people, [person]: used + 1 } },
    reason: null,
    left: limits.person - used - 1,
  };
}
