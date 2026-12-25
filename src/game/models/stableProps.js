// Les objets de l'écurie : le foin (râteliers, bottes empilées), les seaux souples, la brouette, le balai, le robinet,
// les outils et les cadres accrochés aux deux bouts de l'allée. Photos et formes communes : propKit.js. Chaque objet
// s'ajoute à un lot (MeshBatch) : une matière, un appel de dessin. Repère du bâtiment.

import * as THREE from 'three';

import { wheelbarrow } from '../yardProps.js';
import { furnish } from './furnitureKit.js';
import { beam, dryHay, iron, painted, PAINT, plain, rod, squareBale, wood, WOOD, zinc } from './propKit.js';
import { MeshBatch } from './shapes.js';
import { noise3 } from './noise3.js';
import { yardKit } from './yardKit.js';

const HAY = 0xa39a62; // (foin de pré : plus vert que la paille)
const TWINE = 0xc7a35c;
const RUBBER = 0x23282b;
const WATER = 0x2b474c;
const RACK = { w: 0.86, low: 0.95, high: 1.46, out: 0.36, bars: 8 };
const BALE = [0.95, 0.4, 0.5];

/** Un lot rempli par fill(b), posé dans parent. */
function batched(parent, fill) {
  const b = new MeshBatch();
  fill(b);
  b.build(parent);
  return parent;
}

/** Hasard reproductible, de 0 à 1. */
function dice(seed) {
  let s = seed * 7919 + 17;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Des brins raides qui dépassent d'un tas : at(r) donne [place, direction] d'un brin. */
function wisps(b, material, count, seed, at) {
  const rnd = dice(seed);
  const up = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const [p, d] = at(rnd);
    turn.setFromUnitVectors(up, new THREE.Vector3(...d).normalize());
    const len = 0.1 + rnd() * 0.16;
    const blade = new THREE.CylinderGeometry(0.0008, 0.0022, len, 3, 1, true).translate(0, len / 2, 0);
    b.add(blade, material, p, new THREE.Euler().setFromQuaternion(turn));
  }
}

/** Une brassée de foin (w × h × d), bosselée, centrée. */
function armful(w, h, d, seed) {
  const geo = new THREE.SphereGeometry(0.5, 18, 12);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 0.86 + noise3(x * 5 + seed, y * 5, z * 5) * 0.34 + (noise3(x * 15, y * 15 + seed, z * 15) - 0.5) * 0.14;
    // (coins remplis : une brassée tassée dans son râtelier, pas une boule)
    const fill = (v) => Math.sign(v) * Math.abs(v * 2) ** 0.62 * 0.5;
    p.setXYZ(i, fill(x) * w * k, fill(y) * h * k, fill(z) * d * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Les matières communes des box (une par rôle). */
export const propMaterials = () => ({ iron: iron(), hay: dryHayOf(HAY), rubber: plain(RUBBER, 0.62), water: plain(WATER, 0.07, { envMapIntensity: 1.4 }) });

function dryHayOf(color) {
  const m = dryHay();
  m.color.setHex(color);
  return m;
}

/** Râtelier mural plein de foin. at : [x, z du mur] ; dir : du mur vers l'intérieur du box. */
export function hayRack(b, M, [x, back], dir, seed) {
  const { w, low, high, out, bars } = RACK;
  const lie = [0, 0, Math.PI / 2];
  for (const [y, z] of [[low, 0.03], [high, out]]) b.add(new THREE.CylinderGeometry(0.017, 0.017, w, 8), M.iron, [x, y, back + dir * z], lie);
  for (let k = 0; k < bars; k++) {
    const bx = x - w / 2 + 0.03 + (k * (w - 0.06)) / (bars - 1);
    rod(b, M.iron, [bx, low, back + dir * 0.03], [bx, high, back + dir * out], 0.009, 6);
  }
  for (const s of [-1, 1]) rod(b, M.iron, [x + s * w / 2, high, back], [x + s * w / 2, high, back + dir * out], 0.013, 6);
  b.add(armful(w * 0.94, 0.5, 0.34, seed), M.hay, [x, 1.26, back + dir * 0.17], [dir * 0.45, 0, 0]);
  wisps(b, M.hay, 46, seed + 1, (rnd) => {
    const u = (rnd() - 0.5) * w * 0.9;
    const top = rnd() < 0.45;
    const at = top ? [x + u, 1.46, back + dir * (0.08 + rnd() * 0.24)] : [x + u, 1.02 + rnd() * 0.36, back + dir * (0.18 + rnd() * 0.12)];
    return [at, top ? [(rnd() - 0.5) * 1.6, 0.5 + rnd(), dir * (rnd() - 0.2)] : [(rnd() - 0.5) * 1.4, -0.9 + rnd() * 0.8, dir * (0.5 + rnd() * 0.6)]];
  });
}

/** Seau souple à deux anses, plein d'eau. */
export function rubberTub(b, M, [x, y, z]) {
  const wall = [[0, 0.012], [0.135, 0.012], [0.15, 0], [0.198, 0.29], [0.21, 0.3], [0.2, 0.306], [0.186, 0.29], [0.142, 0.02], [0, 0.02]];
  b.add(new THREE.LatheGeometry(wall.map((p) => new THREE.Vector2(...p)), 22), M.rubber, [x, y, z]);
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI), M.rubber, [x + s * 0.2, y + 0.29, z], [0, Math.PI / 2, 0]);
  b.add(new THREE.CircleGeometry(0.184, 22).rotateX(-Math.PI / 2), M.water, [x, y + 0.25, z]);
}

