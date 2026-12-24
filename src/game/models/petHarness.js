// 🎽 Le harnais du chien : une sangle derrière les coudes, une bande douce devant le poitrail, un coussin et sa poignée
// sur le dos. Porté, il est taillé sur les mesures de sa race (model.dogFit) et suit son squelette ; au magasin, il tient
// debout tout seul. Un seul maillage peint.

import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { BLANKET_COLORS } from '../../sim/gear.js';
import { skinCount } from './furLocks.js';
import { PaintedSet } from './paintedSet.js';
import { shade } from './petToyShapes.js';
import { loft, solid } from './shapes.js';

const TRIM = 0xefe9dc; // (le liseré qui se voit la nuit)
const DARK = 0x2c2a2a;
const GIRTH_AT = 0.74; // (de la hanche à l'épaule : juste derrière les coudes)
const CHEST_ANGLE = 1.74; // (rad depuis le dos : la bande part un peu sous le milieu du flanc)
const WIDTH = { k: 0.045, min: 0.006, max: 0.0125 }; // (demi-largeur des sangles, part de la longueur du tronc ; m)
const THICK = 0.0032;
const SLICE = 0.02; // (m) : épaisseur de la coupe mesurée devant le poitrail
const GAP = 0.009; // (m) : le poil dessous
const OVER_COAT = 0.01; // (m) : par-dessus son manteau

/** Une sangle plate le long de pts ; side : le sens de sa largeur. */
function band(pts, halfWidth, thick, side) {
  const geo = solid(loft(pts.map((p) => ({ p, rx: halfWidth, ry: thick })), { radial: 6, sub: 1, side, capStart: true, capEnd: true }));
  geo.deleteAttribute('furUv');
  return geo;
}

/** L'enveloppe d'un nuage de points [x, y] : une sangle tendue ne rentre pas dans les creux. */
function hull(points) {
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...half(sorted), ...half(sorted.reverse())];
}

/** À quelle distance du centre est l'enveloppe, dans la direction [dx, dy] ? */
function reach(shape, [dx, dy]) {
  let far = 0;
  shape.forEach(([ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length];
    const [ex, ey] = [bx - ax, by - ay];
    const det = ex * dy - ey * dx;
    if (Math.abs(det) < 1e-9) return;
    const along = (ax * -dy + ay * dx) / det;
    if (along < -1e-6 || along > 1 + 1e-6) return;
    far = Math.max(far, (ax + ex * along) * dx + (ay + ey * along) * dy);
  });
  return far;
}

/** La coupe du tronc la plus proche de z : { z, yc, shape (enveloppe, autour du centre) }. */
function trunkCut(fit, z) {
  const ring = fit.rings.reduce((a, b) => (Math.abs(b[0] - z) < Math.abs(a[0] - z) ? b : a));
  const [at, r, yc = fit.ycAt] = ring;
  const under = -r[r.length / 2]; // (le sternum : la sangle passe derrière les pattes, pas dessous)
  const points = [...r].map((v, k) => [Math.sin((k / r.length) * Math.PI * 2) * v, Math.max(under, Math.cos((k / r.length) * Math.PI * 2) * v)]);
  return { z: at, yc, shape: hull(points) };
}

/** La coupe à plat du poitrail, devant la sangle, de flanc (side) à flanc : l'enveloppe, autour de (midX, z). Sans la tête. */
function chestCut(model, [side, y, z]) {
  const { midX, collar } = model.dogFit;
  const { center, axis } = collar.rest;
  const geo = model.coatMesh.geometry;
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  const points = [[-side, 0], [side, 0]];
  for (let i = 0, n = skinCount(geo); i < n; i++) {
    p.fromBufferAttribute(pos, i);
    if (Math.abs(p.y - y) > SLICE || p.z < z || p.sub(center).dot(axis) > 0) continue;
    points.push([p.x + center.x - midX, p.z + center.z - z]);
  }
  return hull(points);
}

