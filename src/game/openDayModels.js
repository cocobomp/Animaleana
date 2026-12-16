// 🎪 Les objets 3D des portes ouvertes (src/game/OpenDay.js) : la planche de clôture (abîmée, puis neuve) et la
// décoration (un piquet en attente, puis un mât à fanions avec deux ballons). Formes simples, matières partagées.

import * as THREE from 'three';

const BOARD = { len: 1.6, h: 0.16, d: 0.07, y: 0.68, tilt: 0.16, crack: 0.04 };
const COLORS = { old: 0x6e5d4a, fresh: 0xe0b277, pole: 0xf4efe4, stake: 0x9a7650 };
const FLAG_COLORS = [0xe0574a, 0xf2c14e, 0x3f7cc4, 0x3fae62, 0xc43f6a];
const BALLOON_COLORS = [0xe0574a, 0x3f7cc4];
const POLE = { h: 2.4, r: 0.05 };
const FLAG = { size: 0.22, count: 5, gap: 0.26 };
const BALLOON_R = 0.22;

let mats = null;
function materials() {
  if (mats) return mats;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  mats = {
    old: std(COLORS.old),
    fresh: std(COLORS.fresh, { roughness: 0.7 }),
    pole: std(COLORS.pole),
    stake: std(COLORS.stake),
    flags: FLAG_COLORS.map((c) => std(c, { side: THREE.DoubleSide, roughness: 0.6 })),
    balloons: BALLOON_COLORS.map((c) => std(c, { roughness: 0.35 })),
  };
  return mats;
}

/** Une matière commune à tous les objets (gardée pour les suivants) : ne pas la libérer. */
export function isSharedMaterial(m) {
  if (!mats) return false;
  const { flags, balloons, ...one } = mats;
  return Object.values(one).includes(m) || flags.includes(m) || balloons.includes(m);
}

/** Une planche (boîte) le long de la clôture : alongX, sa longueur suit x ; sinon z. */
function plank(len, alongX, mat) {
  const geo = new THREE.BoxGeometry(alongX ? len : BOARD.d, BOARD.h, alongX ? BOARD.d : len);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * La planche, posée sur la clôture. Abîmée : cassée en deux, sombre, une moitié qui pend ; neuve : droite et claire.
 * Une grande zone de toucher invisible (un doigt d'enfant) l'entoure.
 */
export function buildBoard(fresh, alongX) {
  const m = materials();
  const root = new THREE.Group();
  const whole = plank(BOARD.len, alongX, m.fresh);
  whole.position.y = BOARD.y;
  const broken = new THREE.Group();
  const half = BOARD.len / 2 - BOARD.crack;
  [-1, 1].forEach((side) => {
    const piece = plank(half, alongX, m.old);
    const pivot = new THREE.Group(); // (chaque moitié tourne autour de son clou, au bout de la planche)
    const at = side * (BOARD.len / 2);
    pivot.position.set(alongX ? at : 0, BOARD.y, alongX ? 0 : at);
    piece.position.set(alongX ? -side * half / 2 : 0, 0, alongX ? 0 : -side * half / 2);
    const droop = side < 0 ? BOARD.tilt : BOARD.tilt * 2.4; // (la moitié de droite pend plus)
    pivot.rotation.set(alongX ? 0 : -side * droop, 0, alongX ? side * droop : 0); // (le bout libre descend)
    pivot.add(piece);
    broken.add(pivot);
  });
  root.add(whole, broken);
  root.userData.board = { whole, broken };
  paintBoard(root, fresh);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = BOARD.y;
  root.add(hit);
  return root;
}

/** Neuve : la planche entière. Abîmée : les deux moitiés cassées. */
export function paintBoard(root, fresh) {
  const { whole, broken } = root.userData.board;
  whole.visible = fresh;
  broken.visible = !fresh;
}

/** Pas encore posée : un petit piquet. Posée : le mât, les fanions et deux ballons. */
export function buildDecor(done) {
  const m = materials();
  const root = new THREE.Group();
  if (!done) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 6), m.stake);
    stake.position.y = 0.25;
    root.add(stake);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 1.4), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.9;
    root.add(hit);
    return root;
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(POLE.r, POLE.r * 1.3, POLE.h, 8), m.pole);
  pole.position.y = POLE.h / 2;
  pole.castShadow = true;
  root.add(pole);
  const tri = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(FLAG.size, 0, 0), new THREE.Vector3(FLAG.size / 2, -FLAG.size * 1.2, 0)]);
  tri.computeVertexNormals();
  for (let i = 0; i < FLAG.count; i++) {
    const flag = new THREE.Mesh(tri, m.flags[i % m.flags.length]);
    flag.position.set(POLE.r, POLE.h - 0.05 - i * FLAG.gap, 0);
    root.add(flag);
  }
  BALLOON_COLORS.forEach((_, i) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(BALLOON_R, 14, 10), m.balloons[i]);
    b.scale.y = 1.2;
    b.position.set((i ? 1 : -1) * 0.3, POLE.h + 0.35 + i * 0.12, 0);
    root.add(b);
  });
  return root;
}
