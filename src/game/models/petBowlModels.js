// 🥣 Les gamelles à son nom (src/sim/petBowls.js) et les bocaux de friandises de l'animalerie. Une gamelle : un
// maillage peint et une petite étiquette au nom de l'animal ; elle prend la taille de celui qui mange dedans.

import * as THREE from 'three';

import { BOWL_COLORS } from '../../sim/petBowls.js';
import { PaintedSet } from './paintedSet.js';
import { ball, placed, shade, turned } from './petToyShapes.js';

const STEEL = 0xc9ced2;
const RUBBER = 0x37393b;
const OAK = 0xc99a62;
const NAME_PX = [256, 80];
const NAME_FONT = "700 52px 'Baloo 2', 'Avenir Next', system-ui, sans-serif";

// Le flanc de chaque bol, du bas vers le haut [rayon, hauteur] : le nom s'y colle.
const WALLS = {
  steel: [[0.095, 0.008], [0.0885, 0.03], [0.084, 0.05], [0.086, 0.0545]],
  ceramic: [[0.066, 0], [0.071, 0.002], [0.086, 0.018], [0.0955, 0.04], [0.0985, 0.058], [0.0965, 0.064]],
};

/** Bol d'inox : un pied de caoutchouc, les flancs de couleur, l'intérieur brillant. */
function steel(set, color, lite) {
  const seg = lite ? 16 : 40;
  set.add(turned([[0.084, 0], [0.098, 0.001], [0.099, 0.009], [0.094, 0.011]], seg), RUBBER);
  set.add(turned(WALLS.steel, seg), color);
  set.add(turned([[0.086, 0.054], [0.0885, 0.0565], [0.087, 0.0585], [0.082, 0.056], [0.071, 0.03], [0.058, 0.0165], [0, 0.014]], seg), STEEL);
}

/** Bol de céramique : rond, épais, émaillé, crème dedans. */
function ceramic(set, color, lite) {
  const seg = lite ? 16 : 40;
  set.add(turned(WALLS.ceramic, seg), color);
  set.add(turned([[0.0965, 0.0636], [0.092, 0.0652], [0.087, 0.061], [0.081, 0.038], [0.066, 0.018], [0, 0.0135]], seg), 0xf6efe0);
  set.add(new THREE.TorusGeometry(0.0905, 0.0017, lite ? 4 : 7, seg), shade(color, 1.6), [0, 0.0265, 0], [Math.PI / 2, 0, 0]);
}

/** Deux bols dans un petit meuble de bois : l'eau et les croquettes. */
function duo(set, color, lite) {
  const seg = lite ? 14 : 32;
  set.box([0.34, 0.016, 0.18], OAK, [0, 0.082, 0]);
  for (const s of [-1, 1]) set.box([0.016, 0.075, 0.17], shade(OAK, 0.9), [s * 0.155, 0.0375, 0]);
  set.box([0.294, 0.05, 0.012], color, [0, 0.049, 0.078]);
  for (const s of [-1, 1]) {
    set.add(turned([[0.06, 0.088], [0.0735, 0.0895], [0.0735, 0.094], [0.066, 0.0945], [0.056, 0.06], [0, 0.056]], seg), STEEL, [s * 0.077, 0, 0]);
    if (s < 0) set.add(new THREE.CircleGeometry(0.061, seg), 0x9fd0e4, [s * 0.077, 0.081, 0], [-Math.PI / 2, 0, 0]);
    else kibble(set, [s * 0.077, 0.07, 0], 0.045, lite);
  }
}

/** Un petit tas de croquettes. */
export function kibble(set, [x, y, z], r, lite) {
  const n = lite ? 7 : 26;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.5) / n) * r;
    const c = [0xa8713f, 0xb8824c, 0x94602f][i % 3];
    set.add(new THREE.CylinderGeometry(0.0072, 0.0072, 0.005, 7), c, [x + Math.cos(a) * d, y + (1 - d / r) * 0.013, z + Math.sin(a) * d], [0.5 * Math.sin(i), a, 0.4 * Math.cos(i * 2)]);
  }
}

