// La partie de test des captures : des animaux de plusieurs espèces, races et robes, ajoutés à un profil du jeu.

import { readFileSync } from 'node:fs';

import { createAnimal } from '../../src/sim/animal.js';
import { equip } from '../../src/sim/gear.js';
import { checkObjectives } from '../../src/sim/objectives.js';
import { createProfile } from '../../src/sim/profile.js';
import { seeded } from '../../src/sim/rng.js';
import { createTutorial } from '../../src/sim/tutorial.js';

export const ID_PARTIE = 'captures';
const LIEU = 'maison';
const MINUTES_PAR_JOUR = 1440;
const JOUR = 12; // (assez loin pour que les petits événements du début soient passés)
const TOUJOURS = 1e9;
const EXPERIENCE = 4000;
const ARGENT = 1250;
const GRAINE = 'captures';

// [espèce, race, n° de robe, nom, sexe]
const ANIMAUX = [
  ['horse', 'selle_francais', 0, 'Ténor', 'm'],
  ['horse', 'frison', 0, 'Onyx', 'm'],
  ['horse', 'arabe', 0, 'Sirocco', 'm'],
  ['horse', 'paint', 0, 'Dakota', 'f'],
  ['horse', 'haflinger', 0, 'Maya', 'f'],
  ['dog', 'border_collie', 0, 'Jazz', 'm'],
  ['dog', 'berger_allemand', 0, 'Nova', 'f'],
  ['dog', 'golden', 0, 'Oslo', 'm'],
  ['cat', 'europeen', 0, 'Pixel', 'm'],
  ['cat', 'maine_coon', 1, 'Saga', 'f'],
  ['rabbit', 'belier', 0, 'Moka', 'm'],
  ['rabbit', 'nain', 1, 'Iris', 'f'],
];

/** L'identifiant des nouveautés, lu dans le code du jeu : la fenêtre « Quoi de neuf ? » ne couvre pas les captures. */
function nouveautesVues() {
  const source = readFileSync(new URL('../../src/ui/news.js', import.meta.url), 'utf8');
  return source.match(/NEWS_ID = '([^']+)'/)?.[1] ?? null;
}

/**
 * Ajoute les animaux, les poules et les réglages des captures à une partie (celle créée par l'interface, ou une neuve).
 * Les mêmes options donnent toujours la même partie.
 */
export function preparerPartie(base, { meteo, heure }) {
  const partie = structuredClone(base ?? createProfile('Alex', 'manage', LIEU));
  const rng = seeded(GRAINE);
  const animaux = ANIMAUX.map(([species, breed, colorIndex, name, sex], i) => ({
    ...createAnimal({ species, breed, colorIndex, name, sex, location: LIEU, rng, seed: 1000 + i }),
    id: `capture-${i}`,
    bond: 60,
  }));
  const prete = {
    ...partie,
    id: ID_PARTIE,
    name: 'Alex',
    clock: JOUR * MINUTES_PAR_JOUR + heure * 60,
    animals: animaux,
    structures: [{ id: 'capture-coop', type: 'coop', place: LIEU, x: 20, z: 6, rot: 0 }],
    hens: {
      ...partie.hens,
      flock: ['rousse', 'blanche', 'rousse', 'coq'].map((kind, i) => ({ id: `poule-${i}`, kind, name: ['Plume', 'Neige', 'Paprika', 'Gaston'][i] })),
    },
    // Météo imposée (src/sim/events.js eventWeather) et aucun événement au hasard.
    events: { ...partie.events, active: null, nextAt: TOUJOURS, weather: { place: LIEU, kind: meteo, at: 0, until: TOUJOURS, tempDelta: 0 } },
    tutorial: createTutorial(true),
    newsSeen: nouveautesVues(),
    keysCard: true,
    legMudTip: true,
  };
  for (const piece of ['saddle', 'bridle']) {
    const r = equip(prete, prete.animals[0], piece);
    if (!r.ok) throw new Error(`Harnachement impossible (${piece}) : ${r.reason}`);
  }
  // Les quêtes et succès que ces animaux méritent déjà : validés ici, sinon leurs messages couvrent les captures.
  while (checkObjectives(prete).length);
  return { ...prete, money: ARGENT, xp: EXPERIENCE };
}
