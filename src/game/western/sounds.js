// Les bruits du western, joués par le moteur sonore du jeu (src/game/audio.js) : la cloche du départ, la tôle d'un tonneau,
// le sable de l'arrêt glissé, la boucle du lasso qui siffle à chaque tour, la corde qui se tend. Muets sans son.

/** Appelle fn(moteur, sortie, maintenant) si le son est prêt. */
function play(audio, fn) {
  const ctx = audio?.ready?.();
  if (ctx) fn(audio, audio.sfx, ctx.currentTime);
}

export const startBell = (audio) => play(audio, (a, out, t) => {
  a.bell(out, 932, { t, gain: 0.16, decay: 0.9 });
  a.bell(out, 1397, { t: t + 0.09, gain: 0.1, decay: 0.7 });
});

/** La tôle qui résonne : un choc sourd et deux partiels graves. */
export const drumHit = (audio) => play(audio, (a, out, t) => {
  a.burst(out, { t, dur: 0.22, gain: 0.4, attack: 0.002, filter: { type: 'lowpass', f: 1400, q: 2, to: 220 }, decay: 'exp' });
  for (const [f, gain, dur] of [[118, 0.3, 0.5], [187, 0.16, 0.38], [311, 0.07, 0.26]]) a.tone(out, { t, type: 'triangle', f, dur, gain, attack: 0.003, release: dur * 0.9 });
});
export const drumLands = (audio) => play(audio, (a, out, t) => {
  a.burst(out, { t, dur: 0.18, gain: 0.3, attack: 0.002, filter: { type: 'lowpass', f: 700, q: 1.5, to: 140 }, decay: 'exp' });
  a.tone(out, { t, type: 'triangle', f: 96, dur: 0.32, gain: 0.22, attack: 0.003, release: 0.28 });
});

export const cheers = (audio, gain = 0.5) => play(audio, (a, out) => a.sample(out, 'applause', { gain }));

export const sandSlide = (audio) => play(audio, (a, out, t) => {
  a.burst(out, { t, dur: 1.15, gain: 0.3, attack: 0.05, filter: { type: 'bandpass', f: 1900, q: 0.7, to: 480 }, decay: 'exp' });
});

/** Un tour de boucle : l'air siffle, plus aigu et plus fort quand elle tourne vite (power : 0 à 1). */
export const ropeWhirl = (audio, power, turn) => play(audio, (a, out, t) => {
  const f = 520 + 620 * power;
  a.burst(out, { t, dur: turn * 0.8, gain: 0.05 + 0.11 * power, attack: turn * 0.32, filter: { type: 'bandpass', f, q: 3.2, to: f * 0.62 } });
});
export const ropeThrow = (audio) => play(audio, (a, out, t) => {
  a.burst(out, { t, dur: 0.42, gain: 0.2, attack: 0.05, filter: { type: 'bandpass', f: 1500, q: 1.6, to: 420 }, decay: 'exp' });
});
export const ropeTight = (audio) => play(audio, (a, out, t) => {
  a.tone(out, { t, type: 'triangle', curve: [[0, 150], [0.09, 235]], f: 150, dur: 0.2, gain: 0.2, attack: 0.004, release: 0.12 });
  a.burst(out, { t, dur: 0.12, gain: 0.16, attack: 0.002, filter: { type: 'bandpass', f: 2400, q: 2 }, decay: 'exp' });
});
export const ropeLands = (audio) => play(audio, (a, out, t) => {
  a.burst(out, { t, dur: 0.16, gain: 0.13, attack: 0.004, filter: { type: 'lowpass', f: 620, q: 1, to: 160 }, decay: 'exp' });
});
export const gateLatch = (audio) => play(audio, (a, out, t) => {
  a.burst(out, { t, dur: 0.06, gain: 0.26, attack: 0.001, filter: { type: 'bandpass', f: 2600, q: 4 }, decay: 'exp' });
  a.tone(out, { t: t + 0.16, type: 'sawtooth', curve: [[0, 210], [0.35, 168], [0.7, 232]], f: 210, dur: 0.75, gain: 0.025, attack: 0.08, release: 0.3, filter: { type: 'bandpass', f: 900, q: 5 } });
});
