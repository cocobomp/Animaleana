// Matières et formes communes aux objets de la ferme (niche, clapier, barrières, obstacles, tribune…) : bois veiné ou
// peint, foin, tôle, grillage ; planches aux arêtes abattues, bottes de foin qui s'affaissent, cuves creuses.
// Les photos (facade.js) sont posées à l'échelle réelle dans le repère du monde : bonnes pour ce qui ne bouge pas.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { facadeMaterial } from './facade.js';
import { noise3 } from './shapes.js';

/** Couleurs peintes du lieu : sobres, accordées à l'interface (docs/DIRECTION-ADO.md). */
export const PAINT = {
  white: 0xe2ddd2, cream: 0xd8ccb4, fir: 0x2f5a46, navy: 0x33475a, oxblood: 0x7c3b32, leather: 0x8a5a36, ochre: 0xb98d45,
};
export const WOOD = { light: 0x9c8465, mid: 0x86674b, dark: 0x5e4836, grey: 0x8d8273 };

export const plain = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

/** Pente à partir de laquelle la neige tient sur un objet uni. */
const LEDGE_SNOW = 0.75;
const snowy = (m, slope = LEDGE_SNOW) => {
  m.userData.snow = slope;
  return m;
};

/** Bois brut (rotate : le fil à la verticale ; scale : planches plus fines pour un petit objet). */
export const wood = (color = WOOD.mid, opts = {}) => facadeMaterial('planks', color, { roughness: 0.86, relief: 0.7, ...opts }) ?? snowy(plain(color));
/** Planche peinte, le fil et les écailles bien visibles (clôture, obstacle, encadrement). */
export const paintedBoard = (color = PAINT.white, opts = {}) => facadeMaterial('paint', color, { roughness: 0.75, relief: 0.5, ...opts }) ?? painted(color, opts);
/** Bois peint : les petites taches et la terre de l'enduit, sans les joints des planches ; sa couleur tient. */
export const painted = (color = PAINT.white, opts = {}) => facadeMaterial('plaster', color, { roughness: 0.62, relief: 0.35, isFaded: false, ...opts }) ?? snowy(plain(color, 0.65));
/** Mur enduit d'une maison : son grain, et sa couleur passée par plaques. */
export const plastered = (color) => painted(color, { roughness: 0.95, relief: 1, isFaded: true });
export const hay = (color = 0xab9768, opts = {}) => facadeMaterial('hay', color, { roughness: 1, relief: 1, ...opts }) ?? snowy(plain(color, 1));
/** Foin à l'abri (niche, bergerie, clapier) : la neige ne s'y pose pas. */
export const dryHay = () => {
  const m = hay();
  delete m.userData.snow;
  return m;
};
/** Toile bitumée des petits toits : mate, sans joints. */
export const felt = (color = 0x4c4f50) => facadeMaterial('plaster', color, { roughness: 0.95, relief: 1.2 }) ?? snowy(plain(color, 0.95));
export const zinc = (color = 0x9aa3a6, opts = {}) => facadeMaterial('metal', color, { roughness: 0.48, relief: 0.4, metalness: 0.45, ...opts }) ?? snowy(plain(color, 0.5, { metalness: 0.45 }));
export const stone = (color = 0x9a9488, opts = {}) => facadeMaterial('stone', color, { roughness: 0.95, ...opts }) ?? snowy(plain(color, 0.95));
/** Pierre d'un seul bloc (sans joints). */
export const rawStone = (color = 0x9b968b, opts = {}) => facadeMaterial('plaster', color, { roughness: 0.96, relief: 1.6, ...opts }) ?? snowy(plain(color, 0.96));
export const roofing = (color, kind = 'slate', opts = {}) => facadeMaterial(kind, color, { roughness: 0.8, scale: 0.62, ...opts }) ?? snowy(plain(color, 0.8), 0.3);
export const iron = () => snowy(plain(0x35363a, 0.55, { metalness: 0.5 }));
export const canvasCloth = (color) => snowy(plain(color, 0.92, { side: THREE.DoubleSide }), 0.5);

// ---------------------------------------------------------------- formes

