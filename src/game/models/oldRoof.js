// Un vieux toit à deux pans (faîte le long de X) : des pans épais qui ont un peu fléchi entre les pignons, un faîtage de
// tuiles rondes en terre cuite posées une à une, des planches de rive, des gouttières et leurs descentes, et ses
// bourrelets de neige. Repère : le haut des murs à y = 0, le faîte à y = h.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { add } from './interiorKit.js';
import { roofSnowEdges } from './snowEdges.js';

const SHEET = { thick: 0.13, stepX: 0.9, stepZ: 4 };
const SAG = { ridge: 0.011, belly: 0.03, bump: 0.014 }; // flèche du faîte (part de la longueur), ventre des pans, bosses (m)
const RIDGE = { radius: 0.125, flare: 0.022, long: 0.42, step: 0.36, sides: 7, lift: 0.035 };
const GUTTER = { radius: 0.065, pipe: 0.042, sides: 7 };
const VERGE = { thick: 0.05, high: 0.22 };

/** De combien le toit s'est affaissé en x (long du faîte), à la part t de la pente (0 au faîte, 1 à la gouttière). */
function sagAt(x, t, half) {
  const k = Math.max(0, 1 - (x / half) ** 2);
  const wave = Math.sin(x * 1.9 + 0.7) * 0.6 + Math.sin(x * 3.7 + t * 5) * 0.4;
  return k * (SAG.ridge * half * 2 * (1 - t) ** 1.2 + SAG.belly * Math.sin(Math.PI * t) + SAG.bump * wave * (1 - t * t));
}

/** Un pan (side : +1 vers +Z, -1 vers -Z) : le dessus en maille souple, le dessous et les chants à plat. */
function sheet(side, { half, reach, rise, low }) {
  const nx = Math.ceil((half * 2) / SHEET.stepX);
  const nz = SHEET.stepZ;
  const point = (i, j, lift) => {
    const [x, t] = [(i / nx - 0.5) * half * 2, j / nz];
    return new THREE.Vector3(x, low + rise * (1 - t) + lift - (lift > 0 ? sagAt(x, t, half) : 0), side * reach * t);
  };
  const triangles = [];
  const quad = (a, b, c, d) => triangles.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) quad(...[[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => point(a, b, SHEET.thick)));
    quad(point(i, nz, SHEET.thick), point(i, nz, 0), point(i + 1, nz, 0), point(i + 1, nz, SHEET.thick));
  }
  quad(point(0, 0, 0), point(nx, 0, 0), point(nx, nz, 0), point(0, nz, 0));
  const top = triangles.length;
  const position = new Float32Array(top * 3);
  triangles.forEach((p, i) => p.toArray(position, i * 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(top * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Le faîtage : des tuiles demi-rondes qui se recouvrent, chacune un peu de travers. */
function ridgeTiles({ half, top }) {
  const tiles = [];
  const count = Math.round((half * 2) / RIDGE.step);
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * half * 2;
    const tilt = Math.sin(i * 12.9) * 0.02;
    const g = new THREE.CylinderGeometry(RIDGE.radius, RIDGE.radius + RIDGE.flare, RIDGE.long, RIDGE.sides, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
    // (le cylindre couché le long du faîte, son dos vers le ciel)
    g.rotateY(-Math.PI / 2).rotateZ(Math.PI / 2).rotateZ(tilt).rotateY(Math.sin(i * 7.3) * 0.025);
    tiles.push(g.translate(x, top + RIDGE.lift - sagAt(x, 0, half), 0));
  }
  return mergeGeometries(tiles);
}

/** Tuyau rond entre deux points. */
function pipeBetween(a, b, r = GUTTER.pipe) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  return new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, r, GUTTER.sides);
}

/** Gouttières collées au bord des pans, et leurs descentes au coin des murs. */
function gutters({ half, reach, low, w, d, wallH }) {
  const zinc = [];
  for (const s of [-1, 1]) {
    const [y, z, corner] = [low + 0.02, s * (reach + 0.02), s * (w / 2 + 0.2)];
    zinc.push(pipeBetween([-half, y, z], [half, y, z], GUTTER.radius));
    const pipe = [[corner, low - 0.06, s * reach], [corner, low - 0.3, s * (d / 2 + 0.2)], [corner, 0.1 - wallH, s * (d / 2 + 0.2)]];
    for (let i = 0; i < 2; i++) zinc.push(pipeBetween(pipe[i], pipe[i + 1]));
  }
  return mergeGeometries(zinc);
}

/** Le toit entier dans parent. K : facadeKit ; w × d : les murs ; h : hauteur du faîte ; wallH : hauteur des murs. */
export function oldRoof(parent, K, { w, d, h, wallH, overhang = 0.5 }) {
  const drop = (h * overhang) / (d / 2);
  const shape = { half: w / 2 + overhang, reach: d / 2 + overhang, rise: h + drop, low: -drop };
  for (const side of [-1, 1]) add(parent, sheet(side, shape), K.roof, [0, 0, 0]);
  add(parent, ridgeTiles({ half: shape.half, top: h + SHEET.thick * 0.5 }), K.ridge, [0, 0, 0]);
  add(parent, gutters({ ...shape, w, d, wallH }), K.zinc, [0, 0, 0]);
  const slope = Math.atan2(h, d / 2);
  const long = Math.hypot(shape.reach, shape.rise);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const at = [sx * (shape.half + VERGE.thick / 2), (h - drop) / 2 + 0.03, sz * shape.reach / 2];
      add(parent, new THREE.BoxGeometry(VERGE.thick, VERGE.high, long), K.trim, at, [sz * slope, 0, 0]);
    }
  }
  K.roof.userData.rise = shape.rise;
  add(parent, roofSnowEdges({ half: shape.half, reach: shape.reach, low: 0.1 - drop, high: h + 0.12 }), K.snow, [0, 0, 0], null, false);
}
