// Modèles 3D des équipements de la ferme (mangeoires, abreuvoirs, brosse…) et de la bergerie.

import * as THREE from 'three';
import { beam, dryHay, felt, hayPatch, iron, painted, PAINT, rod, roofing, tub, wire, wirePanel, wood, WOOD as TIMBER, zinc } from './propKit.js';
import { MeshBatch } from './shapes.js';

const mat = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function add(parent, geo, material, pos, rot) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const WATER = 0x4a8fb5;

function petFeeder() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.28, 0.32, 0.12, 20), mat(0xd9534a, 0.4), [0, 0.06, 0]);
  add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20), mat(0x8a5a32, 0.9), [0, 0.12, 0]);
  add(g, new THREE.BoxGeometry(0.3, 0.55, 0.25), mat(0xf2f2f2, 0.3, { transparent: true, opacity: 0.85 }), [0, 0.42, -0.15]);
  add(g, new THREE.BoxGeometry(0.26, 0.35, 0.21), mat(0x8a5a32, 0.9), [0, 0.34, -0.15]);
  return g;
}

function petFountain() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.3, 0.34, 0.16, 24), mat(0x5aa0c8, 0.3), [0, 0.08, 0]);
  add(g, new THREE.CylinderGeometry(0.26, 0.26, 0.02, 24), mat(WATER, 0.05, { metalness: 0.2 }), [0, 0.15, 0]);
  add(g, new THREE.CylinderGeometry(0.05, 0.07, 0.25, 12), mat(0xf2f2f2, 0.3), [0, 0.25, 0]);
  return g;
}

function autoLitter() {
  const g = new THREE.Group();
  add(g, new THREE.BoxGeometry(0.7, 0.5, 0.55), mat(0xe8e4dc, 0.4), [0, 0.25, 0]);
  add(g, new THREE.SphereGeometry(0.33, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x9ab7c9, 0.3), [0, 0.5, 0]);
  add(g, new THREE.CircleGeometry(0.16, 16), mat(0x222222), [0, 0.3, 0.28]);
  return g;
}

/** Un modèle fait d'un seul lot : fill(b) y ajoute ses pièces. */
function batched(fill) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  fill(b);
  b.build(g);
  return g;
}

/** Râtelier : du foin derrière ses barreaux, sous un petit toit. */
function hayrack() {
  return batched((b) => {
    const frame = wood(TIMBER.mid, { rotate: true });
    const plank = wood(TIMBER.light);
    for (const x of [-0.92, 0.92]) for (const z of [-0.26, 0.26]) b.add(beam(0.09, 1.42, 0.09), frame, [x, 0.71, z]);
    b.add(beam(1.9, 0.05, 0.62), plank, [0, 0.5, 0]);
    b.add(beam(1.9, 0.16, 0.03), plank, [0, 0.6, 0.3]);
    b.add(beam(1.9, 0.72, 0.03), plank, [0, 0.9, -0.27]);
    for (let i = -5; i <= 5; i++) rod(b, frame, [i * 0.16, 0.52, 0.16], [i * 0.16, 1.24, 0.31], 0.017, 6);
    b.add(beam(1.9, 0.06, 0.06), frame, [0, 1.25, 0.31]);
    b.add(hayPatch(1.76, 0.5, 0.62, 3), dryHay(), [0, 0.54, -0.01]);
    b.add(beam(2.15, 0.05, 0.95), roofing(0x6a5a50, 'slate'), [0, 1.48, 0], [0.12, 0, 0]);
  });
}

const waterMat = () => mat(0x2b474c, 0.07, { envMapIntensity: 1.4 });

/** Abreuvoir en tôle galvanisée, plein, sur ses pieds. */
function trough() {
  return batched((b) => {
    const metal = zinc(0x9aa3a6, { side: THREE.DoubleSide });
    b.local([0, 0.08, 0], 0, () => tub(b, metal, [2, 0.5, 0.78], 0.045, 0.012));
    for (const s of [-1, 1]) {
      rod(b, metal, [-1, 0.59, s * 0.38], [1, 0.59, s * 0.38], 0.026);
      rod(b, metal, [s * 0.99, 0.59, -0.38], [s * 0.99, 0.59, 0.38], 0.026);
      b.add(beam(0.08, 0.1, 0.8), metal, [s * 0.75, 0.05, 0]);
      b.add(beam(0.05, 0.46, 0.82), metal, [s * 0.45, 0.32, 0]);
    }
    b.add(new THREE.PlaneGeometry(1.92, 0.7).rotateX(-Math.PI / 2), waterMat(), [0, 0.5, 0]);
  });
}

