// Les colliers de poitrail (src/sim/gear.js, emplacement « chest ») : le collier western et son étoile, le collier de
// chasse autour de l'encolure, la bricole en mouton. Ils s'attachent à la selle et à la sangle : on ne les voit qu'avec
// une selle. Posés et liés à la peau par bodyStrap.js.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gearColorKey, loop } from '../gearModels.js';
import { bodySlice, boneLine, boundPiece, boundStrap } from './bodyStrap.js';
import { chestAt } from './neckRope.js';
import { rayHit } from './sdf.js';
import { TACK_PARTS as P, cachedMat, isLite } from './tackModels.js';
import { conchoGeometry, silverMat } from './westernLeather.js';

const deg = (d) => (d * Math.PI) / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Écart à la peau (m) : le long du corps, puis par-dessus le tapis et le bord de la selle. */
const OUT = { skin: 0.011, saddle: { western: 0.044, classic: 0.026 } };
const UP = V(0, 1, 0);
/** La peau du poitrail est au plus à cette distance (m) devant la forme approchée du tronc. */
const CHEST_REACH = 0.09;

/** Pièces regroupées par matière : un seul maillage chacune, lié au squelette. */
function workshop(model, add) {
  const lots = new Map();
  return {
    put(geo, material) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (g !== geo) geo.dispose();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(name)) g.deleteAttribute(name);
      if (!lots.has(material)) lots.set(material, []);
      lots.get(material).push(g);
    },
    flush() {
      for (const [material, list] of lots) {
        const merged = list.length > 1 ? mergeGeometries(list) : list[0];
        if (list.length > 1) list.forEach((g) => g.dispose());
        add.skin(add(model.body, merged, material));
      }
    },
  };
}

/** Repères du corps : le poitrail à la hauteur y, l'avant du tapis, le passage de sangle. */
function marks(model, western) {
  const { L, R } = model.dims;
  const k = L / 1.5;
  const zSeat = -L * 0.05;
  const yBust = model.y0 - R * 0.2;
  // (la forme du tronc d'abord : une tête basse, au repos, passe devant le poitrail à la même hauteur)
  const near = rayHit(model.sdf.torso, [0, yBust, L * 0.2], [0, 0, 1], 1.2).z;
  const z = chestAt(model.coatMesh, yBust, near + CHEST_REACH);
  const zBust = Number.isFinite(z) ? z : near;
  return { k, zSeat, yBust, zBust, zPad: zSeat + (western ? 0.33 : 0.3) * k, zGirth: (model.dims.zGirth ?? zSeat + L * 0.13) - (western ? 0.06 * k : 0) };
}

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** L'angle (coupe slice) où la sangle atteint z vers l'arrière, côté gauche. */
function angleAtZ(slice, z) {
  let best = 0;
  for (let a = -0.4; a < 1.45; a += 0.03) if (slice.at(a).z >= z) best = a;
  return best;
}

/** Sangle entre les antérieurs : du milieu du poitrail au passage de sangle, sous le sternum. */
function betweenLegs(model, m, from, shop, material, width) {
  const { torso } = model.sdf;
  const { R } = model.dims;
  const q = V(0, model.y0 - R * 0.2, m.zBust - R * 0.8);
  const a0 = Math.atan2(from.y - q.y, from.z - q.z);
  const pts = [from.clone()];
  for (let i = 1; i <= 6; i++) {
    const a = a0 + ((-Math.PI / 2 - a0) * i) / 6;
    pts.push(rayHit(torso, q.toArray(), [0, Math.sin(a), Math.cos(a)], 1.2).addScaledVector(V(0, Math.sin(a), Math.cos(a)), 0.013));
  }
  for (let i = 1; i <= 4; i++) pts.push(rayHit(torso, [0, q.y, q.z + ((m.zGirth - q.z) * i) / 4], [0, -1, 0], 1.2).add(V(0, -0.012, 0)));
  shop.put(boundStrap(pts, boneLine(model, pts), { width, thick: 0.0035, side: V(1, 0, 0) }), material);
}

