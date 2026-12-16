// 🪞 L'animal des soins est le même qu'à la ferme : sa robe (saleté, sueur, chaussettes de boue), ses accessoires et sa
// préparation de concours (tresses, nœud, brillant) sont posés sur le double de la scène de soin depuis le même état
// (src/sim/careLook.js). Pendant le mini-jeu, l'animal de la ferme attend à sa place, tourné du même côté
// (holdEntity) ; à la fin il retrouve exactement sa place, et son apparence se met à jour avec le soin fait.

import { coatStateOf, poseOf } from '../sim/careLook.js';
import { nowHours } from '../sim/beauty.js';
import { buildAccessories, removeAccessories } from './models/salon.js';

/**
 * Le décor de concours (tresses, nœud, brillant : src/game/Beauty.js applyBeautyDecor), inscrit par Beauty.js
 * (sans import d'ici vers Beauty.js : la scène de soin ne charge pas les séances d'activités).
 */
export const careDecor = { beauty: null, unbeauty: null };

/** Reflet satiné du cheval pansé (×) et part éteinte par la saleté (src/game/models/horseCoatSatin.js). */
const SATIN_GROOMED = 1.25;
const SATIN_DIRT_DIM = 0.7;

/** Pose l'état de la robe sur un modèle (uniformes du cheval réaliste, src/game/models/horseCoat.js). */
export function applyCoatState(model, state) {
  const m = model?.coatMesh?.material;
  const u = m?.userData?.horseUniforms;
  if (!u?.hDirt) return false;
  u.hDirt.value = state.dirt;
  if (u.hSweat) u.hSweat.value = state.sweat;
  if (u.hRim) {
    m.userData.rimBase ??= u.hRim.value;
    u.hRim.value = m.userData.rimBase * state.rim;
  }
  // (le reflet satiné dans le sens du poil : éclatant pansé, presque éteint crotté)
  if (u.hSatin) {
    m.userData.satinBase ??= u.hSatin.value;
    u.hSatin.value = m.userData.satinBase * (state.rim > 1 ? SATIN_GROOMED : 1 - SATIN_DIRT_DIM * state.dirt);
  }
  if (u.hLegMud) {
    u.hLegMud.value = state.legMud;
    if (u.hLegWet) u.hLegWet.value = state.legWet;
  }
  return true;
}

/**
 * Habille le double d'une scène de soin comme l'animal de la ferme : robe, accessoires, préparation de concours.
 * double : { model } (src/game/care/stage.js buildDouble) ; entity : l'animal de la ferme (pour la pluie sur la robe).
 * Renvoie de quoi tout retirer (dispose) et nettoyer la robe pendant le pansage (clean).
 */
export function dressDouble(double, a, { entity = null, game = null, accessories: withAccessories = true } = {}) {
  const model = double.model;
  const state = coatStateOf(a, entity?.rainWet ?? 0);
  applyCoatState(model, state);
  let accessories = [];
  try {
    if (withAccessories) accessories = buildAccessories(model, a.look ?? {}, a.accessories ?? {}) ?? [];
  } catch {
    accessories = []; // (un accessoire qui ne se pose pas sur ce modèle : l'animal sans, plutôt qu'aucune scène)
  }
  const holder = { data: a, model, beautyDecor: null };
  careDecor.beauty?.(holder, nowHours(game?.profile));
  return {
    state,
    clean(k) {
      const f = 1 - Math.max(0, Math.min(1, k));
      applyCoatState(model, { ...state, dirt: state.dirt * f, legMud: state.legMud * f, rim: 1 + (state.rim - 1) * f });
    },
    dispose() {
      removeAccessories(accessories);
      careDecor.unbeauty?.(holder);
    },
  };
}

/**
 * Pendant un mini-jeu, l'animal de la ferme ne bouge pas (il attend, tourné du même côté) ; release le remet
 * exactement où il était, et refait son apparence avec l'état d'après le soin (sellerie, accessoires, robe).
 */
export function holdEntity(e) {
  // (monté : c'est la cavalière qui le mène, et elle ne bouge pas pendant le mini-jeu)
  if (!e || e.ridden) return { pose: null, release() {} };
  const pose = poseOf(e);
  e.careHold = true;
  let released = false;
  return {
    pose,
    release() {
      if (released) return; // (une seule fois : à la fin du jeu, et par sécurité si son ouverture échoue)
      released = true;
      e.careHold = false;
      e.position.set(pose.x, pose.y, pose.z);
      e.heading = pose.heading;
      if (e.root) e.root.rotation.y = pose.heading;
      e.speed = 0;
      e.coatCare?.();
    },
  };
}