/** Mangeoire de la bergerie : une auge en planches pleine de foin. */
function penFeeder() {
  return batched((b) => {
    const plank = wood(TIMBER.light);
    const frame = wood(TIMBER.mid, { rotate: true });
    b.local([0, 0.3, 0], 0, () => tub(b, plank, [2.4, 0.34, 0.78], 0.05));
    for (const x of [-1.05, 1.05]) for (const s of [-1, 1]) b.add(beam(0.09, 0.72, 0.09), frame, [x, 0.36, s * 0.36], [s * 0.06, 0, 0]);
    b.add(hayPatch(2.2, 0.62, 0.26, 5), dryHay(), [0, 0.5, 0]);
  });
}

function cowBrush() {
  const g = new THREE.Group();
  add(g, new THREE.BoxGeometry(0.15, 2.2, 0.15), mat(0x5d666c, 0.5, { metalness: 0.4 }), [0, 1.1, -0.3]);
  add(g, new THREE.BoxGeometry(0.15, 0.1, 0.5), mat(0x5d666c, 0.5, { metalness: 0.4 }), [0, 2.1, -0.1]);
  const brush = add(g, new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16), mat(0xe2b33c, 1), [0, 1.5, 0.15]);
  g.userData.spin = brush;
  return g;
}

export const EQUIPMENT_MODELS = {
  petFeeder, petFountain, autoLitter, hayrack, paddockTrough: trough, penFeeder, penTrough: trough, cowBrush,
};

/** Abri ouvert de la bergerie : un toit sur sa charpente, un bardage au fond, une épaisse litière et un râtelier. */
export function sheepfold() {
  return batched((b) => {
    const post = wood(TIMBER.dark, { rotate: true });
    const plank = wood(TIMBER.mid, { rotate: true });
    const lath = wood(TIMBER.dark);
    const straw = dryHay();
    const [w, d] = [8, 4];
    const pitch = 0.1;
    const roofY = (z) => 2.42 + z * Math.sin(pitch);
    for (const x of [-w / 2, 0, w / 2]) {
      b.add(beam(0.18, 2.62, 0.18, 0.02), post, [x, 1.31, d / 2]);
      b.add(beam(0.18, 2.2, 0.18, 0.02), post, [x, 1.1, -d / 2]);
      for (const s of [-1, 1]) if (Math.abs(x + s) < w / 2) rod(b, post, [x, 1.95, d / 2], [x + s * 0.55, 2.5, d / 2], 0.045, 6); // (jambes de force)
    }
    b.add(beam(w + 0.3, 0.16, 0.14), post, [0, roofY(d / 2) + 0.04, d / 2]);
    b.add(beam(w + 0.3, 0.16, 0.14), post, [0, roofY(-d / 2) + 0.04, -d / 2]);
    for (let i = 0; i <= 8; i++) b.add(beam(0.08, 0.12, d + 0.9), post, [-w / 2 + (i * w) / 8, 2.52, 0], [-pitch, 0, 0]);
    b.add(beam(w + 0.1, 2.1, 0.06), plank, [0, 1.12, -d / 2]);
    for (const s of [-1, 1]) b.add(beam(0.06, 1.25, d * 0.62), plank, [s * w / 2, 0.68, -d * 0.19]);
    b.add(beam(w + 0.9, 0.035, d + 1), lath, [0, 2.6, 0], [-pitch, 0, 0]); // (voliges, vues d'en dessous)
    b.add(beam(w + 1, 0.05, d + 1.1), roofing(0x6a5a50, 'slate', { scale: 0.8 }), [0, 2.65, 0], [-pitch, 0, 0]);
    b.add(hayPatch(w - 0.3, d - 0.2, 0.1, 1), straw, [0, 0.03, 0]);
    for (const y of [0.55, 1.15]) b.add(beam(3.4, 0.06, 0.05), lath, [-1.8, y, -d / 2 + (y > 1 ? 0.42 : 0.14)]);
    for (let i = 0; i < 15; i++) rod(b, lath, [-3.4 + i * 0.228, 0.55, -d / 2 + 0.14], [-3.4 + i * 0.228, 1.15, -d / 2 + 0.42], 0.014, 5);
    b.add(hayPatch(3.3, 0.36, 0.5, 6), straw, [-1.8, 0.62, -d / 2 + 0.2]);
  });
}

