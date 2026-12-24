// 👆 Ce qu'on touche du doigt dans la grande animalerie : un panier de l'estrade, une étagère, le coin des chats. Le
// toucher donne le rayon et l'article. Les boîtes de toucher ne sont pas dans la scène : elles ne coûtent rien.

import * as THREE from 'three';

import { SHELVES } from '../../sim/petMarket.js';
import { BED_PLACES } from './petMarketDecor.js';
import { SHELF_PLAN } from './petMarketPlan.js';

const SWIPE = 46; // (px)
const SWIPE_REST = 160; // (ms) : le doigt s'est reposé
const BED_BOX = [1.15, 0.8, 0.95];
const ROW_TOPS = [0.55, 1.01, 1.47]; // (au-dessus : l'étagère suivante)

const row = (y) => ROW_TOPS.filter((top) => y > top).length;
const indexOf = (shelf, id) => Math.max(0, SHELVES[shelf].items.findIndex((item) => item.id === id));

/** Quel article est rangé là ? u le long du mur (0 : la niche), y : la hauteur (voir STOCK, petMarketShelves.js). */
const STOCKED = {
  toys: (u, y) => (u < 0 ? ['plushDuck', 'frisbee', 'squeakyBall', 'chewBone'] : ['plushDuck', 'knotRope', 'treatToy', 'wickerBall'])[row(y)],
  bowls: (u, y) => ['steel', 'duo', 'steel', 'ceramic'][row(y)],
  wear: (u, y) => {
    if (u > 0) return 'dogCoat';
    if (y < 0.98) return 'harness';
    return y > 1.25 ? 'collar' : 'leash';
  },
  treats: (u) => ['biscuit', 'chicken', 'salmon', 'sausage', 'cream'][Math.min(4, Math.max(0, Math.floor((u + 1.3) / 0.52)))],
};

/** L'article touché au point (x, y, z) du bâtiment. */
export function stockedAt(shelf, { x, y, z }) {
  const plan = SHELF_PLAN[shelf];
  if (!plan.wall) return 0;
  const [wx, wz] = plan.wall;
  // (u : vers la droite quand on regarde le rayon)
  const u = Math.cos(plan.turn) * (x - wx) - Math.sin(plan.turn) * (z - wz);
  if (Math.abs(u) < 0.43) return 0;
  return indexOf(shelf, STOCKED[shelf](u, y));
}

/** Le rayon le plus proche de (x, z), repère du bâtiment. */
export function nearShelf({ x, z }) {
  let best = null;
  let bestD = Infinity;
  for (const [id, { box: [[bx, , bz], [w, , d]] }] of Object.entries(SHELF_PLAN)) {
    const dist = Math.hypot(Math.max(0, Math.abs(x - bx) - w / 2), Math.max(0, Math.abs(z - bz) - d / 2));
    if (dist < bestD) {
      bestD = dist;
      best = id;
    }
  }
  return best;
}

/** Glisser le doigt passe à l'article suivant : un geste, un article. */
export class MarketSwipe {
  constructor(step) {
    this.step = step;
    this.at = 0;
    this.drag = 0;
    this.isDone = false;
  }

  move(dx) {
    if (!dx) return;
    const now = performance.now();
    if (now - this.at > SWIPE_REST) {
      this.drag = 0;
      this.isDone = false;
    }
    this.at = now;
    this.drag += dx;
    if (this.isDone || Math.abs(this.drag) < SWIPE) return;
    this.isDone = true;
    this.step(this.drag > 0 ? -1 : 1);
  }
}

const touchBox = (size, at, target) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size));
  mesh.position.set(...at);
  mesh.userData.target = target;
  return mesh;
};

export class MarketTouch {
  /** group : le bâtiment (model.group). */
  constructor(group) {
    this.group = group;
    this.boxes = [];
    for (const [id, [x, y, z]] of Object.entries(BED_PLACES)) this.boxes.push(touchBox(BED_BOX, [x, y + BED_BOX[1] / 2, z], { shelf: 'beds', index: indexOf('beds', id) }));
    for (const [shelf, { box }] of Object.entries(SHELF_PLAN)) if (shelf !== 'beds') this.boxes.push(touchBox(box[1], box[0], { shelf }));
    group.updateWorldMatrix(true, false);
    for (const mesh of this.boxes) {
      mesh.updateMatrix();
      mesh.matrixWorld.multiplyMatrices(group.matrixWorld, mesh.matrix);
    }
  }

  /** { shelf, index } touché, ou null. */
  hit(raycaster) {
    const first = raycaster.intersectObjects(this.boxes, false)[0];
    if (!first) return null;
    const { shelf, index } = first.object.userData.target;
    return { shelf, index: index ?? stockedAt(shelf, this.group.worldToLocal(first.point.clone())), distance: first.distance };
  }

  dispose() {
    for (const mesh of this.boxes) mesh.geometry.dispose();
    this.boxes = [];
  }
}

/** Un de ses animaux est-il devant l'article touché ? (c'est lui qu'elle touche) */
export function isPetInFront(game, raycaster, distance) {
  const roots = [...game.entities.values()].filter((e) => !e.inside).map((e) => e.root);
  const first = raycaster.intersectObjects(roots, true)[0];
  return !!first && first.distance < distance;
}
