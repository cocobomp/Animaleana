// 🎥 Les vues à cheval : derrière le cheval, entre ses oreilles (on voit l'encolure et les oreilles qui bougent), ou de
// côté. Le bouton 🎥 passe de l'une à l'autre, à la ferme comme en balade ; le choix est gardé dans la partie
// (profile.settings.rideView). Logique pure (tests/rideViews.test.js) ; la caméra : src/game/rideCamera.js.

export const RIDE_VIEWS = ['behind', 'ears', 'side'];
export const DEFAULT_RIDE_VIEW = 'behind';

/** La vue gardée (une vieille partie, ou une valeur inconnue : derrière le cheval). */
export function savedRideView(settings) {
  const v = settings?.rideView;
  return RIDE_VIEWS.includes(v) ? v : DEFAULT_RIDE_VIEW;
}

/** La vue suivante (après « de côté », on revient derrière). */
export function nextRideView(view) {
  const i = RIDE_VIEWS.indexOf(view);
  return RIDE_VIEWS[(i + 1) % RIDE_VIEWS.length];
}

// Vues de la balade (src/game/TrailView.js : 'behind', 'rider' en selle, 'side' qui tourne autour).
const TRAIL_MODE = { behind: 'behind', ears: 'rider', side: 'side' };

export const trailModeOf = (view) => TRAIL_MODE[view] ?? TRAIL_MODE[DEFAULT_RIDE_VIEW];

export function viewOfTrailMode(mode) {
  return RIDE_VIEWS.find((v) => TRAIL_MODE[v] === mode) ?? DEFAULT_RIDE_VIEW;
}

/** Ce que la caméra de la ferme doit faire pour cette vue : { mode: 'first' | 'third', side }. */
export function rigOfView(view) {
  return { mode: view === 'ears' ? 'first' : 'third', side: view === 'side' };
}

// 👂 En selle, le cheval écoute son cavalier : de temps en temps une oreille pivote vers l'arrière, puis revient (une
// fois l'une, une fois l'autre, parfois les deux). Sans hasard : la même animation à chaque fois.
export const LISTEN = { period: 5.5, hold: 1.6, both: 3 };

/** Part (0 à 1) de l'oreille ear (0 gauche, 1 droite) tournée vers le cavalier au temps t (s) ; k : décalage du cheval. */
export function riderListen(t, ear, k = 0) {
  const u = t + k * 2.3;
  const cycle = Math.floor(u / LISTEN.period);
  const phase = u - cycle * LISTEN.period;
  if (phase >= LISTEN.hold) return 0;
  const mine = cycle % LISTEN.both === 2 || cycle % 2 === ear;
  return mine ? Math.sin((Math.PI * phase) / LISTEN.hold) : 0;
}
