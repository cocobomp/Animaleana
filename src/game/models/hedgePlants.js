// Les arbustes des haies, faits comme en vrai : des tiges qui partent du pied et se voient en bas, des bouts de branche
// feuillus (treeAtlas.js) sur leur haut. Quatre ports : noisetier en gerbe, houx dressé, noisetier élancé, ronces en
// arceaux qui retombent. L'hiver, les mêmes tiges portent des rameaux nus. Mesures en mètres à l'échelle 1.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { TreeCards } from './treeCards.js';

const UP = new THREE.Vector3(0, 1, 0);
const { clamp, lerp } = THREE.MathUtils;
/**
 * Le port de chaque forme. rods : tiges ; high, wide : hauteur, et ce qu'elles s'écartent du pied ; foot : rayon de la
 * souche ; from : où commencent les feuilles (part de la tige) ; boughs : bouts de branche par tige ; size : leur taille ;
 * arch : la tige retombe jusqu'au sol ; seen : une tige sur tant se voit (les autres sont sous les feuilles).
 */
const HABITS = [
  { rods: 10, high: 1.3, wide: 0.8, foot: 0.2, from: 0.24, boughs: 4, size: 0.92, seen: 1 },
  { rods: 7, high: 1.35, wide: 0.42, foot: 0.12, from: 0.08, boughs: 7, size: 0.74, seen: 2 },
  { rods: 8, high: 1.5, wide: 0.55, foot: 0.15, from: 0.26, boughs: 5, size: 0.88, seen: 1 },
  { rods: 13, high: 0.66, wide: 1.25, foot: 0.35, from: 0.04, boughs: 6, size: 0.62, seen: 3, arch: true },
];
// Au loin : moins de tiges et de branches, plus grandes.
const SIMPLE = { every: 1.5, boughs: 0.62, size: 1.36 };
// Une tige : son rayon au pied (m), les points par où elle passe (part de sa longueur), et ce qui la tord (m).
const ROD = { radius: 0.019, near: [0, 0.22, 0.5, 0.8], mid: [0, 0.5], bent: 0.12 };
// Clarté : au cœur et au pied, ce que la hauteur puis le dehors y ajoutent ; écart d'une branche à l'autre.
const LIGHT = { dark: 0.2, high: 0.6, out: 0.24, uneven: 0.24 };
const WOOD = { lit: 0.62, snow: 0.35 };
// Une branche regarde dehors, un peu ailleurs que sa voisine ; part de sa taille où elle tient à la tige.
const ASKEW = 0.9;
const HELD = 0.34;

const cache = new Map();
const wobble = (rng) => new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5);

/** La tige i : { at(t) (du pied, 0, au bout, 1), out (le côté où elle penche) }. */
function rodOf(rng, i, { high, wide, foot, arch }) {
  const a = i * 2.4 + rng() * 0.7;
  const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const start = out.clone().multiplyScalar(foot * (0.4 + rng() * 0.6));
  const [reach, top] = [wide * (0.45 + rng() * 0.6), high * (0.78 + rng() * 0.3)];
  const side = new THREE.Vector3(-out.z, 0, out.x);
  const [drift, twist] = [(rng() - 0.5) * 0.5, rng() * 6];
  const rise = arch ? (t) => top * 4 * t * (1 - t) * (1.25 - 0.5 * t) : (t) => top * (t * 1.12 - 0.12 * t * t);
  const at = (t) => start.clone().addScaledVector(out, reach * (arch ? t : t ** 1.6)).addScaledVector(side, drift * t * t + Math.sin(twist + t * 7) * ROD.bent * t)
    .addScaledVector(UP, rise(t) - 0.05);
  return { at, out };
}

/** Un bout de branche (ou des rameaux nus) porté par la tige à la part t. */
function addBough(cards, rng, { at, out }, { t, cell, size, habit }) {
  const along = at(Math.min(1, t + 0.06)).sub(at(Math.max(0, t - 0.06))).normalize();
  // (la ronce dresse ses feuilles au-dessus de sa tige, qui rampe)
  const v = along.multiplyScalar(habit.arch ? 0.25 : 0.7).addScaledVector(UP, habit.arch ? 0.8 : 0.35).addScaledVector(out, 0.3).add(wobble(rng).multiplyScalar(0.9)).normalize();
  const face = out.clone().addScaledVector(UP, 0.25).add(wobble(rng).multiplyScalar(ASKEW * 2)).normalize();
  const u = new THREE.Vector3().crossVectors(v, face).normalize();
  const s = size * (0.75 + rng() * 0.45);
  const middle = at(t).addScaledVector(v, s * HELD);
  middle.y = Math.max(middle.y, s * 0.4);
  const own = 1 + (rng() - 0.5) * LIGHT.uneven;
  const tilt = wobble(rng).multiplyScalar(0.7);
  const leaf = cell === 'brushwood' ? 0 : 1;
  const litAt = (p) => clamp(LIGHT.dark + LIGHT.high * (p.y / habit.high) + LIGHT.out * (Math.hypot(p.x, p.z) / habit.wide), LIGHT.dark, 1.08);
  cards.card(cell, middle, u.multiplyScalar(rng() < 0.5 ? s : -s), v.multiplyScalar(s), {
    normalOf: (p) => p.clone().sub(new THREE.Vector3(0, 0.3 * habit.high, 0)).normalize().addScaledVector(UP, 0.4).add(tilt).normalize(),
    look: (p) => {
      const lit = (leaf ? litAt(p) : lerp(WOOD.lit, 1, litAt(p) * 0.4)) * own;
      return [lit, clamp(leaf ? lit - 0.35 : 0.8 * (p.y / habit.high), 0, 0.8), leaf];
    },
  });
}

/** Un arbuste de haie : shape (HABITS), detail ('near' ou 'mid'), leaves : son bout de branche (null : nu). */
export function hedgePlant(shape, detail, leaves) {
  const key = `${shape}-${detail}-${leaves}`;
  if (cache.has(key)) return cache.get(key);
  const habit = HABITS[shape % HABITS.length];
  const isSimple = detail === 'mid';
  const size = habit.size * (isSimple ? SIMPLE.size : 1);
  const count = Math.round(habit.boughs * (isSimple ? SIMPLE.boughs : 1));
  const cards = new TreeCards();
  // (chaque tige a son propre hasard : de loin, celles qui restent sont à la même place)
  for (let i = 0; i < habit.rods; i += isSimple ? SIMPLE.every : 1) {
    const rng = mulberry32(431 + shape * 37 + Math.floor(i) * 101);
    const rod = rodOf(rng, Math.floor(i), habit);
    const stops = ROD[detail];
    if (Math.floor(i) % habit.seen === 0) cards.tube('bark', stops.map(rod.at), stops.map((t) => ROD.radius * (1 - t * 0.7)), 3, { shade: stops.map((t) => WOOD.lit * (0.6 + 0.4 * t)), snow: WOOD.snow });
    const from = habit.from * (0.4 + rng() * 1.2);
    for (let k = 0; k < count; k++) {
      addBough(cards, rng, rod, { t: lerp(from, 1, (k + rng() * 0.8) / count), cell: leaves ?? 'brushwood', size, habit });
    }
  }
  cache.set(key, cards.build());
  return cache.get(key);
}
