// Au travail à pied, le claquement de langue : plus vite, ou change de main. Les autres ordres se donnent du geste, et
// c'est le cheval qui répond : une voix de synthèse sonnait faux (« Ho… », « viens »).
import { audio } from '../audio.js';

/** Un claquement de langue : un « toc » de bouche creuse, très court. */
function click(t, f, gain) {
  audio.burst(audio.sfx, { t, dur: 0.03, gain: gain * 1.6, attack: 0.001, filter: { type: 'bandpass', f, q: 5 }, decay: 'exp' });
  audio.tone(audio.sfx, { t, type: 'sine', f: f * 0.72, curve: [[0.028, f * 0.4]], dur: 0.034, gain, attack: 0.001, release: 0.018 });
}

const SAY = {
  faster: (t, power) => {
    click(t, 1750, 0.14);
    click(t + 0.15, 1950, 0.17);
    if (power > 1) click(t + 0.29, 2150, 0.2);
  },
  change: (t) => click(t, 1500, 0.13),
};

/** Claque la langue pour un ordre ; power 2 : pour le galop, un clic de plus. Renvoie vrai si on l'a entendu. */
export function say(cue, power = 1) {
  const c = audio.ready();
  if (!c || !SAY[cue] || !audio.gate('groundworkVoice', 0.12)) return false;
  SAY[cue](c.currentTime + 0.01, power);
  return true;
}
