// Profils de joueurs, argent et sauvegarde sur l'appareil (localStorage, sans réseau).

import { uid } from './rng.js';
import { STARTER_ITEMS } from './gear.js';
import { STARTER_TOOLS } from './tools.js';
import { defaultFacilities } from './facilities.js'; // bâtiments à entretenir (écurie, maison, bergerie)
import { createTutorial } from './tutorial.js';
import { defaultDogTrainer } from './dogTrainer.js'; // métier éducateur canin
import { defaultClients } from './clients.js'; // clients (pension, soins)
import { defaultCareers } from './careers.js'; // métiers
import { migrateCoreSizes, CORE_VERSION } from './resize.js'; // tailles des enclos (vue construction)
import { defaultVetSchool } from './vetSchool.js'; // école vétérinaire (leçons)
import { SPECIES, getBreed } from './species.js'; // anciens chats : look complété depuis la race
import { upgradeCatLook } from './catBreeds.js';
import { defaultGroomerState } from './groomer.js'; // métier Toiletteur (salon de toilettage)
import { defaultTrailGuide, tgState } from './trailGuide.js'; // métier guide de randonnée 🧭
import { defaultQuests, migrateQuests } from './quests.js'; // quêtes principales et secondaires
import { migrateLeading, keepLegacyRide } from './leading.js'; // 🐴 chevaux au licol, poneys miniatures
import { defaultHens, normalizeHens } from './hens.js'; // 🐔 le poulailler : poules, besoins, œufs
import { modernAvatar } from '../game/models/avatarCharacters.js'; // l'ancien personnage dessiné devient un ado
import { normalizeDifficulty } from './difficulty.js'; // 🌱 Facile / 🔥 Hardcore
import { normalizeFarmKinds } from './farmKinds.js'; // les élevages choisis (« Ta ferme »)
import { comeHome, townHomeCopy } from './town.js'; // 🏘️ une partie enregistrée n'est jamais en ville

const INDEX_KEY = 'animaleana.profiles';
const PROFILE_PREFIX = 'animaleana.profile.';
const PROFILE_KEY = (id) => `${PROFILE_PREFIX}${id}`;
export const SAVE_VERSION = 1;

/**
 * Les clés des parties dans le stockage de l'appareil : la liste des profils (index), et un profil par clé
 * (copies de secours comprises). Le reste (langue, réglages d'affichage, parties ouvertes, avis en attente…)
 * n'est pas une partie.
 */
export const SAVE_KEYS = { index: INDEX_KEY, profilePrefix: PROFILE_PREFIX };
export const isSaveKey = (key) => key === INDEX_KEY || (typeof key === 'string' && key.startsWith(PROFILE_PREFIX) && key.length > PROFILE_PREFIX.length);

// 📱 Qui veut savoir quand une partie est écrite ou effacée : l'appli des stores les garde aussi dans des fichiers
// (src/native/saveFiles.js). Sur le site, personne n'écoute : rien ne change.
const saveWatchers = new Set();

/** fn(clé, texte écrit, ou null si la clé est effacée), après chaque écriture réussie. Renvoie de quoi arrêter. */
export function onSaveWrite(fn) {
  saveWatchers.add(fn);
  return () => saveWatchers.delete(fn);
}

function saveWritten(key, value) {
  for (const fn of saveWatchers) {
    try {
      fn(key, value);
    } catch {
      /* un auditeur en panne n'empêche pas de jouer */
    }
  }
}

export const DEFAULT_AVATAR = {
  skin: 0xe8b796,
  hair: 0x4a2f1d,
  hairStyle: 'short',
  top: 0x3f7cc4,
  bottom: 0x2d3a4f,
  shoes: 0x2b2b2b,
  hat: false,
};

/** L'argent du début d'une partie en gestion (et d'une partie qui y passe : toManage). */
export const START_MONEY = 500;

