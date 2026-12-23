// Pose de repos du lapin, tirée des clips du modèle.
import * as THREE from 'three';

/** Os qui gardent leur port éveillé : encolure, tête et oreilles (celles du sommeil sont couchées, l'air apeuré). */
const AWAKE = /^(neck|head|ear)/;

/** Piste rejouée sur une autre durée (secondes). */
const stretched = (track, k) => {
  const out = track.clone();
  out.times = track.times.map((t) => t * k);
  return out;
};

/**
 * Accroupi au repos, ramassé : le corps et les pattes de « sleep » (dos rond, pattes avant sous les épaules), la tête
 * et les oreilles de « idle ». Le clip « idle » du modèle étirait les pattes avant loin devant, dos de lièvre.
 */
export function restClip({ idle, sleep }) {
  const k = sleep.duration / idle.duration;
  const isAwake = (track) => AWAKE.test(track.name);
  const tracks = [...sleep.tracks.filter((t) => !isAwake(t)), ...idle.tracks.filter(isAwake).map((t) => stretched(t, k))];
  return new THREE.AnimationClip('idle', sleep.duration, tracks);
}
