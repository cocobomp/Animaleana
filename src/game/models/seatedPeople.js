// Les gens assis dans les tribunes (spectators.js) : trois silhouettes d'environ 500 triangles (mains sur les genoux et
// cheveux courts, bras croisés et cheveux longs, mains qui applaudissent et chapeau), chacune en un seul morceau. Chaque
// sommet dit à quoi il appartient (veste, peau, jambes, cheveux, chapeau, chemise : ZONES) et son ombre propre (sous le menton, au
// creux des genoux) : la couleur vient de la personne.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ZONES = ['top', 'skin', 'legs', 'hair', 'hat', 'shirt'];

const UP = new THREE.Vector3(0, 1, 0);
const { PI } = Math;
// Profil du buste assis (rayon, hauteur), aplati d'avant en arrière : les épaules tombent vers le cou.
const TORSO = [[0.001, 0], [0.15, 0.015], [0.148, 0.16], [0.168, 0.31], [0.172, 0.38], [0.146, 0.44], [0.09, 0.485], [0.05, 0.515]];
const FLAT = 0.66;
const STOOP = 0.07; // (rad : le buste se penche un peu vers la piste)
const SHOULDER = [0.158, 0.41, 0];
const HEAD = [0, 0.665, 0.015];

/** Un membre droit de a à b, de rayon r en a (bouts cachés dans le voisin). */
function limb(a, b, r, taper = 0.84) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const axis = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r * taper, r, axis.length() + r * 0.8, 6, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, axis.normalize()));
  return g.translate(...from.add(to).multiplyScalar(0.5).toArray());
}

const ball = ([x, y, z], r, [across, up] = [5, 3], scale = [1, 1, 1]) => new THREE.SphereGeometry(r, across, up).scale(...scale).translate(x, y, z);
const both = (part) => [-1, 1].flatMap(part);
const side = (s, [x, y, z]) => [s * x, y, z];

/** Les bras : coude et main ([x, y, z] à gauche, x négatif : la main passe de l'autre côté). */
const POSES = {
  knees: { elbow: [0.215, 0.2, 0.06], hand: [0.085, 0.245, 0.3] },
  folded: { elbow: [0.205, 0.2, 0.09], hand: [-0.055, 0.265, 0.185] },
  clap: { elbow: [0.205, 0.235, 0.11], hand: [0.022, 0.36, 0.27] },
};

const cap = (r) => ball(HEAD, r, [8, 5], [0.94, 1.12, 1]).translate(0, 0.012, -0.015);
const HAIR = {
  short: () => [cap(0.112)],
  // (la nuque, et une mèche devant chaque épaule)
  long: () => [cap(0.114), ball([0, 0.575, -0.062], 0.1, [6, 4], [1, 1.3, 0.5]), ...both((s) => limb([s * 0.088, 0.69, -0.012], [s * 0.1, 0.47, 0.03], 0.036, 0.6))],
};

/** Le chapeau de paille ou de feutre : bord relevé sur les côtés, calotte creusée. */
function hat() {
  const shape = [[0.2, 0.012], [0.125, 0], [0.108, 0.02], [0.1, 0.085], [0.07, 0.108], [0.001, 0.094]];
  const g = new THREE.LatheGeometry(shape.map(([r, y]) => new THREE.Vector2(r, y)), 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const out = Math.max(0, (Math.hypot(p.getX(i), p.getZ(i)) - 0.12) / 0.08);
    p.setY(i, p.getY(i) + out * 0.045 * (Math.abs(p.getX(i)) / 0.2) ** 2 - out * 0.012);
  }
  g.computeVertexNormals();
  return [g.scale(0.92, 1, 1.08).rotateX(0.08).translate(0, 0.735, 0.012)];
}

/** La chemise qu'on voit entre les pans de la veste : une bande posée sur le buste, plus large au col. */
function shirtFront() {
  const rows = TORSO.slice(2, 7).reverse();
  const g = new THREE.PlaneGeometry(1, 1, 1, rows.length - 1);
  rows.forEach(([r, y], i) => [-1, 1].forEach((s, k) => g.attributes.position.setXYZ(i * 2 + k, s * (0.012 + y * 0.075), y, r * FLAT + 0.004)));
  g.computeVertexNormals();
  return g.rotateX(STOOP);
}