/** Collier western : un cuir large de la selle au poitrail, des rosaces, une étoile au milieu. */
function westernCollar(model, entry, shop) {
  const m = marks(model, true);
  const leather = P.leatherMat(gearColorKey(entry));
  const { R } = model.dims;
  const slice = bodySlice(model, V(0, model.y0 + R * 0.42, m.zSeat + 0.2 * m.k), V(0, m.yBust, m.zBust));
  const a0 = angleAtZ(slice, m.zSeat + 0.25 * m.k);
  const n = 46;
  const angles = Array.from({ length: n }, (_, i) => a0 - ((Math.PI + 2 * a0) * i) / (n - 1));
  const pts = angles.map((a) => slice.at(a, OUT.skin + (OUT.saddle.western - OUT.skin) * smooth(m.zPad + 0.07, m.zPad - 0.01, slice.at(a).z)));
  const bones = boneLine(model, pts);
  shop.put(boundStrap(pts, bones, { width: 0.021, thick: 0.0045, side: slice.axis }), leather);
  const concho = P.shared('concho2', () => conchoGeometry(isLite()));
  const facing = (a) => new THREE.Quaternion().setFromUnitVectors(UP, slice.dirAt(a));
  for (const i of [1, 9, 15, n - 16, n - 10, n - 2]) shop.put(boundPiece(concho, bones?.[i], pts[i].clone().addScaledVector(slice.dirAt(angles[i]), 0.0075), facing(angles[i]), i === 1 || i === n - 2 ? 0.02 : 0.013), silverMat());
  // Le milieu : une pièce de cuir ronde, une étoile argentée.
  const front = slice.at(-Math.PI / 2, OUT.skin + 0.004);
  const mid = bones?.[Math.floor(n / 2)];
  const quat = facing(-Math.PI / 2);
  shop.put(boundPiece(P.shared('bustDisc', () => new THREE.CylinderGeometry(0.041, 0.044, 0.008, 22)), mid, front, quat), leather);
  shop.put(boundPiece(P.shared('bustStar', () => starGeometry(0.036, 0.0155)), mid, front.clone().addScaledVector(slice.dirAt(-Math.PI / 2), 0.0045), quat), starMat());
  betweenLegs(model, m, slice.at(-Math.PI / 2, OUT.skin), shop, leather, 0.014);
}

/** Argent mat : ses facettes lisses, en argent poli, renvoyaient le vert de l'herbe. */
const starMat = () => cachedMat('bustStar', () => new THREE.MeshStandardMaterial({ color: 0xeef0f3, metalness: 0.45, roughness: 0.34 }));