/** Les bottes de foin de l'entrée, en quinconce, et le foin tombé à leur pied. x : leur milieu ; places : [z, rang]. */
export function hayStack(parent, x, places) {
  return batched(parent, (b) => {
    const straw = dryHayOf(HAY);
    const twine = plain(TWINE, 0.9);
    places.forEach(([z, row], i) => {
      const turn = Math.PI / 2 + ((i * 0.37) % 0.12) - 0.06;
      b.local([x + ((i * 0.31) % 0.06) - 0.03, 0.08 + row * 0.4, z], turn, () => {
        b.add(squareBale(...BALE, i * 3.1 + 1), straw);
        for (const s of [-0.22, 0.22]) b.add(new THREE.BoxGeometry(0.009, BALE[1] * 0.965, BALE[2] * 0.97), twine, [s, BALE[1] / 2, 0]);
      });
    });
    const middle = (places[0][0] + places[3][0]) / 2;
    for (const [dx, dz, w, d] of [[0.3, -0.75, 0.42, 0.6], [0.36, 0.1, 0.5, 0.75], [0.27, 0.95, 0.4, 0.5]]) b.add(armful(w, 0.07, d, dz + 3), straw, [x + dx, 0.085, middle + dz], [0, dz, 0]);
    wisps(b, straw, 90, 5, (rnd) => [[x + 0.24 + rnd() * 0.5, 0.09, middle + (rnd() - 0.5) * 2.5], [rnd() - 0.3, 0.15 + rnd() * 0.3, rnd() - 0.5]]);
  });
}

/** Le robinet, son tuyau et le seau de zinc dessous. at : [x, z] contre le mur (dir : du mur vers le passage). */
export function waterTap(parent, [x, z], dir) {
  return batched(parent, (b) => {
    const pipe = zinc();
    const brass = plain(0xa8823e, 0.38, { metalness: 0.7 });
    rod(b, pipe, [x, 0.08, z], [x, 1.02, z], 0.019, 10);
    for (const y of [0.34, 0.86]) b.add(beam(0.05, 0.05, 0.1), pipe, [x - dir * 0.02, y, z]);
    rod(b, brass, [x, 1.0, z], [x + dir * 0.13, 1.0, z], 0.021, 10);
    rod(b, brass, [x + dir * 0.125, 1.01, z], [x + dir * 0.14, 0.92, z], 0.016, 10);
    b.add(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), brass, [x + dir * 0.07, 1.04, z]);
    b.add(beam(0.02, 0.016, 0.09), plain(0xa63a32, 0.5), [x + dir * 0.07, 1.068, z]);
    const put = yardKit(b);
    if (put) put('bucket', [x + dir * 0.14, 0.08, z], 0.5, 0.78);
    else b.add(new THREE.CylinderGeometry(0.15, 0.11, 0.28, 16), pipe, [x + dir * 0.14, 0.22, z]);
  });
}

