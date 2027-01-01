// 👋 Faire visiter sa ferme par un lien : toute la ferme tient DANS le lien, après le #. Rien n'est envoyé ni gardé en
// ligne (ce qui suit un # ne part jamais vers le serveur), et il n'y a pas de compte.
// Le lien ne dit que ce qu'on voit en se promenant : les animaux, les bâtiments, le décor. Jamais le prénom du joueur, ni
// son argent, ni son journal ; les noms des animaux, seulement s'il l'a voulu.
// Un lien peut avoir été écrit par n'importe qui : openVisit() ne garde que des valeurs simples et connues.
// Logique pure (tests/visitLink.test.js) ; l'écran : src/ui/visit.js.

import { ROBE_KEYS } from './baseLook.js';
import { STRUCTURES } from './construction.js';
import { isCross } from './crossBreed.js';
import { EQUIPMENT } from './farm.js';
import { PLACES } from './places.js';
import { cleanMarks } from './ownMarks.js';
import { createProfile, migrate } from './profile.js';
import { CORE_VERSION } from './resize.js';
import { SPECIES } from './species.js';

export const VISIT_HASH = '#visite=';
export const VISIT_ID = 'visite';
const FORMAT = '1';
const MAX_LINK = 60000; // (caractères) au-delà, ce n'est pas un lien du jeu
const MAX_JSON = 400000; // (octets, une fois déplié)
const MAX_LIST = 200;
const MAX_KEYS = 80;
const MAX_TEXT = 40;
const MAX_DEPTH = 5;
/** L'apparence d'un animal va plus loin : les deux robes d'un croisé (et leur nom), les marques posées du doigt. */
const LOOK_DEPTH = MAX_DEPTH + 2;
const BIGGEST = 1e9;
const NOON = 11 * 60; // (minutes de jeu) on visite toujours en plein jour
const FARM_KEYS = ['farmKinds', 'coreLayout', 'facilities', 'tackColors'];
const ANIMAL_KEYS = ['species', 'breed', 'sex', 'ageDays', 'lifespanYears', 'look', 'gear', 'accessories', 'woolCut', 'produce', 'produceReady', 'box', 'homeId', 'pos'];
const BUILT_KEYS = ['id', 'type', 'x', 'z', 'rot', 'w', 'd', 'color', 'style', 'pos'];

const pickKeys = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined && o[k] !== null).map((k) => [k, o[k]]));
const atHome = (list, home) => (list ?? []).filter((x) => x.place === home).map((x) => pickKeys(x, BUILT_KEYS));
const isMine = (a, home) => a.location === home && !a.client && !a.guest;
/** (deux décimales suffisent : le lien est plus court) */
const shorter = (key, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);

/** Ce que le lien contient ; withNames : avec les noms des animaux. */
export function farmCard(profile, { withNames = false } = {}) {
  const { home } = profile;
  return {
    home,
    ...pickKeys(profile, FARM_KEYS),
    coreLayout: { [home]: profile.coreLayout?.[home] ?? {} },
    structures: atHome(profile.structures, home),
    equipment: atHome(profile.equipment, home),
    hens: (profile.hens?.flock ?? []).map((h) => h.kind),
    animals: profile.animals.filter((a) => isMine(a, home))
      .map((a) => ({ ...pickKeys(a, ANIMAL_KEYS), ...(withNames ? { name: a.name } : {}) })),
  };
}