/** Planche ou poutre aux arêtes abattues de r (m) : l'arête prend la lumière au lieu de couper net. 44 triangles ; en qualité basse, une simple boîte. */
export function beam(w, h, d, r = 0.012) {
  if (gfx.quality !== 'high') return new THREE.BoxGeometry(w, h, d);
  const c = Math.min(r, w * 0.3, h * 0.3, d * 0.3);
  const half = [w / 2, h / 2, d / 2];
  const at = (axis, s) => {
    // les quatre coins de la face (axe, sens), rentrés de c sur les deux autres axes
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p = [0, 0, 0];
      p[axis] = s * half[axis];
      p[u] = a * (half[u] - c);
      p[v] = b * (half[v] - c);
      return p;
    });
  };
  const pos = [];
  const quad = (p, q, r2, s) => pos.push(...p, ...q, ...r2, ...p, ...r2, ...s);
  const outward = (list) => {
    const [a, b, e] = list.map((p) => new THREE.Vector3(...p));
    const n = b.clone().sub(a).cross(e.clone().sub(a));
    return n.dot(a.add(b).add(e)) >= 0 ? list : [...list].reverse();
  };
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) quad(...outward(at(axis, s)));
  // arêtes (12) puis coins (8)
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        const p = (end, onU) => {
          const q = [0, 0, 0];
          q[axis] = end * (half[axis] - c);
          q[u] = a * (half[u] - (onU ? 0 : c));
          q[v] = b * (half[v] - (onU ? c : 0));
          return q;
        };
        quad(...outward([p(-1, true), p(1, true), p(1, false), p(-1, false)]));
      }
    }
  }
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      for (const e of [-1, 1]) {
        const tip = (k) => [a, b, e].map((s, i) => s * (half[i] - (i === k ? 0 : c)));
        pos.push(...outward([tip(0), tip(1), tip(2)]).flat());
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  boxUv(geo);
  return geo;
}

/** UV en mètres, selon la face la plus proche (pour une matière sans photo du monde). */
function boxUv(geo) {
  const { position: p, normal: n } = geo.attributes;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (y > x && y > z) uv.set([p.getX(i), p.getZ(i)], i * 2);
    else uv.set([x > z ? p.getZ(i) : p.getX(i), p.getY(i)], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Botte de foin rectangulaire : arêtes tassées, faces bosselées, un peu affaissée (seed : chaque botte est unique). */
export function squareBale(w = 0.95, h = 0.42, d = 0.5, seed = 0) {
  const geo = new THREE.BoxGeometry(w, h, d, 8, 3, 4);
  const p = geo.attributes.position;
  const [hx, hy, hz] = [w / 2, h / 2, d / 2];
  for (let i = 0; i < p.count; i++) {
    let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [ex, ey, ez] = [Math.abs(x) / hx, Math.abs(y) / hy, Math.abs(z) / hz];
    // (coins ronds : on rentre un sommet proche de deux ou trois faces à la fois)
    const corner = ex ** 8 + ey ** 8 + ez ** 8 - 1;
    const pull = 1 - 0.035 * Math.max(0, corner);
    const lump = (noise3(x * 6 + seed, y * 7, z * 6) - 0.5) * 0.045;
    const waist = 1 - 0.05 * Math.max(0, 1 - Math.min(Math.abs(x - w * 0.23), Math.abs(x + w * 0.23)) / 0.06); // (serrée par ses ficelles)
    x *= pull * (1 + lump);
    y = y * pull * waist + (ey > 0.9 && y > 0 ? lump * 0.5 : 0);
    z *= pull * waist * (1 + lump);
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo.translate(0, hy, 0);
}

/** Botte ronde couchée (axe selon x), posée sur y = 0 : bords arrondis, un peu écrasée par son poids. */
export function roundBale(r = 0.6, len = 1.1, seed = 0) {
  const prof = [[0, -0.5], [0.55, -0.5], [0.9, -0.485], [1, -0.43], [1.01, -0.15], [1.01, 0.15], [1, 0.43], [0.9, 0.485], [0.55, 0.5], [0, 0.5]];
  const geo = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a * r, b * len)), 22).rotateZ(Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + (noise3(x * 4 + seed, y * 5, z * 5) - 0.5) * 0.07;
    p.setXYZ(i, x * (1 + (k - 1) * 0.4), Math.max(-r * 0.93, y * k), z * k * (y < 0 ? 1.03 : 1));
  }
  geo.computeVertexNormals();
  return geo.translate(0, r * 0.93, 0);
}

