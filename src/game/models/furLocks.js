// Mèches du contour des bêtes à poil long, vues à la ferme : quelques centaines de pointes de poil plantées là où la bête est
// frangée (queue, culottes, poitrail, ventre, arrière des pattes, oreilles). De loin, le contour d'une bête était une ligne
// parfaite, du caoutchouc ; percer la peau en brins coûte trop cher sur un téléphone (farCoat.js, hasFringe).
//
// - Une mèche est une pointe plate, dessinée des deux côtés (deux triangles), sans découpe ni seconde matière. Sa normale est
//   la même partout : sur le corps elle se fond dans le poil, on ne la voit que sur le contour.
// - Elle est ajoutée aux sommets du pelage : même dessin, même robe, mêmes os. Les racines sont les mêmes pour toutes les races
//   d'un modèle (tous leurs attributs sont partagés) ; chaque race ne garde que ses positions et ses normales.
// - Leur nombre baisse avec la distance, sans saut : au-delà de LOCK_RANGE, la bête est dessinée comme avant.
// - Les gros plans des soins ne les montrent pas : ils ont leurs propres mèches (furCards.js).
import * as THREE from 'three';

import { sowCards } from './furSow.js';

/** Sommets d'une mèche (les deux bords de son pied, sa pointe) et ses triangles, un par côté. */
export const LOCK_VERTICES = 3;
const [LEFT, RIGHT, TIP] = [0, 1, 2];
const LOCK_FACES = [LEFT, RIGHT, TIP, RIGHT, LEFT, TIP];
export const LOCK_TRIANGLES = LOCK_FACES.length / 3;
/** Distance (m, bête de taille 1) jusqu'où toutes les mèches sont dessinées, puis où il n'y en a plus. */
export const LOCK_RANGE = { low: [4.5, 12], high: [10, 20] };
/** Pied : enfoncé sous la peau (m), un peu en arrière (part de la longueur). */
const FOOT = { sink: 0.004, back: 0.12 };
/** Une mèche s'arrête à cette hauteur du sol (m, bête debout) : le poil d'un petit chien le balaie, il n'y entre pas. */
const GROUND = 0.012;
/** Les bords prennent l'image de la robe un peu à côté de la racine (part du chemin vers chaque sommet du triangle). */
const CORNER = 0.5;
/** Longueur de la mèche dans le repère de la robe : la pointe garde presque la couleur de sa racine. */
const REST_REACH = 0.45;
/** Normale la plus basse (y) : une mèche qui pend est éclairée de côté, pas du dessous (le vert du sol). */
const LOWEST_LIGHT = -0.3;
/** Une mèche couchée n'est dessinée que là où la peau est vue de biais (cosinus) : ailleurs elle recouvre le poil, ou le corps la cache. */
const GRAZING = 0.6;
/** Marque (attribut lockFlat) d'une mèche couchée. Un pelage sans mèches n'a pas cet attribut : le shader y lit 0, ou 1 laissé par une autre matière. */
const FLAT = 2;
/** Écart d'une mèche à l'autre : longueur, sens (part de la longueur, de côté), relevé, roulis. */
const VARY = { len: 0.35, side: 0.2, lift: 0.35, roll: 0.3 };

/**
 * Ne dessine pas les mèches couchées au milieu du corps, où elles ne se voient pas : ajouté au vertex shader d'un pelage
 * (onBeforeCompile). Le poil coûte cher par pixel, chacune y compte. Le sens du regard est celui de la bête entière : les
 * trois sommets d'une mèche, de mêmes os et de même normale, en décident pareil.
 */
export function hideFlatLocks(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float lockFlat;')
    .replace('#include <project_vertex>', `#include <project_vertex>
if (lockFlat > ${FLAT - 0.5}) {
  float lockFacing = dot(normalize(transformedNormal), normalize(modelViewMatrix[3].xyz));
  if (abs(lockFacing) > ${GRAZING}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`);
}

/** Sommets de la peau dans un pelage (ceux des mèches viennent après) : pour qui mesure le corps de la bête. */
export const skinCount = (geo) => geo.userData.skinCount ?? geo.attributes.position.count;

/** Part des mèches dessinées à d mètres (d ramené à une bête de taille 1). */
export function lockShare(d, quality, range = LOCK_RANGE) {
  const [full, none] = range[quality === 'high' ? 'high' : 'low'];
  return 1 - Math.min(1, Math.max(0, (d - full) / (none - full)));
}

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _t = new THREE.Vector3();
const _d = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Vector3();
const _m = new THREE.Vector3();

/** Poids des sommets du triangle au sommet v de la mèche : à la racine pour la pointe, un peu à côté pour les bords. */
const weightsAt = (w, v) => (v === TIP ? w : w.map((x, k) => x * (1 - CORNER) + (k === v ? CORNER : 0)));

