// 🥚 « Ramasser les œufs » : la partie elle-même, sans dessin (les deux images la mènent : le jeu dessiné eggs.js et
// la scène 3D eggs3d.js). Trois nids ; dans un nid, les œufs sont sous une poule (on la soulève doucement en gardant le
// doigt posé sur elle) ou cachés sous la paille (on la frotte pour les trouver). On prend un œuf et on le pose
// doucement dans le panier : lâché trop vite, il se casse (eggDrop, src/sim/hens.js) ; lâché à côté, il retourne au nid.
// Testé dans tests/eggRound.test.js.

import { eggDrop, eggScore, eggOf as henEgg, EGG_COLOR_IDS } from '../../sim/hens.js';

export const NEST_COUNT = 3;
/** Le doigt posé sur la poule pendant LIFT_TIME secondes : elle se lève et descend du nid. */
export const LIFT_TIME = 0.9;
/** Un toucher plus court que FUSS_TAP secondes : elle râle (« doucement ! »). */
export const FUSS_TAP = 0.3;
/** Frotter la paille sur STRAW_RUB unités (du cadre de 400 × 360) : les œufs cachés apparaissent. */
export const STRAW_RUB = 140;
/** Lâchée trop tôt, la poule se rassoit : sa levée retombe à cette vitesse (par seconde). */
const SETTLE_SPEED = 2;

/**
 * Une partie. eggs : le nombre d'œufs au nid (au moins 1) ; hens : les poules qui pondent ({ id, kind }) — les
 * premières couvent leurs œufs, les autres nids sont cachés sous la paille ; colors : la couleur de chaque œuf du nid
 * (EGG_COLORS, src/sim/hens.js ; sans elle, celle des poules, chacune à son tour).
 */
export function makeRound({ eggs = 1, hens = [], colors = null } = {}) {
  const used = Math.max(1, Math.min(NEST_COUNT, eggs));
  const nests = [];
  let henAt = 0;
  for (let i = 0; i < used; i++) {
    // (un nid sur deux sous une poule, s'il y en a : l'enfant fait les deux gestes)
    const sitter = i % 2 === 0 && henAt < hens.length ? hens[henAt++] : null;
    nests.push({ i, cover: sitter ? 'hen' : 'straw', hen: sitter, lift: 0, pressed: false, pressT: 0, rub: 0, eggs: [] });
  }
  const list = [];
  for (let k = 0; k < eggs; k++) {
    const nest = nests[k % used];
    const egg = { id: k, nest: nest.i, slot: nest.eggs.length, kind: nest.hen?.kind ?? hens[k % Math.max(1, hens.length)]?.kind ?? 'rousse', state: 'hidden' };
    nest.eggs.push(egg.id);
    list.push(egg);
  }
  const pool = Array.isArray(colors) && colors.length >= eggs ? colors.slice(0, eggs) : list.map((e) => henEgg(e.kind));
  const shells = shellsFor(list.map((e) => (nests[e.nest].hen ? henEgg(nests[e.nest].hen.kind) : null)), pool);
  list.forEach((e, k) => { e.color = shells[k]; });
  return { nests, eggs: list, events: [] };
}

/**
 * Les couleurs des œufs rangées dans les nids : sous une poule (want : la couleur de ses œufs, null pour un nid de
 * paille), d'abord ses œufs à elle s'il y en a ; le reste dans l'ordre de pool.
 */
export function shellsFor(want, pool) {
  const left = [...pool];
  const out = want.map((c) => {
    const k = c ? left.indexOf(c) : -1;
    return k >= 0 ? left.splice(k, 1)[0] : null;
  });
  return out.map((c) => c ?? left.shift() ?? 'brun');
}

const nestOf = (r, i) => r.nests[i] ?? null;
const eggOf = (r, id) => r.eggs.find((e) => e.id === id) ?? null;

/** Le nid est découvert : ses œufs se voient. */
function uncover(r, nest, why) {
  nest.cover = null;
  for (const id of nest.eggs) {
    const e = eggOf(r, id);
    if (e.state === 'hidden') e.state = 'shown';
  }
  r.events.push({ type: why, nest: nest.i, hen: nest.hen });
}

