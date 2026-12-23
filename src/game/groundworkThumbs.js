// Vignettes du matériel de travail à pied à la boutique (src/game/thumbs.js) : l'objet seul, posé comme dans la vraie vie.
import * as THREE from 'three';

import { coneParts, groundPole, poleMaterial } from './models/groundworkProps.js';
import { STICK, lungeCoilModel, workStickModel } from './models/groundworkTools.js';

const POLE = { length: 2.6, r: 0.05 };
const CORD = [[0, 0], [0.03, -0.05], [0.075, -0.17], [0.07, -0.3], [0.1, -0.39]];

/** Quelques barres qui se croisent, comme on les range : les bouts sciés et les rayures se voient. */
function poles(color) {
  const g = new THREE.Group();
  const material = poleMaterial(color);
  const wood = new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: 0.75 });
  for (const [x, y, z, yaw] of [[0, 0, -0.28, 0.06], [0, 0, 0.02, -0.03], [0, 0, 0.3, 0.05], [0.05, 0.1, 0, 0.5]]) {
    const pole = groundPole(material, wood, POLE);
    pole.position.set(x, y, z);
    pole.rotation.y = yaw;
    g.add(pole);
  }
  return { object: g, dir: [1.5, 0.75, 0.62], ground: 0 }; // (de bout : on voit leurs ronds sciés)
}

function cones(color) {
  const g = new THREE.Group();
  const { geometry, material } = coneParts(color);
  for (const [x, z] of [[-0.24, -0.14], [0.24, -0.16], [-0.02, -0.3], [0.03, 0.14]]) {
    const cone = new THREE.Mesh(geometry, material);
    cone.position.set(x, 0, z);
    g.add(cone);
  }
  return { object: g, dir: [0.35, 0.45, 1], ground: 0 };
}

/** Le stick penché, sa petite corde qui pend au bout. */
function stick(color) {
  const g = new THREE.Group();
  const rod = workStickModel(color);
  const cord = new THREE.CatmullRomCurve3(CORD.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const line = new THREE.Mesh(new THREE.TubeGeometry(cord, 24, 0.004, 6), new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.9 }));
  rod.rotation.z = -0.95;
  line.position.set(Math.sin(0.95), Math.cos(0.95), 0).multiplyScalar(STICK.length - STICK.hold + 0.012);
  g.add(rod, line);
  return { object: g, dir: [0.15, 0.12, 1], shadow: false };
}

function lunge(color) {
  const g = new THREE.Group();
  g.add(lungeCoilModel(color));
  return { object: g, dir: [0.5, 1, 0.9], ground: 0 };
}

const THUMBS = { workStick: stick, lungeLine: lunge, groundCones: cones, groundPoles: poles };

/** La vignette de cet objet, ou null (le caveçon se montre sur un cheval, comme un licol). */
export const groundworkThumb = (type, color) => THUMBS[type]?.(color) ?? null;
