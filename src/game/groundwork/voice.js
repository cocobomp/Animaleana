// Au travail à pied, ta bouche : un claquement de langue pour aller plus vite ou changer de main, un petit bisou pour qu'il
// vienne. De vrais enregistrements ; les autres ordres se donnent du geste (une voix de synthèse sonnait faux : « Ho… »).
import { audio } from '../audio.js';

const CLICK = { family: 'tongue-click', gain: 0.4, every: 0.16 }; // (every : d'un claquement au suivant, s)
const KISS = { family: 'kiss', gain: 0.45 };
/** Ce qu'on fait pour chaque ordre : le son, et combien de fois. */
const CUES = {
  faster: { ...CLICK, times: 2 },
  change: { ...CLICK, times: 1 },
  come: { ...KISS, times: 1 },
  join: { ...KISS, times: 1 },
};

/** Le son d'un ordre ; power 2 : pour le galop, un claquement de plus. Renvoie vrai si on l'a entendu. */
export function say(order, power = 1) {
  const cue = CUES[order];
  const c = audio.ready();
  if (!c || !cue || !audio.gate('groundworkVoice', 0.12)) return false;
  let heard = 0;
  for (let i = 0; i < cue.times + power - 1; i++) {
    heard += audio.sample(audio.sfx, cue.family, { t: c.currentTime + i * (cue.every ?? 0), gain: cue.gain });
  }
  return heard > 0;
}