const MODELS = { steel, ceramic, duo };
/** Où s'écrit le nom : à cette hauteur (m), large de w ; z : sur le devant plat du petit meuble. */
const NAME_AT = { steel: { y: 0.031, w: 0.1 }, ceramic: { y: 0.0435, w: 0.092 }, duo: { y: 0.049, w: 0.13, z: 0.0848 } };
const NAME_GAP = 0.0009; // (m) : l'encre, juste au-dessus de l'émail
const NAME_ROWS = 6;
export const BOWL_SIZE = { steel: { r: 0.1, h: 0.06 }, ceramic: { r: 0.1, h: 0.066 }, duo: { r: 0.19, h: 0.1 } };

/** Pose une gamelle (sans nom) dans un ensemble peint : { color (clé), at, turn, scale, lite }. */
export function addBowl(set, model, { color = 'cream', lite = false, full = true, ...where } = {}) {
  placed(set, where, (s) => {
    MODELS[model](s, BOWL_COLORS[color] ?? BOWL_COLORS.cream, lite);
    if (full && model !== 'duo') kibble(s, [0, 0.03, 0], 0.058, lite);
  });
}

/** Le rayon du bol à la hauteur y. */
function radiusAt(wall, y) {
  const i = Math.max(1, wall.findIndex(([, top]) => top >= y));
  const [[r0, y0], [r1, y1]] = [wall[i - 1], wall[i]];
  return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
}

/** La surface du nom : un morceau du flanc, ou une plaque droite. */
function nameSurface(model) {
  const { y, w, z } = NAME_AT[model];
  const h = (w * NAME_PX[1]) / NAME_PX[0];
  if (!WALLS[model]) return new THREE.PlaneGeometry(w, h).translate(0, y, z + NAME_GAP);
  const rows = Array.from({ length: NAME_ROWS + 1 }, (_, i) => y - h / 2 + (h * i) / NAME_ROWS);
  const angle = w / radiusAt(WALLS[model], y);
  const surface = new THREE.LatheGeometry(rows.map((row) => new THREE.Vector2(radiusAt(WALLS[model], row) + NAME_GAP, row)), 12, -angle / 2, angle);
  surface.normalizeNormals(); // (LatheGeometry laisse la dernière rangée sans longueur)
  return surface;
}

/** Le nom, écrit à la main sur l'émail : une petite image, courbée comme le bol. */
function nameLabel(name, model, color) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = NAME_PX;
  const ctx = canvas.getContext('2d');
  ctx.font = NAME_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color === 'navy' ? '#f6efe0' : '#3b2c22';
  ctx.fillText(name, NAME_PX[0] / 2, NAME_PX[1] / 2 + 2, NAME_PX[0] - 16);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(nameSurface(model), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.userData.noOccluder = true;
  return mesh;
}

/** Une gamelle à son nom : un groupe posé au sol. À libérer avec disposeBowl. */
export function petBowlModel({ model, color, name = '', scale = 1, full = true }) {
  const set = new PaintedSet();
  addBowl(set, model, { color, full });
  const group = new THREE.Group();
  group.add(set.build({ roughness: 0.34, metalness: model === 'ceramic' ? 0 : 0.12 }));
  if (name) group.add(nameLabel(name, model, color));
  group.scale.setScalar(scale);
  return group;
}

export function disposeBowl(group) {
  group.removeFromParent();
  group.traverse((o) => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose?.();
  });
}

// ---------------------------------------------------------------- les friandises

const JAR = { r: 0.062, h: 0.15, fill: 0.047 }; // (fill : les friandises, à plat contre le verre)
export const JAR_SIZE = { r: 0.066, h: 0.19 };
const TREAT_COLORS = { biscuit: 0xc98f4e, chicken: 0xd9a55c, salmon: 0xe08e72, sausage: 0xa5553a, cream: 0xf1e3c4 };