/** Litière ou tas de foin : un disque bosselé aux bords irréguliers (w × d, épais de h au milieu). */
export function hayPatch(w, d, h = 0.06, seed = 0) {
  const rings = new THREE.RingGeometry(0.001, 1, 28, 4).rotateX(-Math.PI / 2);
  const p = rings.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const r = Math.min(1, Math.hypot(x, z));
    const a = Math.atan2(z, x);
    // (un rectangle aux coins ronds plutôt qu'une ellipse)
    const square = 1 / Math.max(0.78, (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** 0.2);
    const edge = 1 + (noise3(Math.cos(a) * 2.2 + seed, Math.sin(a) * 2.2, seed) - 0.5) * 0.28 * r;
    const y = h * (1 - r ** 3) * (0.75 + noise3(x * 3, z * 3, seed) * 0.6) - (r > 0.98 ? 0.02 : 0);
    p.setXYZ(i, x * square * edge * w * 0.5, y, z * square * edge * d * 0.5);
  }
  rings.computeVertexNormals();
  return rings;
}

/** Cuve creuse (auge, bac) w × h × d aux parois épaisses de t : ajoutée au lot b, posée sur y = 0. */
export function tub(b, material, [w, h, d], t, bevel = 0.02) {
  b.add(beam(w - t, t, d - t, bevel), material, [0, t / 2, 0]);
  for (const s of [-1, 1]) {
    b.add(beam(w, h, t, bevel), material, [0, h / 2, s * (d - t) / 2]);
    b.add(beam(t, h, d - t * 1.6, bevel), material, [s * (w - t) / 2, h / 2, 0]);
  }
}

/** Tube droit entre deux points. */
export function rod(b, material, a, c, r, seg = 7) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...c);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  const mid = from.clone().add(to).multiplyScalar(0.5);
  b.add(new THREE.CylinderGeometry(r, r, from.distanceTo(to), seg), material, mid.toArray(), new THREE.Euler().setFromQuaternion(q));
}

// ---------------------------------------------------------------- grillage

const MESH = { a: 32, w: 96, h: 56, size: 0.12 }; // mailles hexagonales : côté (px), motif (px), largeur du motif (m)
let wireTex = null;

function wireTexture() {
  if (wireTex) return wireTex;
  const c = document.createElement('canvas');
  c.width = MESH.w;
  c.height = MESH.h;
  const x = c.getContext('2d');
  x.strokeStyle = '#c3c8c9';
  x.lineWidth = 3;
  const { a, w, h } = MESH;
  // (deux rangées d'hexagones décalées, dessinées avec leurs voisines : le motif se répète sans couture)
  for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2], [w / 2, -h / 2], [w / 2, h * 1.5]]) {
    x.beginPath();
    for (let i = 0; i <= 6; i++) x.lineTo(cx + Math.cos((i * Math.PI) / 3) * a, cy + Math.sin((i * Math.PI) / 3) * (h / 2) / Math.sin(Math.PI / 3));
    x.stroke();
  }
  wireTex = new THREE.CanvasTexture(c);
  wireTex.wrapS = wireTex.wrapT = THREE.RepeatWrapping;
  wireTex.colorSpace = THREE.SRGBColorSpace;
  wireTex.anisotropy = 4;
  wireTex.userData.shared = true;
  return wireTex;
}

/** Matière du grillage à poules (une par groupe, partagée par tous ses panneaux). */
export const wire = () => new THREE.MeshStandardMaterial({ map: wireTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.3 });

/** Panneau de grillage w × h (centré, face à +z), ses mailles à la bonne taille. */
export function wirePanel(w, h) {
  const geo = new THREE.PlaneGeometry(w, h);
  const { uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / MESH.size, (uv.getY(i) * h) / (MESH.size * MESH.h / MESH.w));
  return geo;
}
