// 🌅 La durée du jour selon la saison : en hiver la nuit tombe tôt (vers 17 h) et le jour se lève tard, en été le
// jour dure longtemps (nuit vers 22 h). Le lever et le coucher avancent un peu chaque jour (une courbe en cosinus sur
// l'année), d'après la vraie date (comme la saison du jeu, src/sim/time.js seasonOf) et la latitude du lieu : à
// l'envers dans l'hémisphère sud, presque rien près de l'équateur.
// Logique pure (tests/daylight.test.js). Utilisée par le ciel (src/game/World.js updateSky), la nuit des animaux
// (src/sim/time.js isNight), les lumières et l'ambiance des soins (src/game/care/setting.js).

/** Les réglages du soleil (heures de 0 à 24, angles en degrés). */
export const SUN = {
  equinoxRise: 7, // lever aux équinoxes
  equinoxSet: 19.5, // coucher aux équinoxes
  riseSwing: 1.5, // le lever avance (été) ou recule (hiver) d'autant
  setSwing: 2.5, // le coucher recule (été) ou avance (hiver) d'autant
  refLat: 49, // latitude où l'écart est celui ci-dessus (la Normandie de la ferme)
  maxLatK: 1.25, // au plus loin du nord ou du sud : écart ×1,25
  earliestRise: 4.5,
  latestSet: 23,
  twilight: 0.25, // crépuscule : la nuit commence un quart d'heure après le coucher
  solsticeDay: 171, // 21 juin (jour de l'année, 0 = 1er janvier)
  yearDays: 365,
  minNoonElev: 24, // en hiver, le soleil reste assez haut pour que la ferme soit claire à midi
  maxNoonElev: 72,
  nightDepth: 50, // le soleil descend jusqu'à 50° sous l'horizon au milieu de la nuit
  morningHours: 4, // « matin » : les 4 heures après le lever (au plus jusqu'à 10 h 30)
  morningEnd: 10.5,
  eveningHours: 4, // « soir » : les 4 heures avant le coucher (au plus tôt à 16 h)
  eveningStart: 16,
};

const MS_PER_DAY = 86400000;
const TILT = 23.44; // inclinaison de la Terre (°)
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Le jour de l'année (0 = 1er janvier). */
export function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 1);
  return Math.floor((date - start) / MS_PER_DAY);
}

/** -1 au cœur de l'hiver, +1 au cœur de l'été (dans l'hémisphère du lieu), presque 0 près de l'équateur. */
export function seasonSwing(date, lat = SUN.refLat) {
  const k = clamp(Math.abs(lat) / SUN.refLat, 0, SUN.maxLatK) * Math.sign(lat || 1);
  return Math.cos(((dayOfYear(date) - SUN.solsticeDay) / SUN.yearDays) * Math.PI * 2) * k;
}

/** Lever et coucher du soleil (heures) ce jour-là à cette latitude : { sunrise, sunset, swing, noonElev }. */
export function sunTimes(date = new Date(), lat = SUN.refLat) {
  const swing = seasonSwing(date, lat);
  const sunrise = Math.max(SUN.earliestRise, SUN.equinoxRise - SUN.riseSwing * swing);
  const sunset = Math.min(SUN.latestSet, SUN.equinoxSet + SUN.setSwing * swing);
  const real = 90 - Math.abs(lat) + TILT * clamp(swing, -1, 1);
  const noonElev = clamp(real, SUN.minNoonElev, SUN.maxNoonElev);
  return { sunrise, sunset, swing, noonElev };
}

/** La nuit (les animaux dorment, les lampes s'allument) : du crépuscule à l'aube. */
export function isNightAt(hour, sun) {
  const h = ((hour % 24) + 24) % 24;
  return h < sun.sunrise - SUN.twilight || h >= sun.sunset + SUN.twilight;
}

/**
 * Hauteur et direction du soleil (degrés) à cette heure : il se lève à l'est (90°) au lever, culmine au milieu du
 * jour, se couche à l'ouest (270°) ; la nuit, il passe sous l'horizon (la lune prend le relais, World.js).
 */
export function sunAngles(hour, sun) {
  const h = ((hour % 24) + 24) % 24;
  const dayLen = sun.sunset - sun.sunrise;
  if (h >= sun.sunrise && h <= sun.sunset) {
    const phase = ((h - sun.sunrise) / dayLen) * Math.PI;
    return { elev: sun.noonElev * Math.sin(phase), azim: 90 + (phase / Math.PI) * 180 };
  }
  const nightLen = 24 - dayLen;
  const since = (h - sun.sunset + 24) % 24;
  const phase = Math.PI + (since / nightLen) * Math.PI;
  return { elev: SUN.nightDepth * Math.sin(phase), azim: 90 + (phase / Math.PI) * 180 };
}

const FIRST_DAY = { earliest: 8, afterSunrise: 1.5, step: 0.5 }; // (heures)

/** L'heure où commence une nouvelle partie : 8 h, ou plus tard en hiver, une fois le soleil levé (à la demi-heure). */
export function firstHour(sun) {
  const lit = Math.round((sun.sunrise + FIRST_DAY.afterSunrise) / FIRST_DAY.step) * FIRST_DAY.step;
  return Math.max(FIRST_DAY.earliest, lit);
}

/** Le moment de la journée des soins ('nuit', 'matin', 'jour', 'soir'), selon la saison. */
export function careTimeOf(hour, sun) {
  const h = ((hour % 24) + 24) % 24;
  if (isNightAt(h, sun)) return 'nuit';
  if (h < Math.min(sun.sunrise + SUN.morningHours, SUN.morningEnd)) return 'matin';
  if (h < Math.max(sun.sunset - SUN.eveningHours, SUN.eveningStart)) return 'jour';
  return 'soir';
}

// (un calcul par minute réelle et par lieu suffit : le lever et le coucher ne changent qu'un peu d'un jour à l'autre)
const CACHE_MS = 60000;
let cached = null;

/** Lever et coucher du soleil aujourd'hui dans ce lieu (src/sim/places.js : sa latitude ; sans lieu, la ferme). */
export function sunOfPlace(place, now = Date.now()) {
  const lat = place?.lat ?? SUN.refLat;
  if (cached && cached.lat === lat && now - cached.at < CACHE_MS) return cached.sun;
  cached = { lat, at: now, sun: sunTimes(new Date(now), lat) };
  return cached.sun;
}
