// La couronne d'un feuillu : une enveloppe faite de masses de feuillage qui se chevauchent, propre à la forme de l'arbre
// (le chêne large, le pommier étalé, le hêtre en œuf), où se posent les bouts de branche, et la lumière qui y entre :
// claire sur chaque masse, sombre dessous et dedans. Tout est calculé une fois, à la fabrication de la géométrie.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';

/**
 * Par forme (0 à 2), en mètres pour un arbre de 8 m : hauteur du cœur, demi-hauteurs au-dessus et au-dessous, rayon ;
 * masses : leur nombre ; relief : ce que chacune dépasse (part du rayon).
 */
const CROWNS = [
  { heart: 4.55, up: 3.15, down: 2.35, wide: 3.35, masses: 12, relief: 0.4 },
  { heart: 4.35, up: 2.6, down: 1.75, wide: 3.45, masses: 10, relief: 0.44 },
  { heart: 4.85, up: 3.3, down: 2.0, wide: 2.35, masses: 11, relief: 0.38 },
];
// D'une masse, d'un rameau au suivant : l'angle d'or.
const TURN = 2.39996;
// Ouverture d'une masse vue du cœur (cosinus de l'angle où elle s'éteint).
const MASS_EDGE = 0.72;
// D'où vient le jour : [direction, poids] ; ce qu'un mètre de feuillage en arrête ; le pas (m) et la portée de la mesure.
const SKY = [
  [[0, 1, 0], 0.36],
  [[0.7, 0.7, 0], 0.115], [[-0.7, 0.7, 0], 0.115], [[0, 0.7, 0.7], 0.115], [[0, 0.7, -0.7], 0.115],
  [[0.98, 0.17, 0], 0.045], [[-0.98, 0.17, 0], 0.045], [[0, 0.17, 0.98], 0.045], [[0, 0.17, -0.98], 0.045],
].map(([d, part]) => ({ dir: new THREE.Vector3(...d), part }));
const STOPPED = 0.8;
const STEP = 0.75;
const STEPS = 6;
// Bord flou de l'enveloppe (m).
const RIM = 0.6;
// Part du volume de sa masse, à côté de celui de l'arbre entier, dans la normale d'un bout de branche.
const MASS_ROUND = 0.45;

/** Les masses d'une couronne : une direction et une force chacune, réparties sur la sphère. */
function massesOf(rng, count) {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const a = i * TURN + rng() * 0.9;
    const flat = Math.sqrt(1 - y * y);
    const dir = new THREE.Vector3(Math.cos(a) * flat, y + (rng() - 0.5) * 0.35, Math.sin(a) * flat).normalize();
    return { dir, force: 0.55 + rng() * 0.45 };
  });
}

/** La couronne de forme shape ; seed : le hasard de ses masses ; lean : ce que le tronc la déporte (x, z, en mètres). */
export function crownOf(shape, seed, lean) {
  const { heart, up, down, wide, masses, relief } = CROWNS[shape];
  const middle = new THREE.Vector3(lean.x, heart, lean.z);
  const all = massesOf(mulberry32(seed * 97 + 5), masses);
  /** La masse qui domine dans la direction d (unitaire), et ce qu'elle dépasse (0 à 1). */
  const massAt = (d) => {
    let best = { lift: 0, dir: UP };
    for (const { dir, force } of all) {
      const near = Math.max(0, (dir.dot(d) - MASS_EDGE) / (1 - MASS_EDGE));
      const lift = Math.sqrt(near) * force;
      if (lift > best.lift) best = { lift, dir };
    }
    return best;
  };
  /** Le rayon (m) dans la direction d. */
  const reach = (d) => (1 - relief + relief * 1.25 * massAt(d).lift) / Math.hypot(d.x / wide, d.y / (d.y > 0 ? up : down), d.z / wide);
  /** À quel point p est dans le feuillage (0 à 1). */
  const inside = (p) => {
    const d = p.clone().sub(middle);
    const r = d.length();
    if (r > wide * 1.6) return 0;
    return THREE.MathUtils.clamp((reach(d.divideScalar(r || 1)) - r) / RIM, 0, 1);
  };
  /** La part du jour qui arrive en p. */
  const lightAt = (p) => SKY.reduce((sum, { dir, part }) => {
    let thick = 0;
    for (let i = 1; i <= STEPS; i++) thick += inside(p.clone().addScaledVector(dir, (i - 0.35) * STEP)) * STEP;
    return sum + part * Math.exp(-STOPPED * thick);
  }, 0);
  /** La normale d'un bout de branche en p, tourné vers out : le volume de l'arbre, et un peu celui de sa masse. */
  const normalOf = (p, out) => {
    const whole = new THREE.Vector3((p.x - middle.x) / wide, (p.y - heart + down * 0.4) / up, (p.z - middle.z) / wide).normalize();
    const core = massAt(out).dir.clone().multiplyScalar(reach(out) * 0.55).add(middle);
    return whole.multiplyScalar(1 - MASS_ROUND).addScaledVector(p.clone().sub(core).normalize(), MASS_ROUND).normalize();
  };
  return { middle, reach, lightAt, normalOf };
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Où poussent les bouts de branche : count au plus, répartis sur l'enveloppe ; inner : part de ceux du cœur, qui ferment
 * la couronne ; holes : part de ceux qui manquent. Rend [{ at, out }], du dehors vers le dedans (dessinés dans cet ordre, ceux du dedans ne coûtent rien).
 */
export function crownPlaces(crown, rng, { count, inner, holes }) {
  const places = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const flat = Math.sqrt(1 - y * y);
    const a = i * TURN + (rng() - 0.5) * 0.6;
    const out = new THREE.Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat);
    const isInner = rng() < inner;
    const isMissing = rng() < holes;
    const far = crown.reach(out) * (isInner ? 0.4 + rng() * 0.2 : 0.84 + rng() * 0.16);
    if (!isMissing) places.push({ at: out.clone().multiplyScalar(far).add(crown.middle), out, far });
  }
  return places.sort((a, b) => b.far - a.far);
}
