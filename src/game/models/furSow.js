// Semis des mèches de poil (furCards.js) : où elles sont plantées sur la peau, et leur géométrie. Sans rendu : testé en
// node. Une mèche est une petite bande de peau en peau, liée aux mêmes os que sa racine, couchée dans le sens du poil.
import * as THREE from 'three';

/** Les genres de poil de l'atlas public/textures/poil-meches.webp (tools/poil/meches.mjs), une ligne chacun. */
export const CARD_KIND = { short: 0, long: 1, wool: 2, coarse: 3 };
export const CARD_KINDS = 4;
/** Mèches différentes par genre. */
const VARIANTS = 8;
/** Largeur (points) de l'image des couleurs : un point par mèche. */
export const TINT_WIDTH = 64;
/** Rangs de sommets d'une mèche selon sa longueur (m) : plus longue, elle se courbe davantage. */
const ROWS = [[0.014, 2], [0.03, 3], [Infinity, 4]];
/** Longueur de poil (m) à partir de laquelle le fond du pelage est tout à fait à l'ombre. */
const DEEP_LENGTH = 0.035;
/** Une mèche sur cinq roule sur le côté : c'est elle qui hérisse la silhouette. */
const LOOSE = { share: 0.22, roll: 1.1 };
const CALM_ROLL = 0.4;
/** La normale s'ouvre vers les bords et vers la pointe : la mèche a du volume. */
const BULGE = { side: 0.2, tip: 0.12 };
/** La racine s'enfonce un peu dans la peau (part de la longueur, au plus m) ; la pointe passe au-dessus (m). */
const ROOT = { sink: 0.06, max: 0.004, over: 0.0012 };
/** Marge dans la case de l'atlas (ses voisines ne débordent pas quand l'image est réduite). */
const CELL_MARGIN = 0.015;

