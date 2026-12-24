// 🔊 Les bruits de la route et de la ville : portières, klaxon, cloches des vaches, passage à niveau, canards, train.

import { audio } from '../audio.js';

const HORN = [392, 494]; // (Hz) : deux notes gentilles
const COWBELLS = [410, 470, 540, 620];
const CROSSING = 880;

/** Joue play(contexte, sortie, maintenant) si le son est prêt. */
function sound(play) {
  const c = audio.ready();
  if (c) play(c, audio.sfx, c.currentTime);
}

/** Une portière ou un hayon qui se ferme : un choc sourd, feutré. */
export const doorThunk = (gain = 0.3) => sound((c, out, t) => {
  audio.tone(out, { f: 120, curve: [[0.09, 58]], dur: 0.14, gain, t, attack: 0.003, release: 0.1 });
  audio.burst(out, { dur: 0.07, gain: gain * 0.5, t, filter: { type: 'lowpass', f: 900 } });
});

/** Un loquet (la caisse du chat). */
export const latch = () => sound((c, out, t) => {
  audio.burst(out, { dur: 0.03, gain: 0.16, t, filter: { type: 'bandpass', f: 2600, q: 3 } });
  audio.burst(out, { dur: 0.04, gain: 0.12, t: t + 0.07, filter: { type: 'bandpass', f: 1800, q: 3 } });
});

export const horn = () => sound((c, out, t) => {
  for (const at of [0, 0.19]) for (const f of HORN) audio.tone(out, { type: 'triangle', f, dur: at ? 0.3 : 0.13, gain: 0.1, t: t + at, attack: 0.012, release: 0.05 });
});

export const cowbell = (i = 0, gain = 0.05) => sound((c, out, t) => {
  const f = COWBELLS[i % COWBELLS.length];
  audio.tone(out, { type: 'triangle', f, dur: 0.22, gain, t, attack: 0.002, release: 0.18 });
  audio.tone(out, { type: 'square', f: f * 2.71, dur: 0.07, gain: gain * 0.16, t, attack: 0.001, release: 0.05 });
});

export const crossingBell = () => sound((c, out, t) => audio.bell(out, CROSSING, { t, gain: 0.07, decay: 0.4 }));

export const trainWhistle = () => sound((c, out, t) => {
  for (const [at, dur] of [[0, 0.22], [0.32, 0.5]]) for (const f of [523, 659]) audio.tone(out, { type: 'triangle', f, dur, gain: 0.05, t: t + at, attack: 0.03, release: 0.09 });
});

/** Les roues sur les rails. */
export const trainWheels = () => sound((c, out, t) => {
  for (const at of [0, 0.09]) audio.burst(out, { dur: 0.06, gain: 0.12, t: t + at, filter: { type: 'lowpass', f: 420 } });
});

export const quack = (isSmall = false) => sound((c, out, t) => {
  const f = isSmall ? 1500 + Math.random() * 500 : 430 + Math.random() * 60;
  audio.tone(out, { type: isSmall ? 'sine' : 'sawtooth', f, curve: [[0.05, f * 1.15], [0.12, f * 0.8]], dur: isSmall ? 0.08 : 0.15, gain: isSmall ? 0.03 : 0.045, t, attack: 0.008, release: 0.05 });
});
