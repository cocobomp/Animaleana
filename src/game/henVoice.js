// 🐔 La voix des poules et du coq, fabriquée par le code (Web Audio, comme les voix de repli d'audio.js) : pas de
// fichier à télécharger. Un « cot » est un petit coup de gorge (dent de scie filtrée, qui tombe vite) ; un « codêt »
// monte et tient. Sans son (tests, son coupé, onglet caché), rien ne se passe et rien ne casse.
//
//   cluck('calm')   cot… cot…              (elle picore, tranquille)
//   cluck('proud')  cot cot cot codêêt !   (l'œuf du matin, un œuf posé dans le panier)
//   cluck('fuss')   cot-cot-cot !          (on l'a dérangée trop vite)
//   cluck('crow')   cocoricooo !           (le coq)

import { audio } from './audio.js';

/** Les notes d'un cri : [début (s), fréquence de départ, fréquence d'arrivée, durée (s), force]. */
const CALLS = {
  calm: [[0, 520, 380, 0.09, 0.12], [0.34, 500, 370, 0.09, 0.1]],
  proud: [[0, 560, 400, 0.08, 0.13], [0.16, 560, 400, 0.08, 0.13], [0.32, 580, 410, 0.08, 0.13], [0.5, 520, 900, 0.42, 0.15]],
  fuss: [[0, 700, 480, 0.07, 0.14], [0.1, 720, 500, 0.07, 0.14], [0.2, 740, 500, 0.07, 0.14], [0.3, 760, 520, 0.07, 0.13]],
  crow: [[0, 420, 620, 0.16, 0.13], [0.2, 600, 760, 0.18, 0.14], [0.42, 700, 820, 0.2, 0.14], [0.66, 820, 560, 0.7, 0.15]],
};
/** Le filtre de gorge (Hz) : le coq est plus grave. */
const THROAT = { crow: 1100, default: 1500 };
const ATTACK = 0.01;
const RELEASE = 0.05;
/** Deux cris d'un même poulailler : au moins cet écart (s). */
const GAP = 1.2;

/** Durée d'un cri (s). */
export const callLength = (kind) => {
  const notes = CALLS[kind] ?? CALLS.calm;
  return Math.max(...notes.map(([at, , , dur]) => at + dur));
};

/**
 * Fait caqueter une poule (ou chanter le coq). gain : 0 à 1 (la distance). pitch : un peu plus haut ou plus bas
 * (chaque poule a sa voix). Renvoie true si le cri a été joué.
 */
export function cluck(kind = 'calm', { gain = 1, pitch = 1 } = {}) {
  const c = audio.ready?.();
  if (!c || !audio.gate(`hen-${kind}`, GAP)) return false;
  const notes = CALLS[kind] ?? CALLS.calm;
  const t0 = c.currentTime;
  const v = Math.max(0, Math.min(1, gain));
  for (const [at, f0, f1, dur, force] of notes) {
    audio.tone(audio.sfx, {
      type: 'sawtooth',
      f: f0 * pitch,
      curve: [[dur, f1 * pitch]],
      dur,
      gain: force * v,
      t: t0 + at,
      attack: ATTACK,
      release: RELEASE,
      filter: { type: 'bandpass', f: (THROAT[kind] ?? THROAT.default) * pitch, q: 1.4 },
    });
  }
  return true;
}
