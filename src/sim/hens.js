// 🐔 Les poules de la ferme : le poulailler (une construction, src/sim/construction.js 'coop'), ses poules et son coq,
// leurs besoins (grain, eau, litière propre), la ponte du matin selon leur bien-être, le ramassage des œufs (le
// mini-jeu, src/ui/minigames/eggs.js), le stock d'œufs et leur vente par boîte de 6 (au marché, ou au client du jour).
// Ce fichier ne dépend pas de la 3D, il est testé dans tests/hens.test.js.
//
// Le temps : tickHens(st, horloge) rattrape tout ce qui s'est passé depuis la dernière fois (sommeil, saut de temps,
// voyage), au plus une semaine. Les œufs sont pondus le matin (LAY_HOUR), un au plus par poule, et restent au nid
// jusqu'à ce qu'on les ramasse (au plus NEST_PER_HEN par poule : après, elles attendent).

import { spend, earn, isSandbox } from './profile.js';
import { seeded, uid } from './rng.js';

/** Les poules qu'on peut acheter : la rousse et la blanche pondent, le coq veille sur elles. */
export const HEN_KINDS = {
  rousse: { emoji: '🐔', price: 40, layer: true },
  blanche: { emoji: '🐔', price: 40, layer: true },
  coq: { emoji: '🐓', price: 60, rooster: true },
};
export const HEN_KIND_IDS = Object.keys(HEN_KINDS);
/** Places au poulailler (poules et coq). */
export const COOP_CAPACITY = 6;
/** Œufs au nid par poule, au plus : après, elle attend qu'on ramasse. */
export const NEST_PER_HEN = 3;
/** Heure de la ponte (le matin). */
export const LAY_HOUR = 7;
/** Une boîte d'œufs. */
export const EGG_BOX = 6;
/** Prix d'une boîte au marché, et au client du jour (il paie mieux, mais une seule commande par jour). */
export const MARKET_BOX_PRICE = 12;
export const CLIENT_BOX_PRICE = 16;
/** Un sac de grain (la mangeoire pleine). */
export const GRAIN_PRICE = 5;
/** Ce que le coq ajoute au bien-être (les poules sont plus calmes). */
export const ROOSTER_CALM = 6;

const FULL = 100;
/** Au-dessus, la mangeoire est déjà pleine : on n'achète pas un sac pour rien. */
const FULL_ENOUGH = 95;
/** Baisse par heure : le grain dure 2 jours, l'eau un peu moins, la litière 4 jours. */
const DECAY_PER_HOUR = { grain: 2, water: 2.5, litter: 1 };
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
/** Un saut de temps plus long ne compte que pour une semaine. */
const MAX_CATCH_UP_DAYS = 7;
/** Chance de pondre selon le bien-être : [seuil, chance], du plus haut au plus bas. */
const LAY_TABLE = [[70, 0.9], [40, 0.6], [15, 0.25]];
const MOOD_HAPPY = 70;
const MOOD_OK = 40;
/** Clients du jour : combien de boîtes, au plus. */
const ORDER_MAX_BOXES = 2;
/** Un œuf lâché plus vite que ça (unités du mini-jeu par seconde) se casse dans le panier. */
export const BREAK_SPEED = 320;
/** Note du mini-jeu : la plus basse (l'enfant a fini), et ce que coûte chaque œuf cassé. */
const SCORE_FLOOR = 0.4;
const BROKEN_COST = 0.6;

const HEN_NAMES = ['Cocotte', 'Roussette', 'Plume', 'Noisette', 'Caramel', 'Paprika', 'Biscotte', 'Praline', 'Pépite', 'Brioche', 'Perle', 'Flocon', 'Neige', 'Margot'];
const ROOSTER_NAMES = ['Chantecler', 'Gaston', 'Ernest', 'Hector', 'Fernand'];
const CLIENTS = ['marie', 'leo', 'baker', 'grandma'];

