// Une sangle tendue autour du corps d'un cheval (colliers de poitrail, breastplates.js) : la robe au repos est coupée
// par un plan, la sangle suit le bord de cette coupe (son enveloppe : tendue, elle n'entre pas dans les creux), et
// chaque point prend les os de la peau la plus proche : elle suit les épaules et l'encolure sans traverser.

import * as THREE from 'three';

import { strap } from '../gearModels.js';
import { bindTo, cutCoat, hullOf, hullRadius } from './neckRope.js';
import { rayHit } from './sdf.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Anneaux par point et sommets par anneau d'une sangle (gearModels.strap). */
const STRAP = { sub: 2, ring: 7 };
/** Points voisins dont on mélange les os (lissage le long de la sangle). */
const BLEND = 2;

/**
 * Coupe du corps par le plan qui passe par haut et bas (points du milieu, x = 0) : at(angle, écart) donne le point de
 * la peau (0 : côté gauche, -π/2 : vers bas, π/2 : vers haut), écarté vers dehors ; axis : l'axe du plan.
 */
export function bodySlice(model, high, low) {
  const C = high.clone().add(low).multiplyScalar(0.5);
  const up = high.clone().sub(low).normalize();
  const axis = V(0, -up.z, up.y);
  const cut = model.coatMesh ? cutCoat(model.coatMesh.geometry, { C, up, axis }) : [];
  const hull = cut.length > 8 ? hullOf(cut) : null;
  const dirAt = (a) => V(Math.cos(a), 0, 0).addScaledVector(up, Math.sin(a));
  const radius = (a) => (hull ? hullRadius(hull, 0, a) : rayHit(model.sdf.torso, C.toArray(), dirAt(a).toArray(), 1.2).distanceTo(C));
  return { axis, up, at: (a, out = 0) => C.clone().addScaledVector(dirAt(a), radius(a) + out), dirAt };
}

/** Les os de la peau la plus proche de chaque point, adoucis le long de la ligne : [[os, poids]…] par point. */
export function boneLine(model, points) {
  const geo = model.coatMesh?.geometry;
  if (!geo?.attributes.skinIndex) return null;
  const { position, skinIndex, skinWeight } = geo.attributes;
  const raw = points.map((p) => {
    let best = 0;
    let d2 = Infinity;
    for (let i = 0; i < position.count; i++) {
      const d = (position.getX(i) - p.x) ** 2 + (position.getY(i) - p.y) ** 2 + (position.getZ(i) - p.z) ** 2;
      if (d < d2) [d2, best] = [d, i];
    }
    return [0, 1, 2, 3].map((k) => [skinIndex.getComponent(best, k), skinWeight.getComponent(best, k)]).filter(([, w]) => w > 0);
  });
  return raw.map((_, i) => {
    const sum = new Map();
    for (let o = -BLEND; o <= BLEND; o++) for (const [b, w] of raw[i + o] ?? []) sum.set(b, (sum.get(b) ?? 0) + w * (BLEND + 1 - Math.abs(o)));
    const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const all = top.reduce((s, [, w]) => s + w, 0);
    return top.map(([b, w]) => [b, w / all]);
  });
}

/** Sangle plate le long des points, liée à leurs os (bones : boneLine). side : direction de sa largeur. */
export function boundStrap(points, bones, { width, thick, side }) {
  const geo = strap(points, width, thick, false, side.toArray());
  if (!bones) return geo;
  const last = points.length - 1;
  return bindTo(geo, (i) => bones[Math.min(last, Math.round(Math.floor(i / STRAP.ring) / STRAP.sub))]);
}

/** Petite pièce (rosace, anneau, boucle) posée en pos et liée aux os d'un seul point. */
export function boundPiece(geo, bones, pos, quat, scale = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  delete g.userData.shared;
  g.applyMatrix4(new THREE.Matrix4().compose(pos, quat, V(scale, scale, scale)));
  return bones ? bindTo(g, () => bones) : g;
}