/** Hasard fixe : le même pelage à chaque construction. */
function random(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lecteur des attributs du pelage en un point (w) d'un triangle (tri) : remplit root. */
function skinReader(attributes) {
  const names = Object.keys(attributes).filter((k) => !k.startsWith('skin'));
  const root = Object.fromEntries(names.map((k) => [k, new Array(attributes[k].itemSize).fill(0)]));
  const read = (tri, w) => {
    for (const k of names) {
      const a = attributes[k];
      const out = root[k];
      for (let c = 0; c < out.length; c++) out[c] = a.getComponent(tri[0], c) * w[0] + a.getComponent(tri[1], c) * w[1] + a.getComponent(tri[2], c) * w[2];
    }
    const l = Math.hypot(...root.normal) || 1;
    for (let c = 0; c < 3; c++) root.normal[c] /= l;
    return root;
  };
  return read;
}

/** Les quatre os qui portent le plus le point (w) du triangle : { bones, weights }. */
function skinAt({ skinIndex, skinWeight }, tri, w) {
  const bones = [];
  const sums = [];
  for (let v = 0; v < 3; v++) for (let c = 0; c < 4; c++) {
    const k = skinWeight.getComponent(tri[v], c) * w[v];
    if (!(k > 0)) continue;
    const b = skinIndex.getComponent(tri[v], c);
    const i = bones.indexOf(b);
    if (i >= 0) sums[i] += k;
    else {
      bones.push(b);
      sums.push(k);
    }
  }
  const order = bones.map((_, i) => i).sort((a, b) => sums[b] - sums[a]).slice(0, 4);
  const total = order.reduce((t, i) => t + sums[i], 0) || 1;
  // (en 255e, de somme juste : sinon la mèche glisserait de quelques millimètres vers l'origine)
  const weights = [0, 1, 2, 3].map((c) => Math.round(((sums[order[c]] ?? 0) / total) * 255));
  weights[0] += 255 - weights.reduce((t, x) => t + x, 0);
  return { bones: [0, 1, 2, 3].map((c) => bones[order[c]] ?? 0), weights };
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** Aire du triangle tri de la peau position. */
function areaOf(position, tri) {
  _a.fromBufferAttribute(position, tri[0]);
  _b.fromBufferAttribute(position, tri[1]).sub(_a);
  _c.fromBufferAttribute(position, tri[2]).sub(_a);
  return _b.cross(_c).length() / 2;
}

/** Cumul des poids des triangles : leur aire, divisée par la surface que couvre une mèche à cet endroit. */
function weighTriangles({ position, pose }, corners, n, hairAt) {
  const sum = new Float64Array(n + 1);
  const middle = [1 / 3, 1 / 3, 1 / 3];
  for (let t = 0; t < n; t++) {
    const tri = corners(t);
    const hair = hairAt(tri, middle);
    let weight = 0;
    if (hair?.len > 0) weight = Math.max(areaOf(position, tri), pose ? areaOf(pose, tri) : 0) / (hair.len * hair.width);
    sum[t + 1] = sum[t] + weight;
  }
  return sum;
}

/**
 * Sème les mèches sur le pelage geo (indexé, lié à un squelette). at(root) : le poil en un point de la peau (root : ses
 * attributs, position, normal, uv, cmpRest…) → { len, width (m), dir (Vector3, sens du poil), lift (relevé, 0 à 1),
 * droop (retombée), spread (désordre, rad), kind (CARD_KIND), et, au choix, slice (part de la largeur
 * de la case de l'atlas montrée : plus petite, les brins sont plus gros), tone (écart de clarté d'une mèche à l'autre),
 * roll (part du roulis), base (largeur au pied : 1, celle de la mèche ; moins, le pied se cache sous les voisines), deep
 * (ombre au fond du pelage, 0 à 1 ; d'après la longueur sinon) }, ou null (pas de poil ici).
 * count : nombre visé. pose : attribut de la peau dans la pose montrée (elle s'y étire : autant de mèches qu'il en faut).
 * Renvoie les racines, mélangées (les premières couvrent déjà tout l'animal), ou null.
 */
export function sowCards(geo, { at, count, seed = 7, pose = null }) {
  const { attributes } = geo;
  const index = geo.index.array;
  const drawn = Number.isFinite(geo.drawRange.count) ? geo.drawRange.count : index.length;
  const n = Math.floor(Math.min(index.length, drawn) / 3);
  const read = skinReader(attributes);
  const corners = (t) => [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
  const sum = weighTriangles({ position: attributes.position, pose: attributes[pose] }, corners, n, (tri, w) => at(read(tri, w)));
  const total = sum[n];
  if (!(total > 0)) return null;
  const rnd = random(seed);
  const roots = [];
  let t = 0;
  for (let k = 0; k < count; k++) {
    const goal = ((k + rnd()) / count) * total;
    while (t < n - 1 && sum[t + 1] < goal) t++;
    let u = rnd();
    let v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const tri = corners(t);
    const w = [1 - u - v, u, v];
    const root = read(tri, w);
    const hair = at(root);
    if (!(hair?.len > 0)) continue;
    const skin = Object.fromEntries(Object.entries(root).map(([name, value]) => [name, value.slice()]));
    roots.push({ ...hair, dir: hair.dir.clone(), skin, ...skinAt(attributes, tri, w), rnd: [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()] });
  }
  for (let i = roots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [roots[i], roots[j]] = [roots[j], roots[i]];
  }
  return roots;
}

/** Attribut en demi-précision (2 octets par valeur), au nombre pair de composantes. */
function halfAttribute(count, size) {
  const padded = size + (size % 2);
  return new THREE.Float16BufferAttribute(new Uint16Array(count * padded), padded);
}

const _n = new THREE.Vector3();
const _t = new THREE.Vector3();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _m = new THREE.Vector3();

/** Repère de la mèche r : _n (normale de la peau), _t (sens du poil, le long de la peau), _s (en travers). */
function frameCard(r) {
  _n.fromArray(r.skin.normal);
  _t.copy(r.dir).addScaledVector(_n, -r.dir.dot(_n));
  if (_t.lengthSq() < 1e-6) _t.set(0, -1, 0).addScaledVector(_n, _n.y);
  _t.normalize().applyAxisAngle(_n, (r.rnd[0] - 0.5) * 2 * (r.spread ?? 0.3));
  _s.crossVectors(_n, _t).normalize();
  const isLoose = r.rnd[1] < LOOSE.share;
  _s.applyAxisAngle(_t, (r.rnd[2] - 0.5) * 2 * (isLoose ? LOOSE.roll : CALM_ROLL) * (r.roll ?? 1));
}

/** Pose les sommets de la mèche r à partir du sommet first (dst : les attributs). */
function layCard(dst, r, { first, rows, at }) {
  frameCard(r);
  const len = r.len * (0.65 + 0.7 * r.rnd[3]);
  const width = r.width * (0.8 + 0.4 * r.rnd[4]);
  const lift = (r.lift ?? 0.3) * (0.5 + r.rnd[2]);
  const deep = r.deep ?? Math.min(1, r.len / DEEP_LENGTH);
  const cell = Math.floor(r.rnd[4] * 997) % VARIANTS;
  const isFlipped = (r.rnd[1] * 10) % 1 < 0.5;
  const slice = r.slice ?? 1;
  const from = (1 - slice) * ((r.rnd[2] * 100) % 1);
  const own = 0.5 + (r.rnd[5] - 0.5) * (r.tone ?? 1);
  for (let q = 0; q < rows; q++) {
    const v = q / (rows - 1);
    _p.fromArray(r.skin.position)
      .addScaledVector(_t, len * (v - 0.06))
      .addScaledVector(_n, len * lift * (v - 0.55 * v * v) + ROOT.over * v - Math.min(ROOT.max, len * ROOT.sink) * (1 - v));
    _p.y -= len * (r.droop ?? 0) * v * v;
    const half = width * 0.5 * (1 - 0.5 * v * v) * Math.min(1, (r.base ?? 1) + v * 3);
    for (let e = 0; e < 2; e++) {
      const o = first + q * 2 + e;
      const side = e ? 1 : -1;
      dst.position.setXYZ(o, _p.x + _s.x * half * side, _p.y + _s.y * half * side, _p.z + _s.z * half * side);
      _m.copy(_n).addScaledVector(_s, BULGE.side * side).addScaledVector(_t, BULGE.tip * v).normalize();
      dst.normal.setXYZW(o, _m.x, _m.y, _m.z, 0);
      dst.cardT.setXYZW(o, _t.x, _t.y, _t.z, 0);
      const across = CELL_MARGIN + (from + (isFlipped ? 1 - e : e) * slice) * (1 - 2 * CELL_MARGIN);
      dst.uv.setXY(o, (cell + across) / VARIANTS, 1 - (r.kind + 0.006 + v * 0.985) / CARD_KINDS);
      dst.cardAt.setXYZW(o, at[0], at[1], deep, own);
      dst.skinIndex.setXYZW(o, ...r.bones);
      dst.skinWeight.array.set(r.weights, o * 4);
      for (const [name, attr] of dst.kept) attr.array.set(r.skin[name].map(THREE.DataUtils.toHalfFloat), o * attr.itemSize);
    }
  }
}

/** Les racines en points : la robe y est peinte, un point par mèche, dans l'image des couleurs (attribut bakeAt). */
function rootPoints(roots, places) {
  const geo = new THREE.BufferGeometry();
  for (const [name, value] of Object.entries(roots[0].skin)) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(roots.flatMap((r) => r.skin[name])), value.length));
  geo.setAttribute('bakeAt', new THREE.BufferAttribute(new Float32Array(places.flatMap(([x, y]) => [x * 2 - 1, y * 2 - 1])), 2));
  return geo;
}

/**
 * Géométrie des mèches semées. keep : attributs du pelage que lit son programme de sommets (embonpoint, souffle,
 * coupe), recopiés de la racine. Renvoie { geo, points, count, rows (hauteur de l'image des couleurs) }.
 */
export function cardGeometry(roots, keep = []) {
  const rowsOf = roots.map((r) => ROWS.find(([max]) => r.len < max)[1]);
  const vertices = rowsOf.reduce((t, x) => t + x * 2, 0);
  const rows = Math.ceil(roots.length / TINT_WIDTH);
  const Bones = roots.some((r) => Math.max(...r.bones) > 255) ? Uint16Array : Uint8Array;
  const dst = {
    position: new THREE.BufferAttribute(new Float32Array(vertices * 3), 3),
    normal: new THREE.BufferAttribute(new Int8Array(vertices * 4), 4, true),
    cardT: new THREE.BufferAttribute(new Int8Array(vertices * 4), 4, true),
    uv: new THREE.BufferAttribute(new Uint16Array(vertices * 2), 2, true),
    cardAt: new THREE.BufferAttribute(new Uint16Array(vertices * 4), 4, true),
    skinIndex: new THREE.BufferAttribute(new Bones(vertices * 4), 4),
    skinWeight: new THREE.BufferAttribute(new Uint8Array(vertices * 4), 4, true),
    kept: keep.map((name) => [name, halfAttribute(vertices, roots[0].skin[name].length)]),
  };
  const index = [];
  const places = roots.map((_, i) => [((i % TINT_WIDTH) + 0.5) / TINT_WIDTH, (Math.floor(i / TINT_WIDTH) + 0.5) / rows]);
  let first = 0;
  roots.forEach((r, i) => {
    layCard(dst, r, { first, rows: rowsOf[i], at: places[i] });
    for (let q = 0; q < rowsOf[i] - 1; q++) {
      const o = first + q * 2;
      index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
    first += rowsOf[i] * 2;
  });
  const geo = new THREE.BufferGeometry();
  const { kept, ...own } = dst;
  for (const [name, attr] of [...Object.entries(own), ...kept]) geo.setAttribute(name, attr);
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return { geo, points: rootPoints(roots, places), count: roots.length, rows };
}