const clamp = (v, lo = 0, hi = FULL) => Math.max(lo, Math.min(hi, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Le poulailler d'une nouvelle partie : pas encore de poule, mangeoire et abreuvoir pleins, litière propre. */
export function defaultHens() {
  return { flock: [], grain: FULL, water: FULL, litter: FULL, nest: 0, stock: 0, broken: 0, laid: 0, sold: 0, clock: null, order: null };
}

/** Une poule valide de la sauvegarde, ou null. */
function cleanHen(h) {
  if (!h || typeof h !== 'object' || !HEN_KINDS[h.kind]) return null;
  return { id: typeof h.id === 'string' && h.id ? h.id : uid(), kind: h.kind, name: typeof h.name === 'string' && h.name ? h.name : HEN_NAMES[0] };
}

/** Répare un poulailler venu d'une sauvegarde (ancienne, abîmée) sans perdre les poules ni les œufs. */
export function normalizeHens(raw) {
  const base = defaultHens();
  if (!raw || typeof raw !== 'object') return base;
  const level = (v) => (isNum(v) ? clamp(v) : FULL);
  const count = (v) => (isNum(v) ? Math.max(0, Math.floor(v)) : 0);
  return {
    ...base,
    flock: (Array.isArray(raw.flock) ? raw.flock : []).map(cleanHen).filter(Boolean).slice(0, COOP_CAPACITY),
    grain: level(raw.grain),
    water: level(raw.water),
    litter: level(raw.litter),
    nest: count(raw.nest),
    stock: count(raw.stock),
    broken: count(raw.broken),
    laid: count(raw.laid),
    sold: count(raw.sold),
    clock: isNum(raw.clock) ? raw.clock : null,
    order: raw.order && typeof raw.order === 'object' && isNum(raw.order.day) ? { day: raw.order.day, done: !!raw.order.done } : null,
  };
}

// ---------------------------------------------------------------- les poules

/** Les poules qui pondent (pas le coq). */
export const layers = (st) => st.flock.filter((h) => HEN_KINDS[h.kind]?.layer);
export const hasRooster = (st) => st.flock.some((h) => HEN_KINDS[h.kind]?.rooster);

/** Un prénom pas encore porté au poulailler. */
function pickName(st, kind, rand) {
  const list = HEN_KINDS[kind].rooster ? ROOSTER_NAMES : HEN_NAMES;
  const taken = new Set(st.flock.map((h) => h.name));
  const free = list.filter((n) => !taken.has(n));
  const pool = free.length ? free : list;
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

/**
 * Acheter une poule (ou le coq). opts : hasCoop (un poulailler est construit), rand (le prénom).
 * Renvoie { ok, hen } ou { ok: false, reason } : unknown, noCoop, full, oneRooster, money.
 */
export function buyHen(profile, st, kind, { hasCoop = false, rand = Math.random } = {}) {
  const def = HEN_KINDS[kind];
  if (!def) return { ok: false, reason: 'unknown' };
  if (!hasCoop) return { ok: false, reason: 'noCoop' };
  if (st.flock.length >= COOP_CAPACITY) return { ok: false, reason: 'full' };
  if (def.rooster && hasRooster(st)) return { ok: false, reason: 'oneRooster' };
  if (!spend(profile, def.price)) return { ok: false, reason: 'money' };
  const hen = { id: uid(), kind, name: pickName(st, kind, rand) };
  st.flock.push(hen);
  return { ok: true, hen };
}

// ---------------------------------------------------------------- bien-être et ponte

/** Bien-être du poulailler (0 à 100) : la moyenne du grain, de l'eau et de la litière, un peu plus avec le coq. */
export function wellBeing(st) {
  const mean = (st.grain + st.water + st.litter) / 3;
  return Math.round(clamp(mean + (hasRooster(st) ? ROOSTER_CALM : 0)));
}

/** Chance qu'une poule ponde ce matin, selon le bien-être. */
export function layChance(w) {
  for (const [at, chance] of LAY_TABLE) if (w >= at) return chance;
  return 0;
}

/** Leur humeur : 'happy' | 'ok' | 'sad'. */
export function henMood(w) {
  if (w >= MOOD_HAPPY) return 'happy';
  return w >= MOOD_OK ? 'ok' : 'sad';
}

/** Combien d'œufs les nids peuvent encore recevoir avant qu'on ramasse. */
export const nestRoom = (st) => Math.max(0, layers(st).length * NEST_PER_HEN - st.nest);

/** Les besoins baissent pendant ces heures. */
function decay(st, hours) {
  for (const [k, perHour] of Object.entries(DECAY_PER_HOUR)) st[k] = clamp(st[k] - perHour * hours);
}

/** La ponte d'un matin : chaque poule tire sa chance ; renvoie le nombre d'œufs pondus. */
function layMorning(st, rand) {
  const chance = layChance(wellBeing(st));
  let laid = 0;
  for (let i = layers(st).length; i > 0; i--) {
    if (nestRoom(st) <= 0) break;
    if (rand() < chance) {
      st.nest++;
      laid++;
    }
  }
  st.laid += laid;
  return laid;
}

/** Le prochain matin de ponte après cette minute de jeu. */
function nextMorning(minute) {
  const dayStart = Math.floor(minute / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  const morning = dayStart + LAY_HOUR * MINUTES_PER_HOUR;
  return morning > minute ? morning : morning + MINUTES_PER_DAY;
}

/**
 * Le temps passe jusqu'à now (minutes de jeu, profile.clock) : besoins qui baissent, ponte de chaque matin passé.
 * Renvoie le nombre d'œufs pondus. La première fois, on note seulement l'heure.
 */
export function tickHens(st, now, rand = Math.random) {
  if (!isNum(st.clock) || now < st.clock) {
    st.clock = now;
    return 0;
  }
  if (!st.flock.length) {
    st.clock = now;
    return 0;
  }
  let from = Math.max(st.clock, now - MAX_CATCH_UP_DAYS * MINUTES_PER_DAY);
  let laid = 0;
  for (let m = nextMorning(from); m <= now; m = nextMorning(m)) {
    decay(st, (m - from) / MINUTES_PER_HOUR);
    laid += layMorning(st, rand);
    from = m;
  }
  decay(st, (now - from) / MINUTES_PER_HOUR);
  st.clock = now;
  return laid;
}

// ---------------------------------------------------------------- soins

/** La mangeoire, l'abreuvoir ou la litière ('grain' | 'water' | 'litter') est-elle déjà pleine ? */
export const isFull = (st, key) => st[key] >= FULL_ENOUGH;

/** Donner du grain : un sac (gratuit en bac à sable). Renvoie { ok } ou { ok: false, reason: 'full' | 'money' }. */
export function giveGrain(profile, st) {
  if (isFull(st, 'grain')) return { ok: false, reason: 'full' };
  if (!spend(profile, GRAIN_PRICE)) return { ok: false, reason: 'money' };
  st.grain = FULL;
  return { ok: true, cost: isSandbox(profile) ? 0 : GRAIN_PRICE };
}

/** Remplir l'abreuvoir (l'eau est gratuite). */
export function fillWater(st) {
  if (isFull(st, 'water')) return { ok: false, reason: 'full' };
  st.water = FULL;
  return { ok: true };
}

/** Changer la litière (de la paille propre). */
export function cleanLitter(st) {
  if (isFull(st, 'litter')) return { ok: false, reason: 'full' };
  st.litter = FULL;
  return { ok: true };
}

// ---------------------------------------------------------------- œufs

/** Après le mini-jeu : les œufs posés dans le panier vont au stock, les cassés sont perdus. */
export function collectEggs(st, { placed = 0, broken = 0 } = {}) {
  const ok = Math.min(st.nest, Math.max(0, placed));
  const lost = Math.min(st.nest - ok, Math.max(0, broken));
  st.nest -= ok + lost;
  st.stock += ok;
  st.broken += lost;
  return { placed: ok, broken: lost };
}

/** Boîtes complètes dans le stock. */
export const boxesInStock = (st) => Math.floor(st.stock / EGG_BOX);

/** Vendre n boîtes au marché. Renvoie { ok, boxes, earned } ou { ok: false, reason: 'notEnough' }. */
export function sellBoxes(profile, st, n = 1) {
  if (n < 1 || boxesInStock(st) < n) return { ok: false, reason: 'notEnough' };
  st.stock -= n * EGG_BOX;
  st.sold += n * EGG_BOX;
  const earned = n * MARKET_BOX_PRICE;
  earn(profile, earned);
  return { ok: true, boxes: n, earned };
}

/** Le client du jour : qui, combien de boîtes, à quel prix, et s'il est déjà servi. Le même toute la journée. */
export function clientOrder(st, day) {
  const r = seeded(`eggs|${day}`);
  const who = CLIENTS[Math.floor(r() * CLIENTS.length) % CLIENTS.length];
  const boxes = 1 + (Math.floor(r() * ORDER_MAX_BOXES) % ORDER_MAX_BOXES);
  const done = st.order?.day === day && st.order.done;
  return { day, who, boxes, price: CLIENT_BOX_PRICE, done };
}

/** Servir le client du jour. Renvoie { ok, earned } ou { ok: false, reason: 'done' | 'notEnough' }. */
export function fillOrder(profile, st, day) {
  const o = clientOrder(st, day);
  if (o.done) return { ok: false, reason: 'done' };
  if (boxesInStock(st) < o.boxes) return { ok: false, reason: 'notEnough' };
  st.stock -= o.boxes * EGG_BOX;
  st.sold += o.boxes * EGG_BOX;
  st.order = { day, done: true };
  const earned = o.boxes * o.price;
  earn(profile, earned);
  return { ok: true, boxes: o.boxes, earned, who: o.who };
}

// ---------------------------------------------------------------- le mini-jeu

/** Un œuf lâché : 'placed' (dans le panier, doucement), 'broken' (trop fort) ou 'back' (à côté : il retourne au nid). */
export function eggDrop({ speed = 0, overBasket = false } = {}) {
  if (!overBasket) return 'back';
  return speed > BREAK_SPEED ? 'broken' : 'placed';
}

/** Note du ramassage (0,4 à 1) : la part des œufs posés, chaque œuf cassé compte un peu moins que rien. */
export function eggScore({ placed = 0, broken = 0, total = 0 } = {}) {
  if (total <= 0) return 1;
  const q = (placed - broken * BROKEN_COST) / total;
  return Math.round(clamp(q, SCORE_FLOOR, 1) * 100) / 100;
}