const toUrl = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrl = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Lit un flux jusqu'au bout, sans dépasser max octets (un petit lien pourrait se déplier sans fin). */
async function readAll(stream, max = Infinity) {
  const reader = stream.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new RangeError('visite : lien trop grand');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const through = (bytes, transform) => new Blob([bytes]).stream().pipeThrough(transform);

/** Ce navigateur sait-il faire et lire ces liens ? */
export const canVisit = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

/** La fin de l'adresse, à mettre après celle du jeu. */
export async function visitHash(profile, options) {
  const json = JSON.stringify(farmCard(profile, options), shorter);
  const packed = await readAll(through(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
  return `${VISIT_HASH}${FORMAT}${toUrl(packed)}`;
}

/** (sous une clé look, on peut descendre jusqu'à LOOK_DEPTH ; une seule fois : des look dans des look n'y ajoutent rien) */
const deeper = (key, max) => (key === 'look' ? Math.max(max, LOOK_DEPTH) : max);

/** Une valeur venue d'un lien : nombres raisonnables, textes courts, listes et objets simples ; sinon undefined. */
function plain(v, depth = 0, max = MAX_DEPTH) {
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) < BIGGEST ? v : undefined;
  if (typeof v === 'string') return v.slice(0, MAX_TEXT);
  if (typeof v === 'boolean' || v === null) return v;
  if (typeof v !== 'object' || depth >= max) return undefined;
  if (Array.isArray(v)) return v.slice(0, MAX_LIST).map((x) => plain(x, depth + 1, max) ?? null);
  const keys = Object.keys(v).filter((k) => k !== '__proto__' && k.length <= MAX_TEXT).slice(0, MAX_KEYS);
  return Object.fromEntries(keys.map((k) => [k, plain(v[k], depth + 1, deeper(k, max))]).filter(([, x]) => x !== undefined));
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const listOf = (v) => (Array.isArray(v) ? v.filter(isObject) : []);

/**
 * L'apparence d'un animal du lien : ses listes sans trous (plain() met null à la place de ce qu'il ne garde pas), des
 * marques que le jeu connaît, et les robes d'un croisé seulement si elles vont bien avec ses deux races.
 */
export function linkLook(look) {
  const out = Object.fromEntries(Object.entries(look).map(([k, v]) => [k, Array.isArray(v) ? v.filter((x) => x !== null) : v]));
  if (out.marks) out.marks = cleanMarks(out.marks);
  if (out.robes && !(isCross(out) && out.robes.length === 2 && out.robes.every(isObject))) delete out.robes;
  return out;
}

/**
 * L'apparence que voit le visiteur : celle du lien, complétée par base (une apparence neuve de l'espèce) pour ce qui lui
 * manque. Si le lien a une robe, toute la robe vient de lui : les détails d'une autre robe tirée au hasard (pommelé,
 * gris…) ne s'y ajoutent pas.
 */
export function guestLook(base, look) {
  const kept = Number.isFinite(look.coat) ? Object.fromEntries(Object.entries(base).filter(([k]) => !ROBE_KEYS.includes(k))) : base;
  return { ...kept, ...look };
}

/** Un animal du lien, complet comme un animal de la partie ; null s'il n'existe pas dans le jeu. */
function guestAnimal(raw, i, home) {
  const breed = Object.hasOwn(SPECIES, raw.species) && (raw.breed === 'mix' || SPECIES[raw.species].breeds.some((b) => b.id === raw.breed));
  if (!breed || !isObject(raw.look) || !Number.isFinite(raw.ageDays)) return null;
  return { ...raw, look: linkLook(raw.look), index: i, location: home };
}

/**
 * La ferme d'un lien (l'adresse après le #), ou null si ce n'en est pas un. complete(animal) : lui donne ce qui ne se voit
 * pas (besoins, caractère…), src/ui/visit.js.
 */
export async function openVisit(hash, complete) {
  if (!hash?.startsWith(VISIT_HASH + FORMAT) || hash.length > MAX_LINK || !canVisit()) return null;
  try {
    const packed = fromUrl(hash.slice(VISIT_HASH.length + FORMAT.length));
    const bytes = await readAll(through(packed, new DecompressionStream('deflate-raw')), MAX_JSON);
    const card = plain(JSON.parse(new TextDecoder().decode(bytes)));
    return isObject(card) ? guestProfile(card, complete) : null;
  } catch {
    return null; // (coupé en route, ou abîmé : l'accueil le dit)
  }
}

function guestProfile(card, complete) {
  const home = Object.hasOwn(PLACES, card.home) && !PLACES[card.home].near ? card.home : 'maison';
  const own = (list, catalogue) => listOf(list).filter((x) => Object.hasOwn(catalogue, x.type))
    .map((x, i) => ({ stock: 1, ...x, id: String(x.id ?? `v${i}`), place: home }));
  const profile = migrate({
    ...createProfile('', 'sandbox', home),
    ...pickKeys(card, FARM_KEYS.filter((k) => k === 'farmKinds' || isObject(card[k]))),
    coreVersion: CORE_VERSION,
    clock: NOON,
    structures: own(card.structures, STRUCTURES).filter((s) => Number.isFinite(s.x) && Number.isFinite(s.z)),
    equipment: own(card.equipment, EQUIPMENT),
    hens: { flock: (Array.isArray(card.hens) ? card.hens : []).map((kind) => ({ kind })) },
    animals: listOf(card.animals).map((a, i) => guestAnimal(a, i, home)).filter(Boolean).map(complete),
  });
  return Object.assign(profile, { id: VISIT_ID, isVisit: true, tutorial: { ...profile.tutorial, done: true } });
}
