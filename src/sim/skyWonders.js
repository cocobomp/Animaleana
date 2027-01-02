// 🌈 Les merveilles du ciel : l'arc-en-ciel après la pluie. Logique pure (tests/skyWonders.test.js) ; dessiné par
// src/game/rainbow.js (World.showRainbow), noté par le jeu (src/game/Game.js watchRainbow : le souvenir 'firstRainbow').
//
// Comme pour de vrai : il faut que la pluie vienne de s'arrêter (la tranche de météo d'avant : pluie ou orage ; celle
// de maintenant : dégagé ou nuageux), et un soleil ni couché ni trop haut (l'arc est à 42° à l'opposé du soleil : un
// soleil plus haut que 42° le cache sous l'horizon). Il ne dure pas : moins d'une heure de jeu après la pluie.

/** Réglages : la hauteur du soleil (degrés), la durée (minutes de jeu), la force par temps nuageux. */
export const RAINBOW = {
  sunMin: 3,
  sunMax: 42,
  minutes: 60,
  fadeIn: 8, // (il apparaît doucement…)
  fadeOut: 25, // (… et s'efface pendant le dernier quart d'heure et quelques)
  sunSoft: 4, // (degrés : il pâlit quand le soleil approche d'une des deux limites)
  cloudy: 0.65,
};

const WET = ['rain', 'storm'];
const DRY = ['clear', 'cloudy'];

/**
 * Y a-t-il un arc-en-ciel ? prevWeather : la météo d'avant (la tranche de 6 h d'avant, ou celle que la pluie vient de
 * quitter) ; weather : celle de maintenant ; sunElevDeg : la hauteur du soleil (degrés) ; minutesIntoBlock : depuis
 * combien de minutes de jeu la pluie s'est arrêtée (le début de la tranche).
 */
export function rainbowAt({ prevWeather, weather, sunElevDeg, minutesIntoBlock }) {
  if (!WET.includes(prevWeather) || !DRY.includes(weather)) return false;
  if (!(sunElevDeg > RAINBOW.sunMin && sunElevDeg < RAINBOW.sunMax)) return false;
  return minutesIntoBlock >= 0 && minutesIntoBlock < RAINBOW.minutes;
}

const ramp = (x) => Math.min(1, Math.max(0, x));

/** Sa force, de 0 à 1 (mêmes données que rainbowAt) : il arrive, reste, puis s'efface ; plus pâle sous les nuages. */
export function rainbowStrength(s) {
  if (!rainbowAt(s)) return 0;
  const { sunElevDeg: e, minutesIntoBlock: m } = s;
  const time = Math.min(ramp(m / RAINBOW.fadeIn), ramp((RAINBOW.minutes - m) / RAINBOW.fadeOut));
  const sun = Math.min(ramp((e - RAINBOW.sunMin) / RAINBOW.sunSoft), ramp((RAINBOW.sunMax - e) / RAINBOW.sunSoft));
  return time * sun * (s.weather === 'cloudy' ? RAINBOW.cloudy : 1);
}

/**
 * Le ciel vu pendant la partie (src/game/Game.js updateWeather, à chaque nouvelle clé de météo) : was, l'état d'avant
 * (ou null) ; place : le lieu du ciel ; block : le numéro de la tranche de 6 h (jour × 4 + tranche) ; weather : la météo
 * de maintenant ; clock : maintenant, et blockStart : le début de la tranche (minutes de jeu). Renvoie le nouvel état :
 * known (on a vu la tranche commencer, ou la météo changer : la tranche d'avant tirée au sort ne compte plus) et ended
 * ({ weather, at } : la météo qui vient de cesser, et quand). Un saut de plusieurs tranches (un dodo, un voyage), un
 * autre lieu ou une autre partie : on ne sait plus rien.
 */
export function followSky(was, { place, block, weather, clock, blockStart }) {
  const seen = !!was && was.place === place && block >= was.block && block - was.block <= 1;
  if (!seen) return { place, block, weather, known: false, ended: null };
  const isNewBlock = block > was.block;
  const changed = was.weather !== weather;
  // (une nouvelle tranche : le temps a changé à son début, même si on l'a vu un peu après, au retour d'un petit boulot)
  const ended = changed ? { weather: was.weather, at: isNewBlock ? blockStart : clock } : was.ended;
  return { place, block, weather, known: was.known || isNewBlock || changed, ended };
}

/**
 * Pour rainbowAt : la météo d'avant et depuis combien de minutes elle a cessé. state : followSky ; previous() : la
 * tranche d'avant tirée au sort (src/sim/places.js previousWeather), seulement si on n'a rien vu (une partie ouverte
 * juste après la pluie a aussi son arc-en-ciel). Vu sans changement : pas de « météo d'avant ».
 */
export function rainbowSince(state, { clock, blockStart, previous }) {
  if (state?.ended) return { prevWeather: state.ended.weather, minutesIntoBlock: clock - state.ended.at };
  if (state?.known) return { prevWeather: null, minutesIntoBlock: clock - blockStart };
  return { prevWeather: previous(), minutesIntoBlock: clock - blockStart };
}

/** Assez net pour qu'on le remarque (le toast, le souvenir 'firstRainbow' et sa photo). */
export const RAINBOW_SEEN = 0.5;