export function createProfile(name, mode = 'sandbox', home = 'maison', difficulty = 'easy') {
  return {
    version: SAVE_VERSION,
    id: uid(),
    name,
    mode, // 'sandbox' (argent illimité) ou 'manage' (gestion)
    difficulty: normalizeDifficulty(difficulty), // 🌱 'easy' ou 🔥 'hardcore' (src/sim/difficulty.js)
    leadingChecked: true, // (pas une partie d'avant les poneys miniatures : src/sim/leading.js keepLegacyRide)
    createdAt: Date.now(),
    // Date de la dernière modification (mise à jour à chaque sauvegarde) : pour savoir, entre deux copies
    // d'une même partie (téléphone, ordinateur, fichier, plus tard un compte), laquelle est la plus récente.
    updatedAt: Date.now(),
    money: START_MONEY,
    xp: 0,
    items: { ...STARTER_ITEMS },
    tools: [...STARTER_TOOLS], // matériel possédé (brosse, tondeuse…) // objets achetés (selles, couvertures…)
    // (une nouvelle partie commence avec un ado ; les anciennes, sans choix, gardent leur enfant : avatarCharacters.js)
    avatar: { ...DEFAULT_AVATAR, character: 'ado_fille1' },
    animals: [],
    memorial: [],
    home, // le lieu où l'on habite (choisi au début)
    place: home,
    visited: [home],
    clock: 8 * 60, // minutes de jeu depuis le début (jour 1, 8 h)
    stats: {},
    completed: [],
    adoptedKeys: [],
    equipment: [], // mangeoires, abreuvoirs… { id, type, place, stock }
    helpers: [], // aides embauchées { id, type, name, place }
    farm: { autoHerd: true },
    facilities: defaultFacilities(), // propreté, usure, améliorations et box (src/sim/facilities.js)
    structures: [], // constructions du joueur { id, type, place, x, z, rot, w?, d? } (src/sim/construction.js)
    // Place et taille des installations de base, par lieu : { [lieu]: { paddock: { x, z, w, d }, … } }
    // (absentes = par défaut ; src/sim/construction.js et src/sim/resize.js).
    coreLayout: {},
    coreVersion: CORE_VERSION,
    tips: {}, // petites bulles d'aide déjà vues (vue construction…)
    petHouse: { dirt: 0 }, // saleté des paniers de la maison des animaux
    // Événements spéciaux (orage, animal blessé…) : voir src/sim/events.js.
    events: { active: null, cooldowns: {}, nextAt: 0, lastRoll: -1, weather: null, done: {} },
    settings: { camera: 'third', timeSpeed: 'normal', sound: { on: true, volume: 0.7 } }, // sound : src/game/audio.js
    tutorial: createTutorial(), // tutoriel guidé (src/sim/tutorial.js)
    quests: defaultQuests(), // quêtes secondaires rejointes et chapitres de l'histoire passés (src/sim/quests.js)
    clients: defaultClients(), // visiteurs et animaux confiés (src/sim/clients.js)
    careers: defaultCareers(), // métiers appris (src/sim/careers.js)
    vetSchool: defaultVetSchool(), // leçons de l'école vétérinaire (src/sim/vetSchool.js)
    competitions: { entries: [], results: [] }, // concours à l'extérieur : inscriptions et résultats (src/sim/competitions.js)
    dogTrainer: defaultDogTrainer(), // éducateur canin : chiens en éducation, historique (src/sim/dogTrainer.js)
    groomer: defaultGroomerState(), // salon de toilettage : réputation, clients, carnet (src/sim/groomer.js)
    trailGuide: defaultTrailGuide(), // 🧭 guide de randonnée : réservations, réputation (src/sim/trailGuide.js)
    // 🐷 La tirelire (src/sim/piggyBank.js) : l'objectif d'épargne choisi (null : aucun) et la série des petits boulots.
    goal: null,
    jobStreak: { day: 0, n: 0 },
    hens: defaultHens(), // 🐔 le poulailler : poules, grain, eau, litière, œufs (src/sim/hens.js)
  };
}

export const isSandbox = (p) => p.mode === 'sandbox';

/**
 * 🪙 « Jouer avec un budget » (Réglages) : une partie en bac à sable passe en gestion, avec l'argent du début
 * (START_MONEY). Dans un seul sens : une partie en gestion ne revient jamais en bac à sable (false, rien ne change).
 * Tout le reste est gardé : animaux, constructions, matériel, niveau.
 */
