// Géométrie des mèches de poil semées (furSow.js) : chacune est une petite bande de peau en peau, liée aux mêmes os que sa
// racine, couchée dans le sens du poil. Sans rendu : testé en node.
import * as THREE from 'three';

import { CARD_KINDS, CARD_VARIANTS, TINT_WIDTH } from './furSow.js';
import { tintAlong } from './furTint.js';
import { traceCard } from './furTrace.js';

/** Rangs de sommets d'une mèche selon sa longueur (m) : plus longue, elle se courbe davantage. */
const ROWS = [[0.014, 2], [0.03, 3], [Infinity, 4]];
/** Longueur de poil (m) à partir de laquelle le fond du pelage est tout à fait à l'ombre. */
const DEEP_LENGTH = 0.035;
/** Une mèche sur cinq roule sur le côté : c'est elle qui hérisse la silhouette. */
const LOOSE = { share: 0.22, roll: 1.1 };
const CALM_ROLL = 0.4;
/** La normale s'ouvre vers les bords et vers la pointe : la mèche a du volume. */
const BULGE = { side: 0.2, tip: 0.12 };
/** La racine s'enfonce un peu dans la peau (part de la longueur, au plus m) ; la pointe passe au-dessus (m) ; elle commence un peu avant (part). */
const ROOT = { sink: 0.06, max: 0.004, over: 0.0012, back: 0.06 };
/** Pied étroit (base) : la mèche reprend sa largeur en ce tiers de sa longueur. */
const WIDENS = 3;
/** Marge dans la case de l'atlas (ses voisines ne débordent pas quand l'image est réduite). */
const CELL_MARGIN = 0.015;

/** Attribut en demi-précision (2 octets par valeur), au nombre pair de composantes. */
function halfAttribute(count, size) {
  const padded = size + (size % 2);
  return new THREE.Float16BufferAttribute(new Uint16Array(count * padded), padded);
}

/** Premier rang de la mèche r : son pied, la normale de la peau (n), le sens du poil le long d'elle (t), ce qui la tient (held). */
function rootOf(r, { len, names }) {
  const n = new THREE.Vector3().fromArray(r.skin.normal);
  const t = r.dir.clone().addScaledVector(n, -r.dir.dot(n));
  if (t.lengthSq() < 1e-6) t.set(0, -1, 0).addScaledVector(n, n.y);
  t.normalize().applyAxisAngle(n, (r.rnd[0] - 0.5) * 2 * (r.spread ?? 0.3));
  const p = new THREE.Vector3().fromArray(r.skin.position).addScaledVector(t, -ROOT.back * len).addScaledVector(n, -Math.min(ROOT.max, len * ROOT.sink));
  return { p, n, t, held: { bones: r.bones, weights: r.weights, kept: names.map((name) => r.skin[name]) } };
}

/** Mèche droite : les points de ses rangs, à partir du premier (start). */
function straightCard({ start, len, droop, rise, rows }) {
  return Array.from({ length: rows }, (_, q) => {
    if (q === 0) return start;
    const v = q / (rows - 1);
    const p = start.p.clone().addScaledVector(start.t, len * v).addScaledVector(start.n, rise(v) - rise(0));
    p.y -= len * droop * v * v;
    return { ...start, p };
  });
}

/** Les rangs de la mèche r : droite, ou qui épouse la peau (skin, FurSkin). */
function pathOf(r, { rows, skin, names }) {
  const len = r.len * (0.65 + 0.7 * r.rnd[3]);
  const lift = (r.lift ?? 0.3) * (0.5 + r.rnd[2]);
  const sink = Math.min(ROOT.max, len * ROOT.sink);
  const rise = (v) => len * lift * (v - 0.55 * v * v) + ROOT.over * v - sink * (1 - v);
  const card = { start: rootOf(r, { len, names }), len, droop: r.droop ?? 0, rise, rows };
  return skin ? traceCard(card, skin, names) : straightCard(card);
}

/** Ce qui ne change pas le long de la mèche r : largeur, roulis, volume, touffe de l'atlas, ombre du fond, clarté. */
function traitsOf(r) {
  const cells = r.cells ?? 1;
  return {
    width: r.width * (0.8 + 0.4 * r.rnd[4]),
    base: r.base ?? 1,
    roll: (r.rnd[2] - 0.5) * 2 * (r.rnd[1] < (r.loose ?? LOOSE.share) ? LOOSE.roll : CALM_ROLL) * (r.roll ?? 1),
    bulge: r.bulge ?? 1,
    cells,
    cell: Math.floor(r.rnd[4] * 997) % (CARD_VARIANTS + 1 - Math.max(1, cells)),
    from: Math.max(0, 1 - cells) * ((r.rnd[2] * 100) % 1),
    isFlipped: (r.rnd[1] * 10) % 1 < 0.5,
    deep: r.deep ?? Math.min(1, r.len / DEEP_LENGTH),
    own: 0.5 + (r.rnd[5] - 0.5) * (r.tone ?? 1),
    kind: r.kind,
  };
}

const _s = new THREE.Vector3();
const _m = new THREE.Vector3();

