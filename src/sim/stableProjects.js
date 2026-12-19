// Le projet d'écurie : ce que TON écurie veut devenir. Trois voies (cross, dressage, extérieur), quatre étapes chacune ;
// à chaque étape, deux façons de la réussir, au choix (la première faite compte). On change de voie quand on veut : ce
// qui est fait reste fait, rien n'expire, et il n'y a ni série ni rappel. Chaque étape finie monte la réputation de
// l'écurie ; on y gagne un peu d'argent, un tapis qui ne s'achète pas et un panneau à l'entrée. Logique pure
// (tests/stableProjects.test.js) ; le jeu : src/game/StableProjects.js ; le panneau : src/ui/projects.js.
//
// Dans le profil (absent d'une ancienne partie) : projects { active (voie ou null), paths { <voie> : { stage (étapes
// finies), base { <stat> : sa valeur au début de l'étape } } } }.

import { giveGear, sizeOf } from './gear.js';
import { starsOf } from './horseStars.js';
import { keepsMemories } from './memories.js';
import { earn } from './profile.js';

/** Le meilleur de tes chevaux pour une mesure. */
const bestHorse = (p, measure) => Math.max(0, ...(p.animals ?? []).filter(keepsMemories).map(measure));
const BEST = {
  jumpStars: (p) => bestHorse(p, (a) => starsOf(a.skills?.jump)),
  dressageStars: (p) => bestHorse(p, (a) => starsOf(a.skills?.dressage)),
  bond: (p) => bestHorse(p, (a) => Math.floor(a.bond ?? 0)),
};

/** stat : compté depuis le début de l'étape ; best : atteint par un de tes chevaux, même avant. */
const count = (stat, n) => ({ id: `${stat}${n}`, stat, n });
const reach = (best, n) => ({ id: `${best}${n}`, best, n });

export const PATHS = [
  {
    id: 'cross', pad: 'padCross',
    stages: [
      [count('jumpPerfect', 5), count('freeJumps', 12)],
      [count('crossClean', 1), count('crossDone', 3)],
      [count('crossSilver', 1), count('crossClean', 3)],
      [count('crossGold', 1), reach('jumpStars', 4)],
    ],
  },
  {
    id: 'dressage', pad: 'padDressage',
    stages: [
      [count('risingTrot', 2), count('actvTraining', 2)],
      [count('cooldowns', 3), reach('dressageStars', 2)],
      [count('actvDressage70', 1), count('risingTrot', 6)],
      [count('actvDressage70', 3), reach('dressageStars', 4)],
    ],
  },
  {
    id: 'trail', pad: 'padTrail',
    stages: [
      [count('rideMeters', 2000), count('photoShots', 3)],
      [count('actvTrail', 2), count('praises', 5)],
      [count('rideMeters', 8000), reach('bond', 75)],
      [count('actvTrail', 5), reach('bond', 95)],
    ],
  },
];
export const STAGES = 4;
const COINS = [30, 40, 60, 100];
const PAD_STAGE = 2; // (le tapis de la voie, à la fin de la deuxième étape)

const pathOf = (id) => PATHS.find((x) => x.id === id) ?? null;
const statsOf = (p, stage) => Object.fromEntries(stage.filter((o) => o.stat).map((o) => [o.stat, p.stats?.[o.stat] ?? 0]));
const stageOf = (p, id) => Math.max(0, Math.min(STAGES, Math.floor(Number(p.projects?.paths?.[id]?.stage) || 0)));

/** Choisir (ou reprendre) une voie. Renvoie false si elle n'existe pas. */
export function choosePath(p, id) {
  const path = pathOf(id);
  if (!path) return false;
  const paths = { ...(p.projects?.paths ?? {}) };
  const stage = stageOf(p, id);
  if (!paths[id]?.base) paths[id] = { stage, base: statsOf(p, path.stages[stage] ?? []) };
  p.projects = { active: id, paths };
  return true;
}

/** Où en est une option : { id, n, have (au plus n), done }. */
function optionView(p, id, option) {
  const raw = option.stat
    ? (p.stats?.[option.stat] ?? 0) - (p.projects?.paths?.[id]?.base?.[option.stat] ?? p.stats?.[option.stat] ?? 0)
    : BEST[option.best](p);
  const have = Math.max(0, Math.min(option.n, raw));
  return { id: option.id, key: option.stat ?? option.best, n: option.n, have, done: have >= option.n };
}

/** Ce qu'une étape rapporte : { coins, pad (clé d'objet ou null), sign (le panneau change) }. */
export const stageReward = (path, stage) => ({ coins: COINS[stage], pad: stage + 1 === PAD_STAGE ? path.pad : null, sign: true });

/** Pour le panneau : chaque voie, son étape, ses deux options et sa récompense (options vides quand tout est fait). */
export function projectsView(p) {
  return PATHS.map((path) => {
    const stage = stageOf(p, path.id);
    return {
      id: path.id, stage, total: STAGES,
      active: p.projects?.active === path.id,
      options: (path.stages[stage] ?? []).map((o) => optionView(p, path.id, o)),
      reward: stage < STAGES ? stageReward(path, stage) : null,
    };
  });
}

export const RANKS = [0, 1, 3, 6, 9, 12];

/** La réputation de l'écurie : { points (étapes finies, toutes voies), rank (0 à 5), next (points du rang suivant, ou null) }. */
export function reputation(p) {
  const points = PATHS.reduce((sum, x) => sum + stageOf(p, x.id), 0);
  const rank = RANKS.filter((r) => points >= r).length - 1;
  return { points, rank, next: RANKS[rank + 1] ?? null };
}

/**
 * L'étape de la voie choisie est-elle réussie ? Si oui, elle est récompensée et la suivante commence :
 * { path, stage (le numéro fini, dès 1), reward, rankUp }, sinon null.
 */
export function projectTick(p) {
  const path = pathOf(p.projects?.active);
  if (!path) return null;
  const stage = stageOf(p, path.id);
  const options = path.stages[stage];
  if (!options || !options.some((o) => optionView(p, path.id, o).done)) return null;
  const before = reputation(p).rank;
  const reward = stageReward(path, stage);
  earn(p, reward.coins);
  if (reward.pad) {
    const horse = (p.animals ?? []).find(keepsMemories);
    giveGear(p, reward.pad, (horse && sizeOf(horse)) ?? 'horse');
  }
  p.projects.paths[path.id] = { stage: stage + 1, base: statsOf(p, path.stages[stage + 1] ?? []) };
  return { path: path.id, stage: stage + 1, reward, rankUp: reputation(p).rank > before };
}