const KENNEL = { w: 1.4, d: 1.6, wall: 0.86, peak: 0.62, base: 0.09 };

/** Façade de la niche : le pignon de planches, percé de son entrée en arc (épaisseur t). */
function kennelFront(t) {
  const { w, wall, peak } = KENNEL;
  const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, wall], [0, wall + peak], [-w / 2, wall]].map((p) => new THREE.Vector2(...p)));
  const hole = new THREE.Path();
  hole.moveTo(-0.29, 0.07);
  hole.lineTo(-0.29, 0.46);
  hole.absarc(0, 0.46, 0.29, Math.PI, 0, true);
  hole.lineTo(0.29, 0.07);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 10 });
}

/** Niche : planches sur deux patins, toit débordant, entrée en arc garnie de paille, gamelle en métal. */
export function kennel() {
  return batched((b) => {
    const { w, d, wall, peak, base } = KENNEL;
    const plank = wood(TIMBER.mid, { rotate: true, scale: 0.7 });
    const trim = wood(TIMBER.dark);
    const dark = mat(0x17110c, 1);
    const metal = zinc();
    for (const s of [-1, 1]) b.add(beam(0.12, 0.1, d + 0.1), trim, [s * 0.5, 0.05, 0]);
    b.add(kennelFront(0.04), plank, [0, base, d / 2 - 0.04]);
    const back = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, wall], [0, wall + peak], [-w / 2, wall]].map((p) => new THREE.Vector2(...p)));
    b.add(new THREE.ShapeGeometry(back), plank, [0, base, -d / 2], [0, Math.PI, 0]);
    for (const s of [-1, 1]) {
      b.add(beam(0.04, wall, d - 0.02), plank, [s * (w / 2 - 0.02), base + wall / 2, 0]);
      for (const z of [-1, 1]) b.add(beam(0.07, wall, 0.07), trim, [s * (w / 2 - 0.01), base + wall / 2, z * (d / 2 - 0.01)]);
    }
    b.add(new THREE.BoxGeometry(w - 0.12, 0.02, d - 0.1), trim, [0, base + 0.05, 0]);
    // (le fond, dans l'ombre)
    b.add(new THREE.PlaneGeometry(w - 0.1, wall), dark, [0, base + wall / 2, -0.25]);
    b.add(hayPatch(0.86, 0.95, 0.1, 2), dryHay(), [0, base + 0.06, 0.32]);
    // encadrement de l'entrée
    b.add(new THREE.TorusGeometry(0.31, 0.028, 6, 14, Math.PI), trim, [0, base + 0.46, d / 2 + 0.005]);
    for (const s of [-1, 1]) b.add(beam(0.055, 0.4, 0.05), trim, [s * 0.31, base + 0.26, d / 2 + 0.005]);
    // toit : deux pans épais, planches de rive et faîtage
    const slope = Math.atan2(peak, w / 2);
    const len = Math.hypot(peak, w / 2) + 0.2;
    const tiles = roofing(0x5a5f63, 'slate');
    for (const s of [-1, 1]) {
      const at = (t, up) => [s * Math.cos(slope) * t + s * Math.sin(slope) * up, base + wall + peak - Math.sin(slope) * t + Math.cos(slope) * up];
      const [x, y] = at(len / 2, 0.03);
      b.add(beam(len, 0.045, d + 0.3), tiles, [x, y, 0], [0, 0, -s * slope]);
      const [rx, ry] = at(len / 2, -0.03);
      for (const z of [-1, 1]) b.add(beam(len, 0.09, 0.03), trim, [rx, ry, z * (d / 2 + 0.13)], [0, 0, -s * slope]);
    }
    b.add(beam(0.12, 0.06, d + 0.32), trim, [0, base + wall + peak + 0.07, 0]);
    // gamelle
    b.add(new THREE.LatheGeometry([[0, 0.015], [0.13, 0.015], [0.165, 0.075], [0.18, 0.075], [0.2, 0]].map((p) => new THREE.Vector2(...p)), 20), metal, [0.9, 0, 0.6]);
    b.add(new THREE.CircleGeometry(0.152, 18).rotateX(-Math.PI / 2), waterMat(), [0.9, 0.055, 0.6]);
  });
}

