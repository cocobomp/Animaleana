// 🎯 Le défi du jour avec ton cheval : chaque jour de jeu, un petit défi tiré parmi ceux que tu sais déjà faire (sauter
// des troncs seulement si tu as déjà galopé, le trot enlevé si tu as déjà sellé…). Réussi : des pièces et un peu de
// lien avec ton cheval. Logique pure (tests/horseChallenge.test.js) ; le jeu : src/game/Game.js (challengeTick), la
// fiche : src/ui/panels.js.
// Les défis grandissent avec toi : cavalier confirmé (niveau 6 ou Galop 2 : ADVANCED), plus de « caresse-le 3 fois »
// (les défis de débutant prennent leur retraite : retire) mais des défis d'expert (tier 'expert' : appels parfaits,
// cross sans faute, reprise à 70 %…), un peu mieux payés. Aucun défi d'expert possible aujourd'hui (cheval boiteux,
// loin de la maison, pas encore assez fait) : les défis de débutant reviennent.
//
// Dans le profil (sauvegardé) : profile.challenge = { day, id, base (la statistique au début du jour), done }.

import { levelOf } from './progress.js';
import { galopLevel } from './galops.js';

/** Cavalier confirmé : à partir de ce niveau (src/sim/progress.js) ou de ce Galop (src/sim/galops.js). */
export const ADVANCED = { level: 6, galop: 2 };
/** ctx.level, ctx.galop : voir riderCtx (absents : un débutant). */
export const isAdvanced = (ctx = {}) => (ctx.level ?? 0) >= ADVANCED.level || (ctx.galop ?? 0) >= ADVANCED.galop;
/** Où en est le cavalier, pour ctx : { level, galop } (sans rien changer au profil). */
export const riderCtx = (profile) => ({
  level: levelOf(profile?.xp ?? 0),
  galop: profile?.galops && typeof profile.galops === 'object' ? galopLevel(profile) : 0,
});
/** Un défi de débutant : il prend sa retraite chez un cavalier confirmé. */
const basic = (s, c) => isAdvanced(c);

/**
 * stat : la statistique du profil qui compte ; n : combien de plus aujourd'hui ; ready : déjà possible pour toi ;
 * when : possible aujourd'hui, là où tu es (ctx : { hour, home (à ta ferme : les troncs y sont), canRide (un de tes
 * chevaux peut être monté : pas boiteux, pas malade…), canCall (un de tes chevaux ici viendrait si tu l'appelles : ni
 * boiteux ni malade), level, galop (riderCtx) } ; un champ absent ne bloque rien) ;
 * retire(stats, ctx) : plus tiré (tu as grandi) ; tier 'expert' : seulement pour un cavalier confirmé (isAdvanced).
 */
export const CHALLENGES = [
  { id: 'pet3', icon: '❤️', stat: 'horse_pet', n: 3, ready: () => true, retire: basic },
  { id: 'brush1', icon: '🧽', stat: 'horse_brush', n: 1, ready: () => true, retire: basic },
  { id: 'treat2', icon: '🍎', stat: 'horse_treat', n: 2, ready: () => true, retire: basic },
  { id: 'ride2', icon: '🏇', stat: 'rides', n: 2, ready: (s) => (s.rides ?? 0) >= 1, when: (c) => c.canRide !== false },
  { id: 'canter1', icon: '🐎', stat: 'rideCanter', n: 1, ready: (s) => (s.rides ?? 0) >= 1, when: (c) => c.canRide !== false },
  // (un cheval qui boite ou qui est malade ne vient pas quand on l'appelle : src/sim/horseCall.js)
  { id: 'call1', icon: '📣', stat: 'horse_came', n: 1, ready: (s) => (s.horse_pet ?? 0) >= 3, when: (c) => c.canCall !== false },
  { id: 'post1', icon: '⬆️', stat: 'risingTrot', n: 1, ready: (s) => (s.horse_saddle ?? 0) >= 1, when: (c) => c.canRide !== false },
  { id: 'logs2', icon: '⤴️', stat: 'freeJumps', n: 2, ready: (s) => (s.rideCanter ?? 0) >= 1, when: (c) => c.canRide !== false && c.home !== false },
  // (une journée parfaite demande le foin du matin, avant 14 h : tiré l'après-midi, il serait impossible)
  { id: 'perfect1', icon: '⭐', stat: 'perfectDays', n: 1, ready: (s) => (s.horse_feed ?? 0) >= 2, when: (c) => !(c.hour >= 13) },
  // (🎨 tapis et guêtres de la même couleur, src/sim/matchy.js : seulement si tu l'as déjà fait une fois)
  { id: 'matchy1', icon: '🎨', stat: 'rideMatchy', n: 1, ready: (s) => (s.rideMatchy ?? 0) >= 1, when: (c) => c.canRide !== false },
  // 🏅 Les défis d'expert (cavalier confirmé), chacun après l'avoir réussi au moins une fois (ou presque) :
  // (le trot enlevé tenu compte une fois par balade : src/sim/posting.js)
  { id: 'post2', icon: '⬆️', stat: 'risingTrot', n: 2, tier: 'expert', ready: (s) => (s.risingTrot ?? 0) >= 3, when: (c) => c.canRide !== false },
  // (un appel juste sur un tronc : src/game/FreeJumps.js)
  { id: 'jumpGreat2', icon: '⤴️', stat: 'jumpPerfect', n: 2, tier: 'expert', ready: (s) => (s.jumpPerfect ?? 0) >= 1, when: (c) => c.canRide !== false && c.home !== false },
  // (le cross chronométré des troncs, chaque appel donné par toi)
  { id: 'crossClean1', icon: '⏱️', stat: 'crossClean', n: 1, tier: 'expert', ready: (s) => (s.crossDone ?? 0) >= 1, when: (c) => c.canRide !== false && c.home !== false },
  // (une reprise de dressage, src/game/Dressage.js)
  { id: 'dressage70', icon: '🎠', stat: 'actvDressage70', n: 1, tier: 'expert', ready: (s) => (s.actvDressage ?? 0) >= 1, when: (c) => c.canRide !== false && c.home !== false },
  // (le retour au calme au pas après un galop : src/sim/warmup.js)
  { id: 'cool1', icon: '😌', stat: 'cooldowns', n: 1, tier: 'expert', ready: (s) => (s.cooldowns ?? 0) >= 1, when: (c) => c.canRide !== false },
  { id: 'trail1', icon: '🧭', stat: 'actvTrail', n: 1, tier: 'expert', ready: (s) => (s.actvTrail ?? 0) >= 1, when: (c) => c.canRide !== false && c.home !== false },
];
/** Un défi réussi : des pièces et du lien ; un défi d'expert (expert) un peu plus. */
export const CHALLENGE_REWARD = { coins: 30, bond: 2, expert: { coins: 45, bond: 3 } };
/** La récompense de ce défi : { coins, bond }. */
export const challengeReward = (def) => (def?.tier === 'expert' ? CHALLENGE_REWARD.expert : { coins: CHALLENGE_REWARD.coins, bond: CHALLENGE_REWARD.bond });

