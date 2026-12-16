import { isNightAt } from './daylight.js';

// Le temps du jeu ne passe que pendant qu'on joue.
// Par défaut 1 jour de jeu = 30 minutes réelles (réglable) ; 1 an d'animal = 12 jours de jeu.

// Durée réelle d'une journée de jeu selon le réglage « Vitesse du temps ».
export const TIME_SPEEDS = { slow: 3600, normal: 1800, fast: 600 };
export const REAL_SECONDS_PER_GAME_DAY = TIME_SPEEDS.normal;
export const minutesPerSecond = (speed = 'normal') => (24 * 60) / (TIME_SPEEDS[speed] ?? TIME_SPEEDS.normal);
export const GAME_MINUTES_PER_REAL_SECOND = (24 * 60) / REAL_SECONDS_PER_GAME_DAY;
export const DAYS_PER_YEAR = 12;

export const dayOf = (minutes) => Math.floor(minutes / 1440) + 1;
export const hourOf = (minutes) => (minutes % 1440) / 60;
// (sun : le lever et le coucher du jour, src/sim/daylight.js sunTimes — la nuit tombe tôt en hiver, tard en été ;
// sans lui, la nuit d'avant, de 21 h à 6 h 30)
const LEGACY_SUN = { sunrise: 6.75, sunset: 20.75 };
export const isNight = (minutes, sun = LEGACY_SUN) => isNightAt(hourOf(minutes), sun);

export function formatClock(minutes) {
  const total = Math.floor(minutes % 1440);
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function seasonOf(date = new Date()) {
  const m = date.getMonth();
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
}
