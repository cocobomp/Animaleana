// Corps de race des chiens réalistes : comme les têtes (dogForme.js), des formes mélangées par gabarit — « muscle:0.8
// berger:0.2 » —, mais décrites ici par quelques masses (poitrail, garrot, encolure, rein, ventre, cuisse) qui gonflent
// ou creusent la peau au repos. Rien de plus dans les GLB, ni sommet, ni os déplacé : animations et robes inchangées.
import { parseForme } from './dogForme.js';

/** Part des masses gardée par un chiot (silhouette ronde, peu de muscles). */
const PUPPY_SHARE = 0.35;

// Masse : centre `at` et rayons `r` dans le repère du tronc — écart au milieu (1 : flanc), hauteur (0 ventre, 1 dos),
// longueur (0 hanche, 1 épaule) — ; `d`, déplacement (dehors, haut, avant) en part de la hauteur du tronc.
export const CORPS = {
  // boxer, dogue, rottweiler : épaules et cuisses saillantes, encolure épaisse, poitrine profonde, ventre relevé
  muscle: [
    { at: [0.9, 0.55, 1.0], r: [0.9, 0.6, 0.4], d: [0.16, 0, 0.05] },
    { at: [0, 1.0, 0.85], r: [0.9, 0.45, 0.35], d: [0, 0.09, 0] },
    { at: [0.6, 1.35, 1.25], r: [1.1, 0.6, 0.4], d: [0.14, 0.09, 0] },
    { at: [0, 0.2, 1.0], r: [1.1, 0.8, 0.55], d: [0, -0.08, 0.06] },
    { at: [0, 0, 0.25], r: [1.6, 0.6, 0.4], d: [0, 0.2, 0] },
    { at: [0, 1.0, 0.25], r: [1.5, 0.5, 0.5], d: [0, 0.1, 0] },
    { at: [1, 0.5, 0.42], r: [0.8, 0.6, 0.3], d: [-0.09, 0, 0] },
    { at: [1, 0.3, -0.05], r: [0.9, 0.7, 0.38], d: [0.16, 0, -0.13] },
  ],
  // bouledogue, carlin : poitrail très large, encolure courte et forte, rein un peu voûté, croupe légère
  trapu: [
    { at: [0.8, 0.35, 0.9], r: [1.3, 0.9, 0.7], d: [0.07, 0, 0.04] },
    { at: [0, 0.5, 1.3], r: [1.4, 0.8, 0.5], d: [0, 0, 0.12] },
    { at: [0.6, 1.0, 1.05], r: [1.4, 0.7, 0.45], d: [0.03, 0.08, 0] },
    { at: [0, 1.0, 0.45], r: [1.5, 0.6, 0.6], d: [0, 0.13, 0] },
    { at: [0, 0, 0.1], r: [1.6, 0.6, 0.45], d: [0, 0.05, 0] },
    { at: [1, 0.3, -0.05], r: [1.0, 0.8, 0.4], d: [0.12, 0, -0.04] },
  ],
  // bergers : garrot haut, avant-poitrine marquée, croupe avalée, cuisse large et très en arrière
  berger: [
    { at: [0, 1.0, 0.7], r: [1.2, 0.6, 0.7], d: [0, 0.1, 0] },
    { at: [0, 0.4, 1.3], r: [1.1, 0.6, 0.4], d: [0, -0.04, 0.18] },
    { at: [0, 1.0, 0], r: [1.3, 0.5, 0.45], d: [0, -0.05, 0] },
    { at: [0, 0, 0.25], r: [1.6, 0.6, 0.4], d: [0, 0.16, 0] },
    { at: [0.9, 0.2, -0.1], r: [1.0, 0.7, 0.4], d: [0.09, 0, -0.18] },
  ],
  // retrievers, chiens courants : côtes rondes, poitrine descendue, rein droit et plein, bonnes cuisses
  sport: [
    { at: [0, 0.2, 0.9], r: [1.1, 0.8, 0.55], d: [0, -0.08, 0.06] },
    { at: [1, 0.5, 0.65], r: [0.9, 0.7, 0.4], d: [0.09, 0, 0] },
    { at: [0, 1.0, 0.3], r: [1.5, 0.6, 0.6], d: [0, 0.13, 0] },
    { at: [0, 0, 0.2], r: [1.6, 0.6, 0.35], d: [0, 0.09, 0] },
    { at: [1, 0.3, -0.05], r: [0.9, 0.7, 0.38], d: [0.11, 0, -0.11] },
  ],
  // lévriers : rein voussé, cuisses longues et sèches, encolure fine
  levrier: [
    { at: [0, 1.0, 0.35], r: [1.5, 0.5, 0.5], d: [0, 0.16, 0] },
    { at: [0, 0.2, 0.95], r: [1.1, 0.8, 0.55], d: [0, -0.08, 0.06] },
    { at: [0, 0, 0.2], r: [1.6, 0.6, 0.4], d: [0, 0.13, 0] },
    { at: [1, 0.3, -0.05], r: [0.9, 0.7, 0.38], d: [0.16, 0, -0.13] },
  ],
  // grands chiens de montagne : tronc en tonneau, dos plein et droit, poitrail large
  molosse: [
    { at: [1, 0.45, 0.6], r: [1.0, 0.8, 0.6], d: [0.14, 0, 0] },
    { at: [0, 0.2, 0.95], r: [1.1, 0.8, 0.55], d: [0, -0.08, 0.06] },
    { at: [0, 1.0, 0.3], r: [1.5, 0.6, 0.6], d: [0, 0.15, 0] },
    { at: [1, 0.3, -0.05], r: [0.9, 0.7, 0.4], d: [0.14, 0, -0.09] },
  ],
  // teckel, corgi : bréchet en avant, dos droit (il creusait derrière le garrot), ventre légèrement relevé
  bas: [
    { at: [0, 0.35, 1.3], r: [1.2, 0.6, 0.4], d: [0, -0.07, 0.22] },
    { at: [0, 1.0, 0.55], r: [1.5, 0.5, 0.4], d: [0, 0.14, 0] },
    { at: [0, 0, 0.2], r: [1.6, 0.6, 0.4], d: [0, 0.11, 0] },
    { at: [1, 0.3, -0.05], r: [0.9, 0.7, 0.35], d: [0.11, 0, -0.05] },
  ],
};