/** Étoile à cinq branches bombée (axe +Y), rayon r, creux r1. */
function starGeometry(r, r1) {
  const pos = [];
  const tip = [0, r * 0.2, 0];
  const at = (i) => {
    const a = (i * Math.PI) / 5;
    const l = i % 2 ? r1 : r;
    return [Math.sin(a) * l, 0, Math.cos(a) * l];
  };
  for (let i = 0; i < 10; i++) pos.push(...tip, ...at(i), ...at(i + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Collier de chasse : une boucle autour de la base de l'encolure, deux courtes sangles vers la selle, un mouton devant. */
function huntCollar(model, entry, shop) {
  const m = marks(model, false);
  const leather = P.leatherMat(gearColorKey(entry));
  const { R } = model.dims;
  const { torso } = model.sdf;
  const zTop = m.zPad + 0.07 * m.k;
  const slice = bodySlice(model, V(0, model.backTop(zTop), zTop), V(0, m.yBust, m.zBust));
  const n = 56;
  const pts = Array.from({ length: n + 1 }, (_, i) => slice.at(Math.PI / 2 - (i / n) * Math.PI * 2, OUT.skin));
  const bones = boneLine(model, pts);
  shop.put(boundStrap(pts, bones, { width: 0.0125, thick: 0.004, side: slice.axis }), leather);
  const yc = model.y0 - R * 0.15;
  for (const s of [1, -1]) {
    const from = slice.at(s > 0 ? deg(52) : Math.PI - deg(52), OUT.skin + 0.004);
    const a1 = Math.atan2(from.y - yc, Math.abs(from.x));
    const line = Array.from({ length: 9 }, (_, i) => {
      const f = i / 8;
      const a = a1 + (deg(62) - a1) * f;
      const z = from.z + (m.zSeat + 0.2 * m.k - from.z) * f;
      const dir = V(s * Math.cos(a), Math.sin(a), 0);
      const out = OUT.skin + (OUT.saddle.classic - OUT.skin) * smooth(m.zPad + 0.04, m.zPad - 0.02, z);
      return i ? rayHit(torso, [0, yc, z], dir.toArray(), 1.2).addScaledVector(dir, out) : from;
    });
    const lineBones = boneLine(model, line);
    shop.put(boundStrap(line, lineBones, { width: 0.0095, thick: 0.0035, side: V(0, 1, 0) }), leather);
    const ring = P.shared('huntRing', () => new THREE.TorusGeometry(0.0155, 0.0034, 6, 16));
    shop.put(boundPiece(ring, lineBones?.[0], from.clone().addScaledVector(V(s, 0.2, 0).normalize(), 0.006), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(s, 0.35, 0.1).normalize())), P.brassMat());
  }
  // Devant : le cuir doublé de mouton où se rejoignent les sangles.
  const front = [-30, -18, -6, 6, 18, 30].map((d) => slice.at(-Math.PI / 2 + deg(d), 0.004));
  shop.put(boundStrap(front, boneLine(model, front), { width: 0.026, thick: 0.0055, side: slice.axis }), P.fleeceMat(0xf3ece0));
  const mid = slice.at(-Math.PI / 2, OUT.skin + 0.006);
  shop.put(boundPiece(P.shared('huntRing', () => new THREE.TorusGeometry(0.0155, 0.0034, 6, 16)), bones?.[Math.floor(n / 2)], mid, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), slice.dirAt(-Math.PI / 2)), 1.25), P.brassMat());
  betweenLegs(model, m, slice.at(-Math.PI / 2, OUT.skin), shop, leather, 0.0125);
}

/** Bricole en mouton : une bande toute douce à plat sur le poitrail, tenue par une sangle devant le garrot. */
function fleeceCollar(model, entry, shop) {
  const m = marks(model, false);
  const key = gearColorKey(entry);
  const { R } = model.dims;
  const slice = bodySlice(model, V(0, model.y0 + R * 0.02, m.zGirth + 0.06 * m.k), V(0, m.yBust - R * 0.02, m.zBust));
  const a0 = angleAtZ(slice, m.zGirth + 0.08 * m.k);
  const n = 40;
  const angles = Array.from({ length: n }, (_, i) => a0 - ((Math.PI + 2 * a0) * i) / (n - 1));
  const pts = angles.map((a) => slice.at(a, 0.015));
  const bones = boneLine(model, pts);
  shop.put(boundStrap(pts, bones, { width: 0.03, thick: 0.013, side: slice.axis }), P.fleeceMat(0xf3ece0));
  const over = pts.map((p, i) => p.clone().addScaledVector(slice.dirAt(angles[i]), 0.0135));
  shop.put(boundStrap(over, bones, { width: 0.0125, thick: 0.003, side: slice.axis }), P.leatherMat(key));
  const hold = loop(model.sdf.torso, [0, model.y0 - R * 0.2, m.zPad + 0.05 * m.k], 26, 0.012, deg(2), deg(178));
  shop.put(boundStrap(hold, boneLine(model, hold), { width: 0.011, thick: 0.0035, side: V(0, 0, 1) }), P.leatherMat(key));
}

const COLLARS = { breastWestern: westernCollar, breastHunt: huntCollar, breastFleece: fleeceCollar };

/** Le collier porté (gear.chest), avec sa selle. */
export function breastplate(model, gear, add) {
  const make = COLLARS[gear.chest?.item];
  if (!make || !gear.saddle) return;
  const shop = workshop(model, add);
  make(model, gear.chest, shop);
  shop.flush();
}