/** Pose les deux sommets du rang q d'une mèche (x : ses traits ; tint : où lire sa couleur) à partir du sommet o. */
function layRow(dst, x, { point: { p, n, t, held }, v, o, tint }) {
  const half = x.width * 0.5 * (1 - 0.5 * v * v) * Math.min(1, x.base + v * WIDENS);
  _s.crossVectors(n, t).normalize().applyAxisAngle(t, x.roll);
  for (let e = 0; e < 2; e++) {
    const side = e ? 1 : -1;
    dst.position.setXYZ(o + e, p.x + _s.x * half * side, p.y + _s.y * half * side, p.z + _s.z * half * side);
    _m.copy(n).addScaledVector(_s, BULGE.side * x.bulge * side).addScaledVector(t, BULGE.tip * x.bulge * v).normalize();
    dst.normal.setXYZW(o + e, _m.x, _m.y, _m.z, 0);
    dst.cardT.setXYZW(o + e, t.x, t.y, t.z, 0);
    const across = CELL_MARGIN + (x.from + (x.isFlipped ? 1 - e : e) * x.cells) * (1 - 2 * CELL_MARGIN);
    dst.uv.setXY(o + e, (x.cell + across) / CARD_VARIANTS, 1 - (x.kind + 0.006 + v * 0.985) / CARD_KINDS);
    dst.cardAt.setXYZW(o + e, tint[0], tint[1], x.deep, x.own);
    dst.skinIndex.setXYZW(o + e, ...held.bones);
    dst.skinWeight.array.set(held.weights, (o + e) * 4);
    dst.kept.forEach(([, attr], k) => attr.array.set(held.kept[k].map(THREE.DataUtils.toHalfFloat), (o + e) * attr.itemSize));
  }
}

/** Les racines en points : la robe y est peinte, un point par mèche, dans l'image des couleurs (attribut bakeAt). */
function rootPoints(roots, places) {
  const geo = new THREE.BufferGeometry();
  for (const [name, value] of Object.entries(roots[0].skin)) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(roots.flatMap((r) => r.skin[name])), value.length));
  geo.setAttribute('bakeAt', new THREE.BufferAttribute(new Float32Array(places.flatMap(([x, y]) => [x * 2 - 1, y * 2 - 1])), 2));
  return geo;
}

/** Les attributs des sommets des mèches, vides ; keep : les attributs du pelage recopiés. */
function emptyCards(vertices, roots, keep) {
  const Bones = roots.some((r) => Math.max(...r.bones) > 255) ? Uint16Array : Uint8Array;
  return {
    position: new THREE.BufferAttribute(new Float32Array(vertices * 3), 3),
    normal: new THREE.BufferAttribute(new Int8Array(vertices * 4), 4, true),
    cardT: new THREE.BufferAttribute(new Int8Array(vertices * 4), 4, true),
    uv: new THREE.BufferAttribute(new Uint16Array(vertices * 2), 2, true),
    cardAt: new THREE.BufferAttribute(new Uint16Array(vertices * 4), 4, true),
    skinIndex: new THREE.BufferAttribute(new Bones(vertices * 4), 4),
    skinWeight: new THREE.BufferAttribute(new Uint8Array(vertices * 4), 4, true),
    kept: keep.map((name) => [name, halfAttribute(vertices, roots[0].skin[name].length)]),
  };
}

/**
 * Géométrie des mèches semées. Réglages d'une mèche, au choix (at, furSow.js) : loose (part de celles qui roulent sur le
 * côté), roll (part du roulis), base (largeur au pied : 1, celle de la mèche ; moins, il se cache sous les voisines),
 * bulge (volume, ×), cells (touffes de l'atlas côte à côte ; moins de 1 : une part de touffe, aux brins plus gros), deep
 * (ombre au fond du poil, 0 à 1 ; d'après sa longueur sans), tone (écart de clarté d'une mèche à l'autre, ×).
 * keep : attributs du pelage que lit son programme de sommets (embonpoint, souffle, coupe). skin : la peau à épouser
 * (FurSkin) ; sans elle, les mèches sont droites et gardent les attributs de leur racine. flow : la mèche prend la couleur
 * de la peau où elle passe (tintAlong) ; sans, celle de sa racine. Renvoie { geo, points, count, rows (hauteur de l'image
 * des couleurs) }.
 */
export function cardGeometry(roots, { keep = [], skin = null, flow = 0 } = {}) {
  const rowsOf = roots.map((r) => ROWS.find(([max]) => r.len < max)[1]);
  const rows = Math.ceil(roots.length / TINT_WIDTH);
  const dst = emptyCards(rowsOf.reduce((t, x) => t + x * 2, 0), roots, keep);
  const places = roots.map((_, i) => [((i % TINT_WIDTH) + 0.5) / TINT_WIDTH, (Math.floor(i / TINT_WIDTH) + 0.5) / rows]);
  const along = flow > 0 ? tintAlong(roots, flow) : (i) => i;
  const index = [];
  let first = 0;
  roots.forEach((r, i) => {
    const traits = traitsOf(r);
    pathOf(r, { rows: rowsOf[i], skin, names: keep }).forEach((point, q) => {
      const o = first + q * 2;
      layRow(dst, traits, { point, v: q / (rowsOf[i] - 1), o, tint: places[q ? along(i, point.p) : i] });
      if (q) index.push(o - 2, o, o - 1, o - 1, o, o + 1);
    });
    first += rowsOf[i] * 2;
  });
  const geo = new THREE.BufferGeometry();
  const { kept, ...own } = dst;
  for (const [name, attr] of [...Object.entries(own), ...kept]) geo.setAttribute(name, attr);
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return { geo, points: rootPoints(roots, places), count: roots.length, rows };
}
