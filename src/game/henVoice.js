// 🐔 La voix des poules et du coq : de vrais enregistrements (audioSamples.js). Sans son (tests, son coupé, onglet caché,
// fichier pas encore arrivé), rien ne se passe et rien ne casse.
//
//   cluck('calm')   cot… cot…              (elle picore, tranquille)
//   cluck('proud')  cot cot cot codêêt !   (l'œuf du matin, un œuf posé dans le panier)
//   cluck('fuss')   cot-cot-cot !          (on l'a dérangée trop vite)
//   cluck('crow')   cocoricooo !           (le coq)

import { audio } from './audio.js';

const CALLS = {
  calm: { family: 'hen-calm', gain: 0.3 },
  proud: { family: 'hen-proud', gain: 0.32 },
  fuss: { family: 'hen-fuss', gain: 0.36 },
  crow: { family: 'rooster', gain: 0.3 },
};
/** Deux cris d'un même poulailler : au moins cet écart (s). */
const GAP = 1.2;

/**
 * Fait caqueter une poule (ou chanter le coq). gain : 0 à 1 (la distance). pitch : un peu plus haut ou plus bas
 * (chaque poule a sa voix). Renvoie true si le cri a été joué.
 */
export function cluck(kind = 'calm', { gain = 1, pitch = 1 } = {}) {
  if (!audio.ready?.() || !audio.gate(`hen-${kind}`, GAP)) return false;
  const call = CALLS[kind] ?? CALLS.calm;
  return audio.sample(audio.sfx, call.family, { gain: call.gain * Math.max(0, Math.min(1, gain)), rate: pitch }) > 0;
}
