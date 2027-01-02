// La vie des décorations (niveaux 12 à 23, src/sim/construction.js) : la girouette qui suit le vent, les ailes du petit
// moulin, la balançoire qui se balance, les oiseaux qui viennent boire au bain, les pigeons qui tournent autour du
// pigeonnier, les papillons de l'arche et la lanterne qui s'allume le soir. Logique pure, sans 3D
// (tests/levelDecor.test.js) ; les modèles et leurs gestes : src/game/models/yardDecor.js.
// t : les secondes (horloge du jeu) ; wind : la force du vent (gfx.wind, 0,3 brouillard… 2,2 orage) ; calm : « moins
// d'animations » demandé par le téléphone (les gestes restent, tout petits, et les oiseaux ne s'envolent plus).

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => v * v * (3 - 2 * v);

/** Temps où les oiseaux ne viennent pas et où les papillons restent cachés : la pluie, l'orage, la neige. */
export const isWet = (weather) => weather === 'rain' || weather === 'storm' || weather === 'snow';

/**
 * Un oiseau rejoint peu à peu ce que dit son cycle (target, 0 posé… 1 au loin) : au plus rate par seconde. Quand la nuit
 * tombe ou que la pluie arrive, il s'envole (ou revient se poser) au lieu de disparaître d'un coup. now : undefined au
 * premier appel (il prend tout de suite sa place).
 */
export function follow(now, target, dt, rate) {
  if (now === undefined) return target;
  const step = Math.max(0, dt) * rate;
  return now < target ? Math.min(target, now + step) : Math.max(target, now - step);
}

/** Cap de la girouette (radians, autour de y) : le vent tourne lentement, et les rafales la font hésiter. */
export function vaneHeading(t, wind = 1, calm = false) {
  const drift = 0.9 * Math.sin(t * 0.05) + 0.4 * Math.sin(t * 0.013 + 1.3);
  if (calm) return drift;
  return drift + Math.sin(t * (0.9 + wind)) * 0.12 * Math.min(2.5, wind);
}

/** Vitesse des ailes du petit moulin (radians par seconde) : plus il y a de vent, plus elles tournent. */
export const bladeSpeed = (wind = 1, calm = false) => (calm ? 0.3 : 1.2 + 2.4 * Math.min(2.5, Math.max(0, wind)));

const SWING = { period: 2.6, amp: 0.2, calmAmp: 0.04 };

/** Angle de la balançoire (radians, autour de la branche) : un va-et-vient doux que le vent pousse un peu. */
export function swingAngle(t, wind = 1, calm = false) {
  const amp = calm ? SWING.calmAmp : SWING.amp * (0.7 + 0.15 * Math.min(2, wind));
  return amp * Math.sin((t * TAU) / SWING.period);
}

/**
 * Un oiseau qui vient et repart : 1 au loin, 0 posé. Son cycle (period secondes, décalé de phase, de 0 à 1) : il arrive
 * (travel s), reste posé (stay s), repart (travel s), puis reste au loin le reste du temps.
 */
export function visitLift(t, { period, stay, travel, phase = 0 }) {
  const u = ((((t / period + phase) % 1) + 1) % 1) * period;
  if (u < travel) return ease(1 - u / travel);
  if (u < travel + stay) return 0;
  if (u < 2 * travel + stay) return ease((u - travel - stay) / travel);
  return 1;
}

/** Les oiseaux du bain : trois, qui se relaient. */
export const BATH_BIRDS = 3;
const BATH = { period: 18, stay: 9, travel: 1.6 };
/** Vitesse (par seconde) à laquelle un oiseau du bain suit son cycle (follow) : celle de son vol (ease monte à 1,5). */
export const BATH_RATE = 1.5 / BATH.travel;

/**
 * Où en est l'oiseau k du bain : lift (0 posé sur le rebord, 1 au loin, caché), peck (0 à 1 : il boit). La nuit et sous
 * la pluie, ils ne viennent pas ; avec « moins d'animations », ils restent posés le jour, tranquilles.
 */
export function bathBird(t, k, { night = 0, rain = false, calm = false } = {}) {
  if (night > 0.5 || rain) return { lift: 1, peck: 0 };
  if (calm) return { lift: 0, peck: 0 };
  const lift = visitLift(t, { ...BATH, phase: k / BATH_BIRDS + 0.13 * k });
  const peck = lift === 0 ? Math.max(0, Math.sin(t * (3.1 + k * 0.7) + k)) ** 4 : 0;
  return { lift, peck };
}

/** Les pigeons du pigeonnier : posés sur leur planche, puis un tour ou deux autour de la tour. */
export const DOVES = 3;
const DOVE = { period: 26, stay: 13, travel: 2.2, radius: 3.2, speed: 0.75 };
/** Vitesse à laquelle un pigeon suit son cycle (follow) : il rentre se poser en volant quand la nuit tombe. */
export const DOVE_RATE = 1.5 / DOVE.travel;

/**
 * Le pigeon k : lift (0 posé, 1 en vol), angle (radians) de son tour, radius (m). Ils dorment la nuit ; avec « moins
 * d'animations », ils restent posés.
 */
export function doveFlight(t, k, { night = 0, calm = false } = {}) {
  const angle = t * DOVE.speed + (k * TAU) / DOVES;
  if (night > 0.5 || calm) return { lift: 0, angle, radius: DOVE.radius };
  // (vol et posé inversés : le cycle de visite dit « au loin » quand le pigeon tourne)
  const lift = visitLift(t, { period: DOVE.period, stay: DOVE.stay, travel: DOVE.travel, phase: k * 0.29 });
  return { lift, angle, radius: DOVE.radius + 0.4 * Math.sin(t * 0.4 + k) };
}

/** Un papillon de l'arche (k) : décalage (m) autour de son point, et battement des ailes (0 à 1). */
export function butterfly(t, k, calm = false) {
  const s = calm ? 0.15 : 1;
  const a = t * 0.7 * s + k * 2.1;
  return {
    x: Math.sin(a) * 0.9 + 0.25 * Math.sin(a * 2.7),
    y: 0.35 * Math.sin(a * 1.6 + k) + 0.1 * Math.sin(t * 7 * s),
    z: Math.cos(a * 0.8) * 0.45,
    flap: calm ? 0.2 : 0.5 + 0.5 * Math.sin(t * 22 + k),
  };
}

/** Les papillons ne volent que de jour, quand il ne pleut pas et qu'il ne fait pas trop froid. */
export const butterfliesOut = ({ night = 0, rain = false, season = 'summer' } = {}) => night < 0.4 && !rain && season !== 'winter';

/** Éclat de la lanterne (comme les fenêtres, World.updateSky) : éteinte le jour, allumée la nuit. */
export const lanternGlow = (night) => clamp01(night) * 1.9;
