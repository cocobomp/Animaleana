// Un papillon qui volette autour de sa place : petite tortue, azuré ou piéride, ses ailes peintes, son corps velu.

import * as THREE from 'three';

import { rng } from '../textures.js';
import { assembled } from './assembled.js';
import { cutoutMaterial } from './cutout.js';
import { taper, tendril } from './tendril.js';

const S = 128;
const WING = { length: 0.052, width: 0.042 };
const BEAT = { speed: 13, low: 0.12, high: 1.15 };

/** Les deux ailes d'un côté, le corps le long du bord gauche de l'image : celle de devant en haut, celle de derrière en bas. */
const FORE = [[2, 62], [18, 30, 62, 6, 108, 8], [124, 10, 122, 34, 106, 52], [84, 70, 40, 74, 2, 70]];
const HIND = [[2, 64], [36, 60, 80, 62, 92, 82], [100, 104, 76, 124, 54, 120], [30, 116, 8, 92, 2, 76]];

function trace(c, [start, ...curves]) {
  c.beginPath();
  c.moveTo(...start);
  for (const k of curves) c.bezierCurveTo(...k);
  c.closePath();
}

/** Chaque espèce : le fond des ailes (du corps au bord), leur bordure, et ses taches [x, y, rayon, couleur]. */
const KINDS = {
  tortue: {
    tones: ['#6a3414', '#d2662a', '#dd7a34'], border: '#2a1a12', edge: 9,
    spots: [[40, 40, 7, '#1d1410'], [62, 27, 8, '#1d1410'], [84, 18, 6, '#1d1410'], [52, 33, 5, '#e8b65a'], [74, 22, 5, '#e8b65a'], [96, 16, 4, '#f0e6d0'], [30, 88, 13, '#4a2a18']],
    rim: '#5f8fc4',
  },
  azure: { tones: ['#7a92cc', '#6f8fd8', '#8aa6e4'], border: '#3a3f58', edge: 5, spots: [], rim: '#f2f0ea' },
  pieride: { tones: ['#b9bfae', '#f1efe4', '#f6f4ea'], border: '#d9d6c8', edge: 3, spots: [[98, 16, 12, '#4a4a48'], [70, 42, 5, '#4a4a48']], rim: '#e6e3d4' },
};

function paintWing(c, kind) {
  const { tones, border, edge, spots, rim } = KINDS[kind];
  const r = rng(3);
  for (const path of [HIND, FORE]) {
    c.save();
    trace(c, path);
    const tone = c.createRadialGradient(0, 66, 4, 0, 66, 122);
    tones.forEach((color, k) => tone.addColorStop(k / (tones.length - 1), color));
    c.fillStyle = tone;
    c.fill();
    c.clip();
    for (const [x, y, s, color] of spots) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, s, s * 0.75, 0.6, 0, Math.PI * 2);
      c.fill();
    }
    // (les nervures, en éventail depuis le corps)
    c.strokeStyle = 'rgba(30,20,15,0.3)';
    c.lineWidth = 0.8;
    for (let i = 0; i < 12; i++) {
      const a = -1.25 + i * 0.22;
      c.beginPath();
      c.moveTo(4, 66);
      c.quadraticCurveTo(50 * Math.cos(a), 66 + 50 * Math.sin(a), 128 * Math.cos(a), 66 + 122 * Math.sin(a));
      c.stroke();
    }
    c.strokeStyle = border;
    c.lineWidth = edge * 2;
    trace(c, path);
    c.stroke();
    c.setLineDash([3, 6 + r() * 2]);
    c.strokeStyle = rim;
    c.lineWidth = edge * 0.7;
    trace(c, path);
    c.stroke();
    c.restore();
  }
}

function wings(keep, kind) {
  const material = cutoutMaterial(keep, {
    w: S, h: S, key: `papillon|${kind}`, draw: (c) => paintWing(c, kind), look: { roughness: 0.7 },
    ground: (c) => {
      c.fillStyle = KINDS[kind].border;
      c.fillRect(0, 0, S, S);
    },
  });
  // (l'image à plat : sa largeur vers +z, son haut vers l'avant, +x ; le bout de l'aile un peu relevé)
  const geo = keep(new THREE.PlaneGeometry(WING.width, WING.length, 4, 2).translate(WING.width / 2, 0, 0));
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getY(i), 0.12 * (p.getX(i) / WING.width) ** 2 * WING.width, p.getX(i));
  geo.computeVertexNormals();
  return [-1, 1].map((side) => {
    const wing = new THREE.Mesh(geo, material);
    wing.scale.z = side;
    return { wing, side };
  });
}

/** kind : 'tortue', 'azure' ou 'pieride'. */
export function butterfly(keep, kind = 'tortue') {
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x2e241c, roughness: 0.95 }));
  const fly = assembled(keep, (b) => {
    b.add(tendril([[0.017, 0.0005, 0], [0.006, 0.001, 0], [-0.008, 0, 0], [-0.022, -0.002, 0]], (k) => 0.0034 * Math.sin(Math.PI * Math.min(1, 0.16 + k * 0.82)), { segs: 9, sides: 7 }), dark);
    for (const s of [-1, 1]) b.add(tendril([[0.016, 0.001, s * 0.001], [0.026, 0.006, s * 0.005], [0.035, 0.009, s * 0.01]], taper(0.0003, 0.0007), { segs: 4, sides: 4 }), dark);
  }, { shadow: false });
  const pair = wings(keep, kind);
  for (const { wing } of pair) fly.add(wing);
  const g = new THREE.Group();
  g.add(fly);
  let t = Math.random() * 10;
  g.userData.step = (dt) => {
    t += dt;
    const open = BEAT.low + Math.abs(Math.sin(t * BEAT.speed)) * (BEAT.high - BEAT.low);
    for (const { wing, side } of pair) wing.rotation.x = -side * open;
    // (toujours au-dessus de sa place, ailes comprises : placeExtras vérifie de sa place à sa place + SIZE)
    const range = g.userData.range ?? 0.24;
    fly.position.set(Math.cos(t * 0.6) * range, Math.sin(t * 1.3) * 0.06 + 0.12, Math.sin(t * 0.6) * range * 0.5);
    fly.rotation.y = -t * 0.6;
  };
  return g;
}
