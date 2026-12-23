// ❄️ L'hiver se voit à la ferme : la neige qui tombe tient au sol (elle blanchit l'herbe peu à peu, puis fond
// quand il fait doux, plus vite sous la pluie), et les matins de gel, l'herbe est givrée jusqu'à ce que le soleil
// la réchauffe. Logique pure (tests/snowCover.test.js) ; le sol blanc est dessiné par src/game/World.js (gfx.snow).

export const SNOW = {
  fallPerHour: 0.45, // part du sol couverte en plus par heure de neige
  meltPerDegreeHour: 0.025, // fonte par degré au-dessus de zéro et par heure
  rainMelt: 0.25, // la pluie fait fondre en plus (par heure)
  frostBelow: 1, // givre quand il fait au plus 1 °C
  frostMax: 0.35, // le givre ne blanchit que légèrement (l'herbe reste verte dessous)
  frostAfterSunrise: 3, // il disparaît dans les 3 heures après le lever du soleil
  settled: 0.56, // vieille neige du plein hiver, même quand il ne neige pas (la pluie en emporte settledRain)
  settledRain: 0.5,
  settledFrom: -0.62, // place dans l'année (daylight.js seasonSwing, -1 au solstice d'hiver) où elle commence…
  settledFull: -0.85, // … et où elle est pleine : de décembre à la fin de janvier
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** La part du sol couverte de neige après hours heures de ce temps (0 à 1). */
export function snowStep(cover, { weather, temperature, hours }) {
  if (hours <= 0) return cover;
  if (weather === 'snow') return clamp01(cover + SNOW.fallPerHour * hours);
  const warm = Math.max(0, temperature) * SNOW.meltPerDegreeHour;
  const rain = weather === 'rain' || weather === 'storm' ? SNOW.rainMelt : 0;
  return clamp01(cover - (warm + rain) * hours);
}

/** Le givre (0 à SNOW.frostMax) : en hiver, quand il gèle, la nuit et le matin. */
export function frostOf({ season, temperature, hour, sun }) {
  if (season !== 'winter' || temperature > SNOW.frostBelow) return 0;
  const thaw = sun.sunrise + SNOW.frostAfterSunrise;
  if (hour >= thaw && hour < sun.sunset) return 0;
  const cold = clamp01((SNOW.frostBelow - temperature) / 3 + 0.4);
  // (le matin, il s'efface peu à peu à mesure que le soleil monte)
  const fade = hour >= sun.sunrise && hour < thaw ? 1 - (hour - sun.sunrise) / SNOW.frostAfterSunrise : 1;
  return SNOW.frostMax * cold * fade;
}

/**
 * La vieille neige (0 à SNOW.settled) : au cœur de l'hiver, une fine couche tient à la ferme, pour les yeux seulement
 * (elle ne change ni les pas ni le pâturage). sun.swing : la place du jour dans l'année (src/sim/daylight.js).
 */
export function settledSnow({ season, sun, weather }) {
  if (season !== 'winter') return 0;
  const heart = clamp01(((sun?.swing ?? 0) - SNOW.settledFrom) / (SNOW.settledFull - SNOW.settledFrom));
  const rain = weather === 'rain' || weather === 'storm' ? SNOW.settledRain : 0;
  return SNOW.settled * heart * (1 - rain);
}

/** Le blanc du sol : le plus fort de la neige tombée, du givre et de la vieille neige. */
export const groundWhite = (snow, frost, settled = 0) => Math.max(snow, frost, settled);
