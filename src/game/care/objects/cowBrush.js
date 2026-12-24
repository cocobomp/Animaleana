// La brosse où la vache se gratte toute seule : un rouleau de touffes de crins serrées, son moteur, et le bras
// galvanisé qui le tient au mur (le mur est derrière, en -z). L'origine au milieu du rouleau.

import * as THREE from 'three';

import { canvasTex, noiseTexture, rng } from '../textures.js';
import { assembled } from './assembled.js';

const ROLL = { core: 0.085, radius: 0.215, height: 0.58, rows: 15, perRow: 26 };
const TUFT = { width: 0.062, lean: 0.35 };
const WALL = -0.5;
/** Le bas des crins, leur bout, et quelques touffes plus sombres, salies. */
const BRISTLE = { root: '#5d4a22', tip: '#cdae5c', dirty: '#8d7541' };

/** Une touffe : les crins partent serrés (en bas de l'image) et s'écartent. */
const tuftTexture = () => canvasTex(96, 96, (c, w, h) => {
  const r = rng(201);
  c.clearRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    const from = w * (0.3 + r() * 0.4);
    const to = w * (0.04 + r() * 0.92);
    const top = h * (0.01 + r() * 0.12);
    const tone = c.createLinearGradient(0, h, 0, top);
    tone.addColorStop(0, BRISTLE.root);
    tone.addColorStop(0.75, r() < 0.3 ? BRISTLE.dirty : BRISTLE.tip);
    tone.addColorStop(1, r() < 0.5 ? '#e0c98a' : BRISTLE.dirty);
    c.strokeStyle = tone;
    c.lineWidth = 1.4 + r() * 1.1;
    c.beginPath();
    c.moveTo(from, h);
    c.quadraticCurveTo(from + (to - from) * 0.3, h * 0.5, to, top);
    c.stroke();
  }
}, { key: 'touffe-crins', repeat: false });

/** Une carte dressée de la base (à l'origine) vers +y, large au bout. */
function tuftCard() {
  const len = ROLL.radius - ROLL.core;
  const geo = new THREE.PlaneGeometry(TUFT.width, len, 1, 2).translate(0, len / 2, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.35 * (p.getY(i) / len) ** 2 * len * TUFT.lean);
  // (la lumière glisse sur le rouleau, pas sur chaque carte : toutes les normales partent de l'axe)
  const n = geo.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return geo;
}

const [UP, ACROSS] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const about = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(axis, angle);

/** Le rouleau : des rangs de touffes tout autour du bois. */
function roll(b, keep) {
  const bristle = keep(new THREE.MeshStandardMaterial({ map: keep(tuftTexture()), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.95 }));
  const wood = keep(new THREE.MeshStandardMaterial({ map: keep(noiseTexture('#4a3c24', 0.3, 7, 64)), roughness: 1 }));
  b.add(new THREE.CylinderGeometry(ROLL.core * 1.35, ROLL.core * 1.35, ROLL.height * 0.96, 18), wood);
  const r = rng(203);
  for (let row = 0; row < ROLL.rows; row++) {
    for (let i = 0; i < ROLL.perRow; i++) {
      const a = ((i + (row % 2) * 0.5) / ROLL.perRow) * Math.PI * 2 + (r() - 0.5) * 0.12;
      const y = (row / (ROLL.rows - 1) - 0.5) * ROLL.height * 0.94;
      // (vers l'extérieur ; en haut et en bas, les crins débordent)
      const out = about(ACROSS, -Math.PI / 2 + (y / ROLL.height) * 0.5 + (r() - 0.5) * 0.24);
      const way = about(UP, -a).multiply(out).multiply(about(UP, r() * Math.PI));
      b.add(tuftCard(), bristle, [Math.cos(a) * ROLL.core, y, Math.sin(a) * ROLL.core], new THREE.Euler().setFromQuaternion(way), new Array(3).fill(0.94 + r() * 0.12));
    }
  }
}

/** Le moteur sous sa coiffe, le bras, la platine et ses boulons. */
function mount(b, keep) {
  const steel = keep(new THREE.MeshStandardMaterial({ map: keep(noiseTexture('#8b9092', 0.16, 11, 64)), roughness: 0.5, metalness: 0.45 }));
  const paint = keep(new THREE.MeshStandardMaterial({ map: keep(noiseTexture('#8e2f27', 0.12, 12, 64)), roughness: 0.55, metalness: 0.1 }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x2b2c2d, roughness: 0.7 }));
  const top = ROLL.height / 2;
  b.add(new THREE.LatheGeometry([[0, 0.052], [0.05, 0.05], [0.13, 0.036], [0.155, 0.012], [0.155, 0], [0.145, 0]].map((p) => new THREE.Vector2(...p)).reverse(), 32), steel, [0, top + 0.02, 0]);
  b.add(new THREE.CylinderGeometry(0.066, 0.072, 0.13, 24), paint, [0, top + 0.13, 0]);
  for (let i = 0; i < 16; i++) b.add(new THREE.BoxGeometry(0.008, 0.1, 0.012), paint, [Math.cos(i * 0.3927) * 0.073, top + 0.128, Math.sin(i * 0.3927) * 0.073], [0, -i * 0.3927, 0]);
  b.add(new THREE.SphereGeometry(0.066, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), paint, [0, top + 0.194, 0], null, [1, 0.35, 1]);
  b.add(new THREE.CylinderGeometry(0.018, 0.018, ROLL.height + 0.08, 12), steel);
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.022, 6), dark, [0, -top - 0.03, 0]);
  // le bras coudé, du moteur au mur
  b.add(new THREE.BoxGeometry(0.05, 0.05, -WALL), steel, [0, top + 0.09, WALL / 2 - 0.02]);
  b.add(new THREE.BoxGeometry(0.036, 0.036, 0.42), steel, [0, top - 0.04, WALL + 0.17], [0.72, 0, 0]);
  b.add(new THREE.BoxGeometry(0.17, 0.42, 0.014), steel, [0, top - 0.02, WALL + 0.007]);
  for (const x of [-0.06, 0.06]) for (const y of [-0.17, 0.17]) b.add(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 6), dark, [x, top - 0.02 + y, WALL + 0.02], [Math.PI / 2, 0, 0]);
}

/** Rend { group, spin(dt, k) } : k, la vitesse (rad/s). */
export function cowBrush(keep) {
  const group = assembled(keep, (b) => mount(b, keep));
  const turning = assembled(keep, (b) => roll(b, keep));
  group.add(turning);
  return { group, spin(dt, k = 0.4) { turning.rotation.y += dt * k; } };
}