/** Le harnais porté : ses sangles, ajoutées dans set (repère du chien). */
function fitted(set, model, { color, gap }) {
  const fit = model.dogFit;
  const long = fit.shZ - fit.hipZ;
  const w = Math.min(WIDTH.max, Math.max(WIDTH.min, long * WIDTH.k));
  const { z, yc, shape } = trunkCut(fit, fit.hipZ + long * GIRTH_AT);
  const around = (a, out = gap) => {
    const r = reach(shape, [Math.sin(a), Math.cos(a)]) + out;
    return [fit.midX + Math.sin(a) * r, yc + Math.cos(a) * r, z];
  };
  const arc = (a0, a1, n, out) => Array.from({ length: n + 1 }, (_, i) => around(a0 + ((a1 - a0) * i) / n, out));
  set.add(band(arc(0, Math.PI * 2, 30), w, THICK, [0, 0, 1]), DARK);
  // La bande du poitrail, de flanc à flanc, et son liseré.
  const [side, y] = around(CHEST_ANGLE, 0);
  const chest = chestCut(model, [side - fit.midX, y, z]);
  const front = (out) => Array.from({ length: 25 }, (_, i) => {
    const b = -Math.PI / 2 + (Math.PI * i) / 24;
    const r = reach(chest, [Math.sin(b), Math.cos(b)]) + out;
    return [fit.midX + Math.sin(b) * r, y, z + Math.cos(b) * r];
  });
  set.add(band(front(gap), w * 1.25, THICK, [0, 1, 0]), color);
  set.add(band(front(gap + THICK * 0.7), w * 0.28, THICK * 0.6, [0, 1, 0]), TRIM);
  // Le coussin du dos et sa poignée ; une boucle de chaque côté.
  set.add(band(arc(-0.85, 0.85, 12, gap + 0.002), w * 2.7, THICK * 1.5, [0, 0, 1]), color);
  const [, top] = around(0, gap + THICK * 1.5);
  set.add(band(Array.from({ length: 9 }, (_, i) => [fit.midX, top + Math.sin((Math.PI * i) / 8) * w * 1.7, z + (i / 4 - 1) * w * 2]), w * 0.5, THICK * 0.7, [1, 0, 0]), DARK);
  for (const s of [-1, 1]) {
    const a = s * 1.25;
    set.box([0.006, w * 2.3, w * 2.5], shade(DARK, 1.7), around(a, gap + THICK), [0, 0, Math.PI / 2 - a]);
  }
}

/** Le met au chien : add est celui de gearModels.js (add.skin lie la pièce au squelette). */
export function wearHarness(model, gear, add) {
  if (!model.dogFit.rings?.length || !model.coatMesh) return;
  const set = new PaintedSet();
  fitted(set, model, { color: BLANKET_COLORS[gear.harness.color] ?? BLANKET_COLORS.red, gap: GAP + (gear.blanket ? OVER_COAT : 0) });
  const { geometry, material } = set.build({ roughness: 0.75 });
  // (chaque point cherche son os sur la peau : les points confondus une seule fois)
  add.skin(add(model.root, mergeVertices(geometry), material));
  geometry.dispose();
}

const stands = new Map();

/** Le même, posé debout (magasin, sellerie) : la géométrie est gardée, une par couleur. */
export function harnessModel(color) {
  if (!stands.has(color)) {
    const set = new PaintedSet();
    standing(set, BLANKET_COLORS[color] ?? BLANKET_COLORS.red);
    const mesh = set.build({ roughness: 0.75 });
    for (const x of [mesh.geometry, mesh.material]) x.userData.shared = true;
    stands.set(color, mesh);
  }
  const { geometry, material } = stands.get(color);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return new THREE.Group().add(mesh);
}

/** Le harnais vide, à la taille d'un chien moyen : la sangle debout, la bande devant. */
export function standing(set, color) {
  const [rx, ry, cy, back] = [0.082, 0.104, 0.112, -0.05];
  const around = (a, out = 0) => [Math.sin(a) * (rx + out), cy + Math.cos(a) * (ry + out), back];
  const arc = (a0, a1, n, out) => Array.from({ length: n + 1 }, (_, i) => around(a0 + ((a1 - a0) * i) / n, out));
  set.add(band(arc(0, Math.PI * 2, 30), 0.011, THICK, [0, 0, 1]), DARK);
  const front = (out) => Array.from({ length: 21 }, (_, i) => {
    const b = -Math.PI / 2 + (Math.PI * i) / 20;
    return [Math.sin(b) * (rx + out), cy - 0.012 * Math.cos(b), back + Math.cos(b) * (0.155 + out)];
  });
  set.add(band(front(0.001), 0.014, THICK, [0, 1, 0]), color);
  set.add(band(front(0.0035), 0.0032, THICK * 0.6, [0, 1, 0]), TRIM);
  set.add(band(arc(-0.85, 0.85, 12, 0.002), 0.03, THICK * 1.6, [0, 0, 1]), color);
  set.add(band(Array.from({ length: 9 }, (_, i) => [0, cy + ry + 0.006 + Math.sin((Math.PI * i) / 8) * 0.02, back + (i / 4 - 1) * 0.024]), 0.006, THICK * 0.8, [1, 0, 0]), DARK);
  for (const s of [-1, 1]) set.box([0.007, 0.026, 0.028], shade(DARK, 1.7), around(s * 1.25, 0.004), [0, 0, Math.PI / 2 - s * 1.25]);
}