export const challengeDef = (id) => CHALLENGES.find((c) => c.id === id) ?? null;

/**
 * Les défis possibles pour toi (d'après ce que tu as déjà fait et ton niveau), aujourd'hui, là où tu es (ctx : voir
 * CHALLENGES) ; sans les défis qui ont pris leur retraite, sauf si aucun défi d'expert n'est possible aujourd'hui (le
 * cheval boite, tu es loin de la maison, tu ne montes pas encore assez) : alors ceux de débutant reviennent (sinon il
 * ne resterait que « appelle-le », chaque jour).
 */
export function readyChallenges(profile, ctx = {}) {
  const s = profile.stats ?? {};
  const now = CHALLENGES.filter((c) => c.ready(s) && (!c.when || c.when(ctx)) && (c.tier !== 'expert' || isAdvanced(ctx)));
  if (!now.some((c) => c.tier === 'expert')) return now;
  return now.filter((c) => !c.retire?.(s, ctx));
}

/** Le défi du jour day (tiré au hasard, mais toujours le même pour ce jour ; jamais celui d'hier si possible). */
export function pickChallenge(profile, day, ctx = {}) {
  const list = readyChallenges(profile, ctx);
  if (!list.length) return null;
  const seed = (Math.imul(day + 7, 2654435761) >>> 0) + (profile.name?.length ?? 0) * 97;
  let c = list[seed % list.length];
  const prev = profile.challenge?.id;
  if (c.id === prev && list.length > 1) c = list[(seed + 1) % list.length];
  return c;
}

/**
 * Le défi d'aujourd'hui (un nouveau chaque jour, tiré d'après ctx : voir CHALLENGES). Renvoie { def, have, done, fresh (il vient d'arriver) } ou null
 * (pas de cheval : pas de défi).
 */
export function todayChallenge(profile, day, hasHorse = true, ctx = {}) {
  if (!hasHorse) return null;
  let fresh = false;
  if (!profile.challenge || profile.challenge.day !== day || !challengeDef(profile.challenge.id)) {
    const c = pickChallenge(profile, day, ctx);
    if (!c) return null;
    profile.challenge = { day, id: c.id, base: profile.stats?.[c.stat] ?? 0, done: false };
    fresh = true;
  }
  const def = challengeDef(profile.challenge.id);
  const have = Math.max(0, Math.min(def.n, (profile.stats?.[def.stat] ?? 0) - profile.challenge.base));
  return { def, have, done: profile.challenge.done, fresh };
}

/** Le défi vient-il d'être réussi ? (une fois : le marque fait) */
export function challengeJustDone(profile, day) {
  const c = todayChallenge(profile, day);
  if (!c || c.done || c.have < c.def.n) return false;
  profile.challenge.done = true;
  return true;
}
