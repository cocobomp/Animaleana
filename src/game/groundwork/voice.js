// Ta voix, au travail à pied : le claquement de langue (plus vite), le « Ho… » grave et long (doucement, stop), le petit
// bisou (viens), le « tss » léger (recule, les hanches). Fabriqués avec les briques de src/game/audio.js.
import { audio } from '../audio.js';

/** Un claquement de langue : un « toc » de bouche creuse, très court. */
function click(t, f, gain) {
  audio.burst(audio.sfx, { t, dur: 0.03, gain: gain * 1.6, attack: 0.001, filter: { type: 'bandpass', f, q: 5 }, decay: 'exp' });
  audio.tone(audio.sfx, { t, type: 'sine', f: f * 0.72, curve: [[0.028, f * 0.4]], dur: 0.034, gain, attack: 0.001, release: 0.018 });
}

/** Une voix douce qui tient une note : f, puis curve ; deux formants pour qu'elle ait une bouche. */
function hum(t, { f, curve, dur, gain, mouth }) {
  for (const [k, m] of mouth.entries()) {
    audio.tone(audio.sfx, { t, type: 'sawtooth', f, curve, dur, gain: gain / (k + 1), attack: 0.07, release: 0.16, filter: { type: 'bandpass', f: m, q: 6 } });
  }
}

const SAY = {
  faster: (t, power) => {
    click(t, 1750, 0.14);
    click(t + 0.15, 1950, 0.17);
    if (power > 1) click(t + 0.29, 2150, 0.2);
  },
  slower: (t) => hum(t, { f: 232, curve: [[0.2, 224], [0.5, 188]], dur: 0.55, gain: 0.34, mouth: [430, 780] }),
  halt: (t) => hum(t, { f: 226, curve: [[0.25, 218], [0.8, 164]], dur: 0.85, gain: 0.4, mouth: [430, 780] }),
  change: (t) => {
    click(t, 1500, 0.13);
    hum(t + 0.12, { f: 250, curve: [[0.16, 318], [0.34, 276]], dur: 0.36, gain: 0.26, mouth: [520, 1150] });
  },
  come: (t) => {
    // (un petit bisou, puis une voix qui monte : « allez, viens »)
    audio.burst(audio.sfx, { t, dur: 0.09, gain: 0.2, attack: 0.03, filter: { type: 'bandpass', f: 1500, q: 3, to: 3400 }, decay: 'exp' });
    hum(t + 0.16, { f: 262, curve: [[0.14, 300], [0.34, 392]], dur: 0.38, gain: 0.26, mouth: [380, 1900] });
  },
  soft: (t) => audio.burst(audio.sfx, { t, dur: 0.14, gain: 0.08, attack: 0.02, filter: { type: 'highpass', f: 3800, q: 0.7 }, decay: 'exp' }),
};

/** Dit un ordre ; power 2 : pour le galop, un clic de plus. Renvoie vrai si on l'a entendu. */
export function say(cue, power = 1) {
  const c = audio.ready();
  if (!c || !SAY[cue] || !audio.gate('groundworkVoice', 0.12)) return false;
  SAY[cue](c.currentTime + 0.01, power);
  return true;
}