/** Attribut du pelage (attr) suivi des valeurs des mèches ; valueOf(root, sommet, composante). */
function extended(attr, roots, valueOf) {
  const { array, itemSize, count, normalized } = attr;
  const out = new array.constructor((count + roots.length * LOCK_VERTICES) * itemSize);
  out.set(array.subarray(0, count * itemSize));
  const longer = new THREE.BufferAttribute(out, itemSize, normalized);
  roots.forEach((r, i) => {
    for (let v = 0; v < LOCK_VERTICES; v++) for (let c = 0; c < itemSize; c++) longer.setComponent(count + i * LOCK_VERTICES + v, c, valueOf(r, v, c));
  });
  return longer;
}

/** Valeur d'un attribut du pelage en un point (w) du triangle d'une racine. */
const blend = (attr, tri, w, c) => attr.getComponent(tri[0], c) * w[0] + attr.getComponent(tri[1], c) * w[1] + attr.getComponent(tri[2], c) * w[2];

/**
 * Plan des mèches d'un modèle, partagé par ses races. attributes : ceux du pelage communs aux races (rest : le nom de sa
 * position de repos) ; index : ses triangles ; isTwoSided : la matière montre ses deux faces, un triangle par mèche suffit ;
 * at(root) : le poil en un point (furSow.js : dir, len, width, dense) ou null ; count : nombre de mèches.
 * Renvoie { roots, first (premier sommet des mèches), attributes (allongés), index (des mèches), size (de l'index, par mèche) }.
 */
export function lockPlan({ attributes, index, rest = 'cmpRest', isTwoSided = false, at, count, seed = 5 }) {
  const skin = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(attributes)) skin.setAttribute(name, attr);
  skin.setAttribute('position', attributes[rest]);
  skin.setIndex(new THREE.BufferAttribute(index, 1));
  skin.computeVertexNormals();
  const roots = sowCards(skin, { at, count, seed }) ?? [];
  const first = attributes[rest].count;
  const longer = {};
  for (const [name, attr] of Object.entries(attributes)) {
    if (name === 'skinIndex') longer[name] = extended(attr, roots, (r, v, c) => r.bones[c]);
    else if (name === 'skinWeight') longer[name] = extended(attr, roots, (r, v, c) => r.weights[c] / 255);
    else if (name === 'uv') longer[name] = extended(attr, roots, (r, v, c) => blend(attr, r.tri, weightsAt(r.w, v), c));
    else if (name === rest) longer[name] = extended(attr, roots, (r, v, c) => blend(attr, r.tri, weightsAt(r.w, v), c) + (v === TIP ? r.dir.getComponent(c) * r.len * REST_REACH : 0));
    else longer[name] = extended(attr, roots, (r, v, c) => r.skin[name][c]);
  }
  const faces = isTwoSided ? LOCK_FACES.slice(0, LOCK_VERTICES) : LOCK_FACES;
  return { roots, first, attributes: longer, size: faces.length, index: roots.flatMap((_, i) => faces.map((v) => first + i * LOCK_VERTICES + v)) };
}

/** Normale d'une mèche plantée où la peau a la normale _n : la même ou, sous le corps, relevée jusqu'à LOWEST_LIGHT (side : son côté). */
function lockLight(side) {
  _m.copy(_n);
  if (_m.y >= LOWEST_LIGHT) return _m;
  _m.y = 0;
  if (_m.lengthSq() < 1e-4) _m.set(side, 0, 0);
  _m.setLength(Math.sqrt(1 - LOWEST_LIGHT ** 2));
  _m.y = LOWEST_LIGHT;
  return _m;
}