/** Le doigt se pose sur la poule d'un nid. */
export function pressHen(r, i) {
  const n = nestOf(r, i);
  if (n?.cover !== 'hen') return false;
  n.pressed = true;
  n.pressT = 0;
  return true;
}

/** Le temps passe : la poule tenue se lève doucement, celle qu'on a lâchée se rassoit. */
export function stepRound(r, dt) {
  for (const n of r.nests) {
    if (n.cover !== 'hen') continue;
    if (n.pressed) {
      n.pressT += dt;
      n.lift = Math.min(1, n.lift + dt / LIFT_TIME);
      if (n.lift >= 1) {
        n.pressed = false;
        uncover(r, n, 'lifted');
      }
    } else {
      n.lift = Math.max(0, n.lift - dt * SETTLE_SPEED);
    }
  }
}

/** Le doigt se lève de la poule avant qu'elle soit debout : un toucher trop bref la fait râler. */
export function releaseHen(r, i) {
  const n = nestOf(r, i);
  if (n?.cover !== 'hen' || !n.pressed) return;
  n.pressed = false;
  r.events.push({ type: n.pressT < FUSS_TAP ? 'fuss' : 'settle', nest: i, hen: n.hen });
}

/** Le doigt frotte la paille d'un nid sur d unités. */
export function rubStraw(r, i, d) {
  const n = nestOf(r, i);
  if (n?.cover !== 'straw') return false;
  n.rub += Math.max(0, d);
  if (n.rub >= STRAW_RUB) uncover(r, n, 'found');
  return true;
}

/** Prendre un œuf qui se voit. */
export function grabEgg(r, id) {
  const e = eggOf(r, id);
  if (e?.state !== 'shown') return false;
  e.state = 'held';
  return true;
}

/** Lâcher l'œuf tenu : posé, cassé ou rendu au nid. Renvoie 'placed' | 'broken' | 'back' (ou null). */
export function dropEgg(r, id, { speed = 0, overBasket = false } = {}) {
  const e = eggOf(r, id);
  if (e?.state !== 'held') return null;
  const out = eggDrop({ speed, overBasket });
  e.state = { placed: 'placed', broken: 'broken', back: 'shown' }[out];
  r.events.push({ type: out, egg: id });
  return out;
}

/** Où en est la partie. */
export function roundTotals(r) {
  const count = (s) => r.eggs.filter((e) => e.state === s).length;
  const placed = count('placed');
  const broken = count('broken');
  return { placed, broken, total: r.eggs.length, left: r.eggs.length - placed - broken };
}

/** Les couleurs des œufs posés et des œufs cassés ({ placedBy, brokenBy } : { couleur: n }, collectEggs). */
export function roundColors(r) {
  const by = (s) => Object.fromEntries(EGG_COLOR_IDS.map((c) => [c, r.eggs.filter((e) => e.state === s && e.color === c).length]));
  return { placedBy: by('placed'), brokenBy: by('broken') };
}

/** Tous les œufs sont dans le panier (ou cassés). */
export const roundDone = (r) => roundTotals(r).left === 0;

/** La note de la partie (eggScore). */
export const roundScore = (r) => eggScore(roundTotals(r));

/** Ce qui vient de se passer (les images le montrent, puis l'oublient). */
export function drainEvents(r) {
  return r.events.splice(0);
}

/** Ce qu'il reste à faire, pour la consigne : 'hen' | 'straw' | 'egg' | 'done'. */
export function nextStep(r) {
  if (r.eggs.some((e) => e.state === 'shown' || e.state === 'held')) return 'egg';
  if (r.nests.some((n) => n.cover === 'hen')) return 'hen';
  if (r.nests.some((n) => n.cover === 'straw')) return 'straw';
  return 'done';
}

// ---------------------------------------------------------------- la partie en cours

/**
 * Le ramassage qu'on lance (la fiche du poulailler, src/ui/coop.js) : combien d'œufs, quelles poules. Le jeu le lit
 * en démarrant et y écrit son résultat ({ placed, broken, total }) quand tout est posé.
 */
let session = null;

export function startEggSession({ eggs = 1, hens = [], colors = null } = {}) {
  session = { eggs, hens, colors, result: null };
  return session;
}

export const eggSession = () => session;