/** Une friandise à sa forme : os, bouchée, petit poisson, saucisse, pastille. */
export function addTreat(set, id, { lite = false, ...where } = {}) {
  const c = TREAT_COLORS[id];
  placed(set, where, (s) => {
    if (id === 'biscuit') {
      s.box([0.022, 0.006, 0.009], c, [0, 0.003, 0]);
      for (const x of [-1, 1]) for (const z of [-1, 1]) s.add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.006, lite ? 5 : 10), c, [x * 0.0125, 0.003, z * 0.0048]);
    } else if (id === 'salmon') {
      s.add(ball(0.011, lite), c, [0, 0.004, 0], [0, 0, 0], [1.25, 0.36, 0.72]);
      s.add(new THREE.ConeGeometry(0.0085, 0.012, 6), c, [-0.0165, 0.004, 0], [0, 0, -Math.PI / 2], [0.45, 1, 1]);
    } else if (id === 'sausage') s.add(new THREE.CapsuleGeometry(0.0055, 0.026, lite ? 2 : 4, lite ? 5 : 10), c, [0, 0.0055, 0], [0, 0, Math.PI / 2]);
    else if (id === 'cream') s.add(ball(0.0085, lite), c, [0, 0.004, 0], [0, 0, 0], [1, 0.5, 1]);
    else s.add(new THREE.BoxGeometry(0.014, 0.011, 0.013), c, [0, 0.0055, 0], [0, 0.4, 0]);
  });
}

/** Un bocal plein : les friandises (ensemble peint) et son verre (glass : un autre ensemble, transparent). */
export function addJar(set, glass, id, { at = [0, 0, 0], turn = 0, lite = false } = {}) {
  const n = lite ? 15 : 76;
  placed(set, { at, turn }, (s) => {
    const c = TREAT_COLORS[id];
    s.add(new THREE.CylinderGeometry(JAR.fill, JAR.fill, JAR.h * 0.66, lite ? 10 : 20), shade(c, 0.72), [0, JAR.h * 0.34, 0]);
    for (let i = 0; i < n; i++) {
      const a = i * 3.5804; // (deux suites sans lien entre elles : le bocal se remplit partout)
      const y = 0.012 + ((i * 0.7548776662) % 1) * JAR.h * 0.66;
      placed(s, { at: [Math.sin(a) * JAR.fill, y, Math.cos(a) * JAR.fill], turn: a, tilt: [Math.PI / 2, 0] }, () => addTreat(s, id, { turn: i * 1.7, lite }));
    }
    for (let i = 0; i < n / 3; i++) addTreat(s, id, { at: [Math.cos(i * 2.4) * JAR.r * 0.55, JAR.h * 0.68, Math.sin(i * 2.4) * JAR.r * 0.55], turn: i, tilt: [0.3, 0.2], lite });
    s.add(new THREE.CylinderGeometry(JAR.r * 0.86, JAR.r * 0.86, 0.022, lite ? 12 : 26), OAK, [0, JAR.h + 0.011, 0]);
    s.add(ball(0.011, lite), OAK, [0, JAR.h + 0.03, 0]);
  });
  placed(glass, { at, turn }, (s) => s.add(turned([[JAR.r, 0], [JAR.r, JAR.h * 0.9], [JAR.r * 0.88, JAR.h]], lite ? 12 : 26), 0xffffff));
}

/** Le verre des bocaux : une seule matière, presque invisible. */
export const glassOptions = { transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false };

/** Un bocal seul et trois friandises devant. */
export function treatModel(id) {
  const set = new PaintedSet();
  const glass = new PaintedSet();
  addJar(set, glass, id);
  for (let i = 0; i < 3; i++) addTreat(set, id, { at: [-0.03 + i * 0.03, 0, 0.092 + (i % 2) * 0.012], turn: i * 1.3 + 0.4, scale: 1.25 });
  const group = new THREE.Group();
  const jar = glass.build(glassOptions);
  jar.castShadow = false;
  group.add(set.build({ roughness: 0.8 }), jar);
  return group;
}