/** Pose la mèche r (hair : le poil de la race à sa racine _p, de normale _n) à partir du sommet o. */
function layLock({ position, normal, lockFlat }, o, r, hair) {
  _t.copy(hair.dir).addScaledVector(_n, -hair.dir.dot(_n));
  if (_t.lengthSq() < 1e-6) _t.set(0, -1, 0).addScaledVector(_n, _n.y);
  _t.normalize();
  const vary = (k, by) => (r.rnd[k] - 0.5) * 2 * by;
  const lift = Math.min(1, hair.lift * (1 + vary(2, VARY.lift)));
  // (fil de la mèche : de la racine à la pointe, relevé, dévié, qui retombe)
  _d.copy(_t).multiplyScalar(Math.sqrt(1 - lift * lift)).addScaledVector(_n, lift).addScaledVector(_w.crossVectors(_n, _t), vary(0, VARY.side));
  _d.y -= hair.droop ?? 0;
  const most = _d.y < 0 ? Math.max(0, (_p.y - GROUND) / -_d.y) : Infinity;
  const len = Math.min(most, hair.len * (1 + vary(3, VARY.len)));
  _p.addScaledVector(_n, -FOOT.sink).addScaledVector(_t, -len * FOOT.back);
  // (sa largeur, tournée autour du fil : roll)
  const side = r.rnd[1] < 0.5 ? -1 : 1;
  _m.copy(_d).normalize();
  _w.crossVectors(_n, _m).normalize().applyAxisAngle(_m, hair.roll * side * (1 + vary(5, VARY.roll))).multiplyScalar(hair.width * (0.5 + vary(4, 0.12)));
  const corner = { [LEFT]: _q.copy(_p).sub(_w).toArray(), [RIGHT]: _q.copy(_p).add(_w).toArray(), [TIP]: _q.copy(_p).addScaledVector(_d, len).toArray() };
  // (sous le corps elle pend, dans le contour d'où qu'on regarde ; ailleurs elle est couchée : hideFlatLocks)
  const flat = _n.y >= LOWEST_LIGHT ? FLAT : 0;
  const light = lockLight(side).toArray();
  for (const v of [LEFT, RIGHT, TIP]) {
    position.set(corner[v], (o + v) * 3);
    normal.set(light, (o + v) * 3);
    lockFlat[o + v] = flat;
  }
}

/** Mèche absente (race sans poil à cet endroit, oreille repliée) : ses sommets au même point, rien n'est dessiné. */
function foldLock({ position, normal }, o) {
  for (let v = 0; v < LOCK_VERTICES; v++) {
    position.set([_p.x, _p.y, _p.z], (o + v) * 3);
    normal.set([0, 1, 0], (o + v) * 3);
  }
}

/**
 * Pelage d'une race et ses mèches : geo (ses sommets, sans mèches) allongé des mèches du plan (lockPlan) ; at(root) : le poil
 * de la race en un point, ou null. Renvoie la géométrie allongée ; ses triangles restent ceux de geo (voir withLocks).
 */
export function growLocks(geo, plan, at) {
  const long = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(plan.attributes)) long.setAttribute(name, attr);
  const total = plan.first + plan.roots.length * LOCK_VERTICES;
  const { position: P, normal: N } = geo.attributes;
  const out = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), lockFlat: new Float32Array(total) };
  out.position.set(P.array.subarray(0, plan.first * 3));
  out.normal.set(N.array.subarray(0, plan.first * 3));
  plan.roots.forEach((r, i) => {
    const o = plan.first + i * LOCK_VERTICES;
    _p.set(...[0, 1, 2].map((c) => blend(P, r.tri, r.w, c)));
    _n.set(...[0, 1, 2].map((c) => blend(N, r.tri, r.w, c)));
    const isFlat = _q.fromBufferAttribute(P, r.tri[0]).distanceToSquared(_m.fromBufferAttribute(P, r.tri[1])) < 1e-10;
    const hair = isFlat || _n.lengthSq() < 0.05 ? null : at({ ...r.skin, position: _p.toArray(), normal: _n.normalize().toArray() });
    if (hair?.len > 0) layLock(out, o, r, hair);
    else foldLock(out, o);
  });
  long.setAttribute('position', new THREE.BufferAttribute(out.position, 3));
  long.setAttribute('normal', new THREE.BufferAttribute(out.normal, 3));
  long.setAttribute('lockFlat', new THREE.BufferAttribute(out.lockFlat, 1));
  long.setIndex(geo.index);
  long.setDrawRange(geo.drawRange.start, geo.drawRange.count);
  long.computeBoundingSphere();
  Object.assign(long.userData, geo.userData, { skinCount: plan.first });
  return long;
}

/** Le même pelage, mèches comprises : ses triangles, puis ceux des mèches (index : partagés par les races, voir store). */
export function withLocks(geo, plan, store) {
  const from = Math.min(geo.index.count, geo.drawRange.count);
  const key = `${from}`;
  if (!store.has(key)) {
    const joined = new (geo.index.array.constructor)(from + plan.index.length);
    joined.set(geo.index.array.subarray(0, from));
    joined.set(plan.index, from);
    store.set(key, new THREE.BufferAttribute(joined, 1));
  }
  const worn = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) worn.setAttribute(name, attr);
  worn.setIndex(store.get(key));
  worn.boundingSphere = geo.boundingSphere?.clone() ?? null;
  Object.assign(worn.userData, geo.userData, { locks: { from, count: plan.roots.length, size: plan.size } });
  return worn;
}

/** Avant de dessiner geo (partagée par les bêtes d'une race) : la part de mèches de cette bête-ci. */
export function drawLocks(geo, share = 1) {
  const { locks } = geo.userData;
  if (locks) geo.setDrawRange(0, locks.from + Math.round(locks.count * share) * locks.size);
}
