// 🏮 La vallée : le pays autour de la ferme, à explorer à cheval. Une histoire en cinq chapitres (« Les lanternes du
// vallon »), trois courses et une zone fermée, le vallon, dont la grille s'ouvre quand on a compris le carnet.
// Logique pure (tests/valley.test.js) ; le monde : src/game/Valley.js ; l'écran : src/ui/valley.js.
//
// Dans le profil (absent d'une ancienne partie) : valley { step (étapes finies), pages (ids trouvés), lit (lanternes
// allumées, dans l'ordre), races { <id> : { time, splits, medals { <id du cheval> : médaille } } } }.

import { MEDALS } from './crossCourse.js';

/** Les lieux (m, coordonnées de la ferme ; jamais à l'est de x = 38 : en Bretagne, c'est la mer). turn : vers où l'objet regarde (radians, 0 = +z). */
export const SPOTS = {
  washhouse: { x: 10, z: 94, turn: Math.PI },
  oak: { x: 24, z: -100, turn: 0 },
  mill: { x: -18, z: -140, turn: 0 },
  stones: { x: -122, z: 58, turn: 1.2 },
  gate: { x: -77, z: -77, turn: Math.PI / 4 },
  relay: { x: -105, z: -105, turn: Math.PI / 4 },
};
/** Le vallon : un cercle de haies, ouvert du côté de la grille. */
export const HOLLOW = { x: -105, z: -105, r: 39.6, gateWidth: 7 };

/** Les personnes, à côté de leur lieu. */
export const PEOPLE = {
  odile: { x: 13.5, z: 89.5, turn: Math.PI },
  mael: { x: -93, z: 31, turn: 1.9 },
  odileRelay: { x: -98.5, z: -96.5, turn: Math.PI / 4 },
};

/** Les pages du carnet, une par lieu. */
export const PAGES = {
  oak: { x: 21.5, z: -97 },
  mill: { x: -23, z: -134.5 },
  stones: { x: -117.5, z: 55 },
};

/** Les lanternes. L'ordre juste est dans le carnet : l'eau, le vent, la pierre. */
export const LANTERNS = {
  stones: { x: -114.5, z: 62.5 },
  washhouse: { x: 5, z: 89 },
  mill: { x: -25.5, z: -140 },
};
export const LANTERN_ORDER = ['washhouse', 'mill', 'stones'];
export const GREAT_LANTERN = { x: -97, z: -103.5 };

const ring = (count, r, from) => Array.from({ length: count }, (_, i) => {
  const a = from + (i / count) * Math.PI * 2;
  return { x: HOLLOW.x + Math.sin(a) * r, z: HOLLOW.z + Math.cos(a) * r };
});

/** Les courses : un départ, puis des portes à passer dans l'ordre (la dernière est l'arrivée). after : étape finie requise. */
export const RACES = [
  { id: 'hills', after: 4, points: [{ x: -98, z: 41 }, { x: -108, z: 84 }, { x: -78, z: 116 }, { x: -34, z: 128 }, { x: 12, z: 120 }, { x: 34, z: 104 }] },
  { id: 'ridge', after: 6, points: [{ x: -6, z: -126 }, { x: 20, z: -150 }, { x: 36, z: -124 }, { x: 34, z: -92 }, { x: 8, z: -84 }, { x: -22, z: -94 }, { x: -46, z: -118 }, { x: -42, z: -150 }] },
  { id: 'hollow', after: 10, points: [...ring(7, 27, Math.PI / 4), ...ring(1, 27, Math.PI / 4)] },
];
export const raceById = (id) => RACES.find((r) => r.id === id) ?? null;
/** Vitesse moyenne à tenir (m/s) avec un cheval de taille 1. */
const RACE_PACE = { bronze: 5, silver: 7, gold: 8 };
const MIN_SCALE = 0.5;
export const GATE_RADIUS = 5.5; // m autour du milieu d'une porte
const RACE_TIMEOUT = 240; // s

/** Les étapes, dans l'ordre. kind : talk (à qui), pages, race (laquelle), lanterns, reach (où), light. */
export const STEPS = [
  { chapter: 1, kind: 'talk', who: 'odile' },
  { chapter: 2, kind: 'pages' },
  { chapter: 2, kind: 'talk', who: 'odile' },
  { chapter: 3, kind: 'talk', who: 'mael' },
  { chapter: 3, kind: 'race', race: 'hills' },
  { chapter: 3, kind: 'talk', who: 'mael' },
  { chapter: 4, kind: 'lanterns' },
  { chapter: 4, kind: 'reach', spot: 'relay' },
  { chapter: 5, kind: 'talk', who: 'odileRelay' },
  { chapter: 5, kind: 'light' },
];
export const CHAPTERS = 5;
const GATE_STEP = STEPS.findIndex((s) => s.kind === 'lanterns') + 1;
const RELAY_STEP = STEPS.findIndex((s) => s.kind === 'reach') + 1;
export const CHAPTER_COINS = [15, 25, 30, 40, 80];

const asList = (v, allowed) => [...new Set(Array.isArray(v) ? v : [])].filter((x) => allowed.includes(x));

/** L'état de la vallée, réparé s'il vient d'une partie ancienne ou abîmée (écrit dans le profil). */
export function valleyState(profile) {
  profile.valley ??= {};
  const v = profile.valley; // (toujours le même objet : qui le tient voit les changements)
  const step = Number.isInteger(v.step) ? Math.min(STEPS.length, Math.max(0, v.step)) : 0;
  return Object.assign(v, {
    step,
    pages: asList(v.pages, Object.keys(PAGES)),
    lit: asList(v.lit, LANTERN_ORDER),
    races: v.races && typeof v.races === 'object' ? v.races : {},
  });
}

