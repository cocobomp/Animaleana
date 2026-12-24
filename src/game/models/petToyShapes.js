// Outils communs des jouets (petToyModels.js, catToyModels.js) : formes tournées, cordes, teintes. Tout est peint par
// sommet (paintedSet.js) : un jouet, ou un rayon entier, tient en un appel de dessin.

import * as THREE from 'three';

export const TAU = Math.PI * 2;

/** La même couleur, plus claire (k > 1) ou plus foncée. */
export const shade = (hex, k) => {
  const c = new THREE.Color(hex);
  if (k <= 1) return c.multiplyScalar(k).getHex();
  return c.lerp(new THREE.Color(0xffffff), k - 1).getHex();
};

/** Une forme tournée : points [rayon, hauteur], du bas vers le haut. */
export const turned = (points, segments) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);

const DOT = 0.022; // (m) : sur une étagère, un œil ou un bec tient en quelques facettes

/** Une boule ; lite : pour les rayons, vue de loin. */
export function ball(r, lite) {
  if (!lite) return new THREE.SphereGeometry(r, 24, 16);
  return r < DOT ? new THREE.SphereGeometry(r, 6, 5) : new THREE.SphereGeometry(r, 10, 7);
}

/** Un tube le long de points [x, y, z]. */
export function cord(points, r, { lite = false, closed = false, turns = 3 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  return new THREE.TubeGeometry(curve, points.length * (lite ? 1 : turns), r, lite ? 4 : 7, closed);
}

/** Un brin d'une corde torsadée le long de x : phase du brin, longueur, tours. */
export function strand({ from, to, r, phase, twists, lite }) {
  const n = lite ? 10 : 34;
  const points = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const a = phase + k * twists * TAU;
    points.push([from + (to - from) * k, Math.cos(a) * r, Math.sin(a) * r]);
  }
  return cord(points, r * 0.98, { lite, turns: 1.6 });
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/** Ce que fn ajoute à l'ensemble est posé d'un bloc : at, turn (autour de y), tilt [x, z], scale. */
export function placed(set, { at = [0, 0, 0], turn = 0, tilt = [0, 0], scale = 1 }, fn) {
  const from = set.parts.length;
  fn(set);
  _q.setFromEuler(_e.set(tilt[0], turn, tilt[1], 'YXZ'));
  _m.compose(new THREE.Vector3(...at), _q, new THREE.Vector3(scale, scale, scale));
  for (let i = from; i < set.parts.length; i++) set.parts[i].applyMatrix4(_m);
}