/** Clapier surélevé : une case grillagée pleine de foin, une chambre fermée, un toit en pente et une rampe. */
export function hutch() {
  return batched((b) => {
    const frame = wood(TIMBER.dark, { rotate: true });
    const plank = wood(TIMBER.light, { scale: 0.7 });
    const metal = iron();
    const [w, h, d, floor] = [1.8, 0.7, 0.86, 0.5];
    const top = floor + h;
    for (const x of [-w / 2 + 0.04, 0.12, w / 2 - 0.04]) {
      for (const z of [-1, 1]) if (x !== 0.12 || z > 0) b.add(beam(0.075, x === 0.12 ? h : top, 0.075), frame, [x, x === 0.12 ? floor + h / 2 : top / 2, z * (d / 2 - 0.02)]);
    }
    b.add(beam(w, 0.05, d), plank, [0, floor, 0]);
    b.add(beam(w - 0.04, h, 0.03), plank, [0, floor + h / 2, -d / 2 + 0.02]);
    for (const x of [-w / 2 + 0.02, 0.12, w / 2 - 0.02]) b.add(beam(0.03, h, d - 0.04), plank, [x, floor + h / 2, 0]);
    for (const y of [floor + 0.03, top - 0.03]) b.add(beam(w, 0.07, 0.05), frame, [0, y, d / 2 - 0.01]);
    b.add(wirePanel(0.95, h - 0.1), wire(), [-0.39, floor + h / 2, d / 2 - 0.02]);
    b.add(hayPatch(0.94, 0.72, 0.17, 4), dryHay(), [-0.4, floor + 0.03, 0]);
    // porte de la chambre : planches, barre en Z, pentures et loquet
    const door = painted(PAINT.fir);
    b.add(beam(0.62, h - 0.14, 0.035), door, [0.49, floor + h / 2, d / 2 + 0.005]);
    for (const y of [0.16, h - 0.16]) {
      b.add(beam(0.56, 0.06, 0.02), frame, [0.49, floor + y, d / 2 + 0.03]);
      b.add(beam(0.16, 0.025, 0.015, 0.003), metal, [0.72, floor + y, d / 2 + 0.045]);
    }
    b.add(beam(0.03, 0.09, 0.03, 0.005), metal, [0.23, floor + h / 2, d / 2 + 0.035]);
    b.add(beam(w + 0.28, 0.05, d + 0.34), felt(), [0, top + 0.09, 0.02], [0.13, 0, 0]);
    b.add(beam(w + 0.3, 0.07, 0.03), frame, [0, top + 0.02, d / 2 + 0.17]);
    // rampe et ses barreaux
    b.add(beam(0.34, 0.03, 0.78), plank, [-0.4, 0.26, d / 2 + 0.3], [0.7, 0, 0]);
    for (let i = 0; i < 5; i++) b.add(beam(0.34, 0.02, 0.025, 0.004), frame, [-0.4, 0.075 + i * 0.1, d / 2 + 0.55 - i * 0.119], [0.7, 0, 0]);
  });
}

const RABBIT_FENCE = { h: 0.66, post: 1.3 };

/** Grillage bas de l'enclos des lapins : sides = [{ x, z, len, alongX }] ; groundAt(x, z) : hauteur du sol. */
export function wireFences(sides, groundAt) {
  return batched((b) => {
    const post = wood(TIMBER.mid, { rotate: true });
    const mesh = wire();
    const { h } = RABBIT_FENCE;
    for (const { x, z, len, alongX } of sides) {
      const y = groundAt(x, z);
      const turn = alongX ? 0 : Math.PI / 2;
      b.add(wirePanel(len, h - 0.06), mesh, [x, y + h / 2, z], [0, turn, 0]);
      b.add(beam(len, 0.045, 0.04), post, [x, y + h - 0.02, z], [0, turn, 0]);
      const n = Math.max(2, Math.round(len / RABBIT_FENCE.post) + 1);
      for (let i = 0; i < n; i++) {
        const k = (i / (n - 1) - 0.5) * len;
        const [px, pz] = alongX ? [x + k, z] : [x, z + k];
        const py = groundAt(px, pz);
        b.add(new THREE.CylinderGeometry(0.036, 0.042, h + 0.12, 8), post, [px, py + h / 2 + 0.02, pz]);
        b.add(new THREE.ConeGeometry(0.036, 0.035, 8), post, [px, py + h + 0.095, pz]);
      }
    }
  });
}