export function toManage(p) {
  if (!p || !isSandbox(p)) return false;
  p.mode = 'manage';
  p.money = START_MONEY;
  return true;
}
export const canAfford = (p, cost) => isSandbox(p) || p.money >= cost;

export function spend(p, cost) {
  if (!canAfford(p, cost)) return false;
  if (!isSandbox(p)) p.money -= cost;
  return true;
}

export function earn(p, amount) {
  if (!isSandbox(p)) p.money += amount;
}

export const addStat = (p, key, n = 1) => {
  p.stats[key] = (p.stats[key] ?? 0) + n;
};

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function listProfiles() {
  try {
    return JSON.parse(storage()?.getItem(INDEX_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function loadProfile(id) {
  try {
    const raw = storage()?.getItem(PROFILE_KEY(id));
    // Ancienne sauvegarde sans updatedAt : la date de la dernière sauvegarde (dans la liste des profils) la remplace.
    return raw ? migrate(JSON.parse(raw), { savedAt: listProfiles().find((e) => e.id === id)?.savedAt }) : null;
  } catch {
    return null;
  }
}

/**
 * Complète une sauvegarde ancienne (champs ajoutés depuis) sans rien perdre.
 * hint.savedAt : date connue de la dernière sauvegarde, pour un profil d'avant updatedAt.
 */
export function migrate(p, hint = {}) {
  const fresh = createProfile(p.name, p.mode, p.home ?? 'maison');
  const known = (v) => typeof v === 'number' && Number.isFinite(v);
  const out = {
    ...fresh,
    ...p,
    // Anciennes sauvegardes : pas de date de modification (la dernière sauvegarde connue, sinon la création).
    updatedAt: known(p.updatedAt) ? p.updatedAt : known(hint.savedAt) ? hint.savedAt : known(p.createdAt) ? p.createdAt : 0,
    // Anciennes sauvegardes : enclos de l'ancienne taille (on les agrandit en douceur, voir plus bas).
    coreVersion: p.coreVersion ?? 1,
    coreLayout: p.coreLayout ?? {},
    tips: p.tips ?? {},
    stats: p.stats ?? {},
    // Anciennes sauvegardes : réglage des sons absent (ou incomplet).
    settings: { ...fresh.settings, ...p.settings, sound: { ...fresh.settings.sound, ...(p.settings?.sound ?? {}) } },
    // Anciennes sauvegardes : pas de tutoriel (on peut le revoir dans les réglages).
    tutorial: p.tutorial ?? createTutorial(true),
    // Clients et métiers (ajoutés plus tard) : champs manquants complétés.
    clients: { ...defaultClients(), ...(p.clients ?? {}) },
    careers: { ...defaultCareers(), ...(p.careers ?? {}) },
    vetSchool: { ...defaultVetSchool(), ...(p.vetSchool ?? {}) }, // école vétérinaire (ajoutée plus tard)
    competitions: { entries: [], results: [], ...(p.competitions ?? {}) }, // concours à l'extérieur (ajoutés plus tard)
    dogTrainer: { ...defaultDogTrainer(), ...(p.dogTrainer ?? {}) }, // éducateur canin (ajouté plus tard)
    groomer: { ...defaultGroomerState(), ...(p.groomer ?? {}) }, // salon de toilettage (ajouté plus tard)
    // 🧭 Guide de randonnée (ajouté plus tard) : champs manquants complétés.
    trailGuide: { ...defaultTrailGuide(), ...(p.trailGuide ?? {}) },
    hens: normalizeHens(p.hens), // 🐔 le poulailler (ajouté plus tard) : vide, ou réparé
    // 🌱 Anciennes parties (d'avant le choix du mode) : Facile, au rythme d'avant (besoins ×1, src/sim/difficulty.js).
    difficulty: normalizeDifficulty(p.difficulty),
  };
  if (p.difficulty === undefined) out.legacyPace = true;
  // Élevages choisis (« Ta ferme ») : liste rangée ; absente ou abîmée (anciennes parties) = tous, comme avant.
  const kinds = normalizeFarmKinds(p.farmKinds);
  if (kinds) out.farmKinds = kinds;
  else delete out.farmKinds;
  // Chevaux d'avant le dressage : compétence de dressage de départ (src/sim/dressage.js).
  for (const a of out.animals ?? []) {
    if (a?.species === 'horse' && a.skills && a.skills.dressage === undefined) a.skills.dressage = 10;
  }
  // Chats d'avant les races détaillées : poil, tête, oreilles, gants et yeux repris de leur race.
  for (const a of out.animals ?? []) {
    if (a?.species === 'cat') upgradeCatLook(a.look, getBreed('cat', a.breed), SPECIES.cat.model);
  }
  // 🧭 Guide de randonnée : l'ancienne réputation du guide passe dans le registre des métiers (src/sim/careers.js).
  tgState(out);
  // 🐴 Poneys miniatures sans selle, un seul cheval en main à pied (src/sim/leading.js). Une partie d'avant eux dont
  // le seul cheval est un poney miniature le garde montable (une seule fois : leadingChecked).
  if (!p.leadingChecked) keepLegacyRide(out.animals ?? []);
  out.leadingChecked = true;
  migrateLeading(out.animals);
  // Quêtes principales et secondaires (ajoutées plus tard) : rien de rejoint, sauf la quête qu'on suivait si
  // c'était une quête secondaire ; les chapitres déjà finis restent finis (src/sim/quests.js).
  // (une copie : migrateQuests répare les listes sans toucher à l'objet qu'on nous a donné)
  const q = p.quests;
  out.quests = q && typeof q === 'object' && !Array.isArray(q)
    ? { ...q, joined: Array.isArray(q.joined) ? [...q.joined] : q.joined, skipped: Array.isArray(q.skipped) ? [...q.skipped] : q.skipped }
    : q;
  migrateQuests(out);
  if (out.avatar) out.avatar = modernAvatar(out.avatar);
  comeHome(out); // 🏘️ (une partie s'ouvre toujours à la ferme, jamais en ville)
  // Paddock, bergerie et enclos des lapins plus grands : on agrandit sans casser les déplacements enregistrés.
  return migrateCoreSizes(out);
}

/**
 * Une copie de secours (gardée avant qu'une partie restaurée la remplace) sur laquelle on joue redevient une
 * partie comme les autres : plus de pastille « copie de secours », cochée dans « 💾 Sauvegarder mes parties »
 * et synchronisée avec le compte (les copies restent sinon sur l'appareil où elles ont été faites).
 */
export function dropBackupMark(p) {
  delete p.backupOf;
  delete p.backupAt;
}

/**
 * Écrit le profil sur l'appareil. opts.touch (oui par défaut) : c'est une modification, updatedAt prend
 * la date du jour ; non pour une partie restaurée ou une copie de secours (elles gardent leur date).
 */
export function saveProfile(p, { touch = true } = {}) {
  const s = storage();
  if (!s) return false;
  try {
    if (touch || typeof p.updatedAt !== 'number') p.updatedAt = Date.now();
    if (touch) dropBackupMark(p);
    const json = JSON.stringify(townHomeCopy(p)); // (🏘️ en ville : la copie écrite est à la ferme)
    s.setItem(PROFILE_KEY(p.id), json);
    if (saveWatchers.size) saveWritten(PROFILE_KEY(p.id), json);
    const index = listProfiles().filter((e) => e.id !== p.id);
    const entry = { id: p.id, name: p.name, mode: p.mode, animals: p.animals.length, savedAt: Date.now(), updatedAt: p.updatedAt };
    if (p.backupOf) entry.backup = true; // copie de secours (gardée avant un remplacement) : signalée dans la liste
    index.unshift(entry);
    const list = JSON.stringify(index);
    s.setItem(INDEX_KEY, list);
    if (saveWatchers.size) saveWritten(INDEX_KEY, list);
    return true;
  } catch {
    return false;
  }
}

export function deleteProfile(id) {
  const s = storage();
  if (!s) return;
  try {
    s.removeItem(PROFILE_KEY(id));
    if (saveWatchers.size) saveWritten(PROFILE_KEY(id), null);
    const list = JSON.stringify(listProfiles().filter((e) => e.id !== id));
    s.setItem(INDEX_KEY, list);
    if (saveWatchers.size) saveWritten(INDEX_KEY, list);
  } catch {
    /* rien à faire */
  }
}