/** Les morceaux d'une personne, par zone. */
function partsOf({ pose, hair, hasHat, open }) {
  const { elbow, hand } = POSES[pose];
  const torso = new THREE.LatheGeometry(TORSO.map(([r, y]) => new THREE.Vector2(r, y)), 8).scale(1, 1, FLAT).rotateX(STOOP);
  const shoulder = (s) => side(s, SHOULDER);
  return {
    top: [torso, ...both((s) => [
      ball(shoulder(s), 0.058), limb(shoulder(s), side(s, elbow), 0.052), ball(side(s, elbow), 0.044, [4, 3]), limb(side(s, elbow), side(s, hand), 0.043, 0.78),
    ])],
    skin: [
      ball(HEAD, 0.1, [8, 6], [0.88, 1.16, 1]), limb([0, 0.48, 0], [0, 0.6, 0.008], 0.046, 1),
      new THREE.ConeGeometry(0.014, 0.036, 4).translate(0, 0.655, 0.117), ...both((s) => [ball(side(s, hand), 0.037, [4, 3]), new THREE.OctahedronGeometry(0.021).translate(s * 0.088, 0.66, 0.005)]),
    ],
    // (les bancs sont bas : genoux relevés, pieds sur le plancher)
    legs: both((s) => [
      limb([s * 0.075, 0.07, 0.02], [s * 0.11, 0.195, 0.34], 0.078), ball([s * 0.11, 0.195, 0.345], 0.066),
      limb([s * 0.11, 0.195, 0.35], [s * 0.11, -0.06, 0.395], 0.06), new THREE.BoxGeometry(0.082, 0.06, 0.21).translate(s * 0.11, -0.08, 0.45),
    ]),
    hair: [
      ...HAIR[hair](), ...both((s) => new THREE.OctahedronGeometry(0.0115).translate(s * 0.034, 0.678, 0.108)), ...both((s) => new THREE.PlaneGeometry(0.036, 0.008).rotateX(-0.25).translate(s * 0.036, 0.703, 0.112)),
    ],
    hat: hasHat ? hat() : [],
    shirt: open ? [shirtFront()] : [],
  };
}

const ramp = (from, to, v) => THREE.MathUtils.smoothstep(v, from, to);
/** L'ombre propre de chaque zone au point (x, y, z), de 0 à 1 : ce que le corps se cache à lui-même. */
const SHADE = {
  top: (x, y, z) => (0.62 + 0.38 * ramp(0, 0.36, y)) * (1 - 0.3 * (1 - ramp(0.02, 0.07, Math.abs(Math.abs(x) - 0.14) + Math.max(0, z) * 0.4)) * (1 - ramp(0.3, 0.4, y))),
  skin: (x, y, z) => 0.62 + 0.38 * Math.max(ramp(0.56, 0.64, y), ramp(0.12, 0.22, z)),
  legs: (x, y, z) => (0.55 + 0.45 * ramp(0.02, 0.22, z)) * (0.62 + 0.38 * ramp(-0.08, 0.16, y)),
  hair: (x, y) => 0.62 + 0.45 * ramp(0.5, 0.76, y),
  hat: (x, y) => 0.8 + 0.2 * ramp(0.73, 0.8, y),
  shirt: (x, y) => 0.7 + 0.3 * ramp(0.12, 0.4, y),
};

/** Dit à chaque sommet sa zone et son ombre (attribut look). */
function mark(geometry, zone) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = g.attributes.position;
  const look = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) look.set([ZONES.indexOf(zone), SHADE[zone](p.getX(i), p.getY(i), p.getZ(i))], i * 2);
  g.setAttribute('look', new THREE.BufferAttribute(look, 2));
  g.deleteAttribute('uv');
  return g;
}

const KINDS = [{ pose: 'knees', hair: 'short', open: true }, { pose: 'folded', hair: 'long' }, { pose: 'clap', hair: 'short', hasHat: true, open: true }];

/** Les trois silhouettes, assises sur y = 0 et tournées vers +z. */
export function seatedPeople() {
  return KINDS.map((kind) => mergeGeometries(Object.entries(partsOf(kind)).flatMap(([zone, parts]) => parts.map((g) => mark(g, zone)))));
}
