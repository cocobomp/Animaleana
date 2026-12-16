// Jauge de charge pour les tests chronométrés (projet vitest « lourds », vite.config.js).
//
// Un seuil en millisecondes fixes échoue dès que la machine est chargée (les autres fichiers de tests, le
// navigateur, la compilation…), sans vraie régression. On passe donc, dans le même processus et entre les images
// mesurées, un petit travail de référence toujours identique (calculs de matrices, comme ceux d'une image du jeu) :
// - factor() : s'il prend en général deux fois plus longtemps que sur une machine au calme, les seuils de temps sont
//   deux fois plus larges (jamais plus serrés : sur une machine plus rapide, le seuil d'origine reste) ;
// - noise() : la part de ses passages retardés de plusieurs millisecondes (le processus mis en attente par le
//   système, le ramasse-miettes) : autant d'images lentes qui ne viennent pas du code mesuré.

import * as THREE from 'three';

// Durée du travail de référence sur une machine au calme (Mac M-series, node 22), médiane : voir referenceWork.
export const REFERENCE_MS = 0.25;
// Retard d'un passage qui ne peut pas venir du travail lui-même (plus de dix fois sa durée) : la machine.
export const NOISE_MS = 3;
const ITERATIONS = 4000;

const m = new THREE.Matrix4();
const n = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const s = new THREE.Vector3(1, 1, 1);

/** Le travail de référence (toujours le même). Renvoie un nombre, pour que le calcul ne soit pas sauté. */
export function referenceWork() {
  let sink = 0;
  for (let i = 0; i < ITERATIONS; i++) {
    q.setFromAxisAngle(v.set(0, 1, 0), i * 0.001);
    m.compose(v.set(i * 0.01, 0, 0), q, s);
    n.multiply(m).invert();
    sink += n.elements[12];
  }
  return sink;
}

/** Durée (ms) d'un passage du travail de référence. */
export function timeReference() {
  const t0 = performance.now();
  referenceWork();
  return performance.now() - t0;
}

/** Les mesures du travail de référence prises pendant une mesure de temps ; factor() : la charge de la machine. */
export class LoadGauge {
  constructor() {
    this.samples = [];
  }

  sample() {
    this.samples.push(timeReference());
  }

  median() {
    const sorted = [...this.samples].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }

  /** Charge (≥ 1) : la médiane des passages de référence, rapportée à REFERENCE_MS. */
  factor() {
    if (this.samples.length === 0) return 1;
    return Math.max(1, this.median() / REFERENCE_MS);
  }

  /** Part (0–1) des passages retardés de plus de NOISE_MS par rapport à la médiane. */
  noise() {
    if (this.samples.length === 0) return 0;
    const late = this.median() + NOISE_MS;
    return this.samples.filter((x) => x > late).length / this.samples.length;
  }
}