export const currentStep = (profile) => STEPS[valleyState(profile).step] ?? null;
export const isFinished = (profile) => currentStep(profile) === null;
export const gateOpen = (profile) => valleyState(profile).step >= GATE_STEP;
export const raceOpen = (profile, id) => valleyState(profile).step >= (raceById(id)?.after ?? Infinity);
/** Odile rejoint le relais une fois qu'on y est arrivé. */
export const odileSpot = (profile) => (valleyState(profile).step >= RELAY_STEP ? 'odileRelay' : 'odile');

/** Passe à l'étape suivante. Renvoie { chapter (fini, ou null), coins, finished }. */
export function advance(profile) {
  const v = valleyState(profile);
  const done = STEPS[v.step];
  if (!done) return { chapter: null, coins: 0, finished: true };
  v.step += 1;
  const isChapterEnd = STEPS[v.step]?.chapter !== done.chapter;
  return {
    chapter: isChapterEnd ? done.chapter : null,
    coins: isChapterEnd ? CHAPTER_COINS[done.chapter - 1] : 0,
    finished: v.step >= STEPS.length,
  };
}

/** Ramasse une page. Renvoie null (pas maintenant, ou déjà prise) ou { left }. */
export function takePage(profile, id) {
  const v = valleyState(profile);
  if (currentStep(profile)?.kind !== 'pages' || !PAGES[id] || v.pages.includes(id)) return null;
  v.pages.push(id);
  return { left: Object.keys(PAGES).length - v.pages.length };
}

/** Allume une lanterne : 'lit', 'done' (les trois, dans l'ordre), 'wrong' (tout s'éteint) ou null (pas maintenant). */
export function lightLantern(profile, id) {
  const v = valleyState(profile);
  if (currentStep(profile)?.kind !== 'lanterns' || !LANTERNS[id] || v.lit.includes(id)) return null;
  if (LANTERN_ORDER[v.lit.length] !== id) {
    v.lit = [];
    return 'wrong';
  }
  v.lit.push(id);
  return v.lit.length === LANTERN_ORDER.length ? 'done' : 'lit';
}

/** Une lanterne brûle-t-elle ? (une fois la grille ouverte : toutes, pour toujours) */
export const isLit = (profile, id) => gateOpen(profile) || valleyState(profile).lit.includes(id);

/**
 * Où aller maintenant ({ x, z }), ou null. near : la position du joueur (la page la plus proche). Les lanternes sont
 * une énigme : pas de flèche.
 */
export function stepTarget(profile, near = { x: 0, z: 0 }) {
  const s = currentStep(profile);
  if (!s || s.kind === 'lanterns') return null;
  if (s.kind === 'talk') return PEOPLE[s.who];
  if (s.kind === 'race') return raceById(s.race).points[0];
  if (s.kind === 'reach') return SPOTS[s.spot];
  if (s.kind === 'light') return GREAT_LANTERN;
  const left = Object.keys(PAGES).filter((id) => !valleyState(profile).pages.includes(id)).map((id) => PAGES[id]);
  const far = (p) => Math.hypot(p.x - near.x, p.z - near.z);
  return left.sort((a, b) => far(a) - far(b))[0] ?? null;
}

// ---------------------------------------------------------------- les courses

export function raceLength(race) {
  return race.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - race.points[i].x, p.z - race.points[i].z), 0);
}

/** Les temps à battre (s) avec un cheval de cette taille. */
export function raceTargets(race, scale = 1) {
  const k = Math.max(MIN_SCALE, scale);
  return Object.fromEntries(MEDALS.map((m) => [m, Math.round(raceLength(race) / (RACE_PACE[m] * k))]));
}

export const startRace = (id) => ({ id, next: 1, t: 0, splits: [0] });

/** Fait avancer la course : 'gate' (une porte passée), 'done', 'timeout' ou null. run est modifié. */
export function raceTick(run, dt, pos) {
  run.t += dt;
  if (run.t > RACE_TIMEOUT) return 'timeout';
  const { points } = raceById(run.id);
  const gate = points[run.next];
  if (Math.hypot(pos.x - gate.x, pos.z - gate.z) > GATE_RADIUS) return null;
  run.splits.push(run.t);
  run.next += 1;
  return run.next >= points.length ? 'done' : 'gate';
}

/** Une course finie : record et médaille du cheval. Renvoie { medal, record, gap }. */
export function finishRace(profile, run, horse) {
  const { races } = valleyState(profile);
  const before = races[run.id] ?? null;
  const targets = raceTargets(raceById(run.id), horse.scale);
  const medal = [...MEDALS].reverse().find((m) => run.t <= targets[m]) ?? null;
  const medals = { ...(before?.medals ?? {}) };
  if (medal && MEDALS.indexOf(medal) > MEDALS.indexOf(medals[horse.id])) medals[horse.id] = medal;
  const hadTime = Number.isFinite(before?.time);
  const isRecord = !hadTime || run.t < before.time;
  races[run.id] = isRecord ? { time: run.t, splits: [...run.splits], medals } : { ...before, medals };
  return { medal, record: isRecord, gap: hadTime ? run.t - before.time : null };
}

/** La meilleure médaille d'une course, tous chevaux confondus, ou null. */
export function bestMedal(profile, id) {
  const won = Object.values(valleyState(profile).races[id]?.medals ?? {});
  return [...MEDALS].reverse().find((m) => won.includes(m)) ?? null;
}