/** Le balai (vrai modèle) appuyé au mur, et la brouette de foin. */
export function sweepingCorner(parent, { broom, barrow }) {
  const leaning = new THREE.Group();
  leaning.position.set(broom[0], 0.08, broom[1]);
  leaning.rotation.y = -Math.PI / 2;
  parent.add(leaning);
  furnish(leaning, [{ key: 'broom', at: [0, 0, 0], tilt: -0.14 }]);
  return batched(parent, (b) => {
    const M = { barrow: painted(PAINT.fir, { side: THREE.DoubleSide }), iron: iron(), zinc: zinc(), wood: wood(WOOD.mid, { rotate: true }), put: yardKit(b) };
    b.local([barrow[0], 0.08, barrow[1]], Math.PI, () => wheelbarrow(b, M, dryHayOf(HAY)));
  });
}

// ---------------------------------------------------------------- les bouts de l'allée (insideShell.js : dress)

/** Fourche (4 dents) ou pelle pendue la tête en bas à u le long du mur. */
function hungTool(b, M, u, isFork) {
  rod(b, M.handle, [u, 0.62, 0.075], [u, 1.86, 0.075], 0.016, 8);
  b.add(beam(0.15, 0.03, 0.03), M.handle, [u, 1.87, 0.075]);
  if (!isFork) {
    b.add(beam(0.21, 0.3, 0.014), M.steel, [u, 0.46, 0.08], [0.08, 0, 0]);
    return;
  }
  b.add(beam(0.2, 0.022, 0.022), M.steel, [u, 0.61, 0.08]);
  for (const o of [-0.09, -0.03, 0.03, 0.09]) rod(b, M.steel, [u + o, 0.61, 0.08], [u + o * 0.85, 0.27, 0.13], 0.006, 6);
}

/** Une corde lovée pendue à une cheville. */
function coil(b, M, u, y) {
  for (let k = 0; k < 4; k++) b.add(new THREE.TorusGeometry(0.15 + k * 0.007, 0.011, 7, 26), M.rope, [u + (k % 2) * 0.012, y - 0.15, 0.06 + k * 0.014], [0, 0, k * 0.5], [0.82, 1.1, 1]);
}

/** Le râtelier d'outils : une planche à chevilles, la fourche, la pelle, une corde et un chapeau de paille. */
export function toolWall(g) {
  return batched(g, (b) => {
    const M = { board: wood(WOOD.dark, { roughness: 0.75 }), handle: plain(0x6b4426, 0.55), steel: plain(0x6f777c, 0.42, { metalness: 0.6 }), rope: plain(0xcbb98e, 0.95) };
    b.add(beam(2.1, 0.13, 0.035), M.board, [0, 1.8, 0.025]);
    for (const u of [-0.85, -0.45, 0, 0.42, 0.85]) rod(b, M.board, [u, 1.82, 0.03], [u, 1.85, 0.14], 0.013, 8);
    hungTool(b, M, -0.85, true);
    hungTool(b, M, -0.45, false);
    coil(b, M, 0, 1.84);
    const straw = plain(0xcfae6a, 0.95, { side: THREE.DoubleSide });
    const hat = [[0, 0.13], [0.07, 0.13], [0.092, 0.1], [0.098, 0.02], [0.19, 0.0], [0.205, 0.012]].map((p) => new THREE.Vector2(...p));
    b.add(new THREE.LatheGeometry(hat, 26), straw, [0.63, 1.76, 0.07], [Math.PI / 2 - 0.12, 0, 0]);
    b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.028, 26, 1, true), plain(0x5a3a2a, 0.8), [0.63, 1.76 , 0.1], [Math.PI / 2 - 0.12, 0, 0]);
  });
}

const RIBBONS = [0xb23a40, 0x2f5a86, 0xd9b45a, 0x3f6f4a, 0xe4dfd2];

/** Une rangée de flots de concours sous une tringle. */
export function ribbonRow(g, u, y) {
  return batched(g, (b) => {
    rod(b, wood(WOOD.dark), [u - 0.5, y + 0.09, 0.03], [u + 0.5, y + 0.09, 0.03], 0.012, 8);
    RIBBONS.forEach((color, i) => {
      const x = u - 0.4 + i * 0.2;
      const satin = plain(color, 0.55, { side: THREE.DoubleSide });
      b.add(new THREE.CylinderGeometry(0.066, 0.05, 0.022, 18), satin, [x, y, 0.035], [Math.PI / 2, 0, 0]);
      b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.028, 16), i === 4 ? plain(0xb98d45, 0.5) : plain(0xf1eadc, 0.6), [x, y, 0.038], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) b.add(new THREE.PlaneGeometry(0.036, 0.2), satin, [x + s * 0.022, y - 0.14, 0.03], [0.04, 0, s * 0.1]);
    });
  });
}