/** Influence d'une masse en un point du repère du tronc : 1 au centre, 0 au bord, sans cassure. */
function falloff({ at, r }, side, h, u) {
  const d = ((side - at[0]) / r[0]) ** 2 + ((h - at[1]) / r[1]) ** 2 + ((u - at[2]) / r[2]) ** 2;
  return d < 1 ? (1 - d) ** 2 : 0;
}

/** Pose les masses du gabarit B sur la peau au repos (P). La tête, la queue et les pieds ne bougent pas. */
export function applyCorps(base, B, P) {
  const mix = parseForme(B.corps);
  if (!mix.length) return;
  const { land, W } = base;
  const depth = land.topY - land.bellyY;
  const length = Math.max(0.05, land.shZ - land.hipZ);
  const share = B.puppy ? PUPPY_SHARE : 1;
  for (let i = 0; i < P.length / 3; i++) {
    const free = (1 - W.head[i]) * (1 - W.tail[i]) * share;
    if (free <= 0) continue;
    const x = (P[i * 3] - land.midX) / land.halfW;
    const h = (P[i * 3 + 1] - land.bellyY) / depth;
    const u = (P[i * 3 + 2] - land.hipZ) / length;
    // (au milieu du corps, « dehors » s'annule : pas de couture)
    const out = Math.max(-1, Math.min(1, x * 2.5));
    const move = [0, 0, 0];
    for (const [name, k] of mix) {
      for (const mass of CORPS[name]) {
        const w = falloff(mass, Math.abs(x), h, u) * k;
        for (let a = 0; a < 3; a++) move[a] += mass.d[a] * w;
      }
    }
    P[i * 3] += move[0] * out * depth * free;
    P[i * 3 + 1] += move[1] * depth * free;
    P[i * 3 + 2] += move[2] * depth * free;
  }
}
