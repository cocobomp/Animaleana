// 🪞 Un seul état d'apparence pour l'animal, à la ferme et dans les scènes de soin : la saleté de la robe, la sueur,
// les chaussettes de boue, la sellerie, les accessoires et la préparation de concours (tresses, nœud, brillant).
// La ferme (src/game/AnimalEntity.js coatCare) et le double des soins (src/game/care/stage.js buildDouble) lisent le
// même état ; avant et après un mini-jeu, l'animal a la même apparence et la même place.
// Logique pure (tests/careLook.test.js) ; la partie 3D : src/game/careLook.js.

import { isFresh } from './beauty.js';

/** Bien pansé à partir de ce niveau (besoin « pansage ») : la robe est plus satinée. */
export const GLOSSY_AT = 85;
const CLEAN_FROM = 55; // au-dessus, pas de saleté sur la robe
const DIRT_SPAN = 45;
const MUDDY_MIN = 0.85; // roulé dans la boue : très sale, même pansé hier
const MUDDY_FROM = 70;
const MUDDY_SPAN = 50;
const RAIN_WET_MAX = 1;
const GLOSS = 1.3;
const DULL = 0.45;

/**
 * L'état de la robe : { dirt, sweat, legMud, legWet, rim } (0 à 1, rim : facteur du liseré satiné).
 * rainWet : il a pris la pluie sans couverture (état de l'entité à la ferme, 0 à 0,8).
 */
export function coatStateOf(a, rainWet = 0) {
  const g = a.needs?.grooming ?? 80;
  const dirt = a.muddy ? Math.max(MUDDY_MIN, (MUDDY_FROM - g) / MUDDY_SPAN) : Math.max(0, Math.min(1, (CLEAN_FROM - g) / DIRT_SPAN));
  return {
    dirt,
    sweat: Math.min(RAIN_WET_MAX, Math.max(a.sweat ?? 0, rainWet ?? 0)),
    legMud: a.legMud ?? 0,
    legWet: a.legMudWet ?? 0,
    rim: g >= GLOSSY_AT && !a.muddy ? GLOSS : 1 - DULL * dirt,
  };
}

const BEAUTY_KEYS = ['braid', 'bow', 'shine', 'fluff'];

/**
 * Le résumé de tout ce qui se voit sur l'animal (une chaîne) : deux résumés égaux = la même apparence. now : l'heure
 * du concours de beauté (src/sim/beauty.js nowHours) pour savoir si une préparation est encore fraîche.
 */
export function appearanceKey(a, { now = 0, rainWet = 0 } = {}) {
  const coat = coatStateOf(a, rainWet);
  const fresh = BEAUTY_KEYS.filter((k) => isFresh(a, k, now)).map((k) => `${k}:${a.beauty?.prep?.[k]?.color ?? ''}`);
  return JSON.stringify({
    species: a.species, breed: a.breed ?? null, look: a.look ?? null, gear: a.gear ?? {}, accessories: a.accessories ?? {},
    beauty: fresh, coat,
  });
}

/** Où est l'animal à la ferme : { x, y, z, heading } (une copie). */
export function poseOf(e) {
  const p = e.position;
  return { x: p.x, y: p.y, z: p.z, heading: e.heading };
}
