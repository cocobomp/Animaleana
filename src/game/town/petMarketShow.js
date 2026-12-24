// L'article choisi, sur son plateau tournant : le vrai modèle, dans la couleur et à la taille de l'animal, et le cadrage
// de la caméra (l'article dans le haut de l'image, au-dessus de la fiche).

import * as THREE from 'three';

import { itemColors } from '../../sim/petMarket.js';
import { bedSize } from '../../sim/petBeds.js';
import { INSIDE_LAYER } from '../insideView.js';
import { buildPetBeds, disposePetBeds } from '../models/petBedModels.js';
import { engraveMedal } from '../models/nameMedal.js';
import { disposeBowl, petBowlModel, treatModel } from '../models/petBowlModels.js';
import { PaintedSet } from '../models/paintedSet.js';
import { TOY_SIZE, disposeToy, petToyModel } from '../models/petToyModels.js';
import { tackModel } from '../models/tackModels.js';
import { SoftShadow } from '../softShadow.js';
import { DISC, SHELF_PLAN, showHeight } from './petMarketPlan.js';

const SPIN = 0.55; // (rad/s)
const POP = 0.34; // (s) : il apparaît d'un petit bond
const MEDIUM_BED = { w: 0.86, d: 0.69 };
const FLAT = ['frisbee', 'collar', 'leash'];
const FRAME = { width: 0.7, height: 0.4, min: 0.36 }; // (part de l'écran que prend l'article ; caméra au plus près, m)
const SHEET = 0.15; // (la fiche tient le bas : l'article monte de cette part de l'écran)
const PITCH = { floor: 0.44, niche: 0.2 };
const WIDE = 1.1; // (largeur / hauteur) : au-delà, la fiche est à droite

/** Un petit bond qui dépasse un peu, puis se pose. */
export const popIn = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

/** Ce qui est plat (collier, laisse, disque) se montre debout, appuyé sur un petit chevalet de bois. */
function onEasel(object) {
  const lean = 1.18;
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const long = Math.max(size.x, size.z);
  const group = new THREE.Group();
  const tilted = new THREE.Group();
  object.position.sub(box.getCenter(new THREE.Vector3())).setY(object.position.y - box.min.y + 0.006);
  tilted.add(object);
  tilted.rotation.x = lean;
  tilted.position.y = (Math.sin(lean) * long) / 2 + 0.012;
  const set = new PaintedSet();
  const wood = 0xc79a62;
  set.box([long * 0.5, 0.008, long * 0.96], wood, [0, 0.012 + (Math.sin(lean) * long) / 2, -0.002], [lean, 0, 0]);
  set.box([long * 0.62, 0.012, long * 0.42], wood, [0, 0.006, 0.004]);
  set.box([long * 0.08, 0.008, long * 0.86], 0xa9794a, [0, (long * 0.8) / 2, -long * 0.17], [Math.PI - 1.25, 0, 0]);
  const easel = set.build({ roughness: 0.75 });
  group.add(easel, tilted);
  return { group, easel };
}

/** Le modèle d'un article : { object, dispose, top (où l'on se couche) }. */
function modelOf({ kind, id }, color, a) {
  if (kind === 'bed') {
    const { group, tops } = buildPetBeds([{ model: id, color, ...(a ? bedSize(a) : MEDIUM_BED), at: [0, 0, 0], turn: 0 }]);
    return { object: group, top: tops[0], dispose: () => disposePetBeds(group) };
  }
  if (kind === 'toy') {
    const mesh = petToyModel(id, color);
    if (!FLAT.includes(id)) return { object: mesh, dispose: () => disposeToy(mesh) };
    const { group, easel } = onEasel(mesh);
    return { object: group, dispose: () => [mesh, easel].forEach(disposeToy) };
  }
  if (kind === 'bowl') {
    const group = petBowlModel({ model: id, color, name: a?.name ?? '' });
    return { object: group, dispose: () => disposeBowl(group) };
  }
  if (kind === 'treat') {
    const group = treatModel(id);
    return { object: group, dispose: () => disposeBowl(group) };
  }
  // (les pièces de la sellerie sont partagées : on ne libère que ce qui est à nous)
  const piece = tackModel(id, color);
  const medal = id === 'collar' && a ? engraveMedal(piece, a.name) : null;
  if (!FLAT.includes(id)) return { object: piece, dispose: () => piece.removeFromParent() };
  const { group, easel } = onEasel(piece);
  return {
    object: group,
    dispose: () => {
      disposeToy(easel);
      medal?.dispose();
      group.removeFromParent();
    },
  };
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _at = new THREE.Vector3();

export class MarketShow {
  /** b : le bâtiment (world.interiors.petmarket) ; tout se pose dans son repère. */
  constructor(b) {
    this.root = new THREE.Group();
    b.model.group.add(this.root);
    this.shadow = new SoftShadow(b.model.group, { isInside: true });
    this.turn = 0;
    this.isTurning = true;
    this.isHeld = false;
    this.onPlate = 1; // (la part du sac encore sur le plateau)
    this.model = null;
    this.center = new THREE.Vector3();
    this.radius = 0.4;
    this.height = 0.3;
    this.dist = 1; // (m) : la caméra, voir shot()
  }

  /** Montre cet article (color, a : pour qui). keepTurn : la même chose dans une autre couleur, sans rebond. */
  set(shelf, item, { color, a, keepTurn = false }) {
    this.model?.dispose();
    const plan = SHELF_PLAN[shelf];
    this.plan = plan;
    this.shelf = shelf;
    this.item = item;
    this.model = modelOf(item, color ?? Object.keys(itemColors(item))[0], a);
    this.root.add(this.model.object);
    this.root.scale.setScalar(1);
    this.root.rotation.set(0, 0, 0);
    this.root.position.set(0, 0, 0);
    // (posé sur son dessous, quel que soit le modèle)
    this.root.updateWorldMatrix(true, false);
    _box.setFromObject(this.model.object);
    this.root.parent.worldToLocal(_box.min);
    this.root.parent.worldToLocal(_box.max);
    _box.getSize(_size);
    const [x, z] = plan.show;
    this.ground = showHeight(shelf) - _box.min.y;
    this.root.position.set(x, this.ground, z);
    this.radius = Math.max(_size.x, _size.z, item.kind === 'toy' ? TOY_SIZE[item.id].r : 0) / 2;
    this.height = _size.y;
    this.shadow.size = [_size.x / 2, _size.z / 2];
    this.center.set(x, showHeight(shelf) + this.height / 2, z);
    this.root.traverse((o) => o.layers.enable(INSIDE_LAYER));
    if (keepTurn) return;
    this.isTurning = true;
    this.turn = plan.turn - 0.5;
    this.pop = 0;
  }

  /** Où l'on se couche dans ce panier (m au-dessus du plancher). */
  get top() {
    return DISC.h + this.model.top;
  }

  update(dt) {
    if (!this.model) return;
    if (!this.isHeld) { // (sinon il part dans son sac, petMarketMoments.js)
      if (this.isTurning) this.turn += SPIN * dt;
      this.root.rotation.y = this.turn;
      this.pop = Math.min(1, (this.pop ?? 1) + dt / POP);
      this.root.scale.setScalar(Math.max(0.01, popIn(this.pop)));
    }
    this.shade();
  }

  /** Son ombre sur le plateau ; quand on l'emballe, celle de son sac. */
  shade() {
    const { x, z } = this.root.position;
    const shown = this.root.visible ? popIn(this.pop ?? 1) : 0;
    this.shadow.follow(_at.set(x, showHeight(this.shelf), z), { turn: this.turn, k: this.isHeld ? this.onPlate : shown });
  }

  /** Arrête le plateau, l'entrée du panier vers la caméra (en douceur). Vrai quand il est en place. */
  face(turn, dt) {
    this.isTurning = false;
    const diff = Math.atan2(Math.sin(turn - this.turn), Math.cos(turn - this.turn));
    this.turn += diff * Math.min(1, dt * 7);
    return Math.abs(diff) < 0.03;
  }

  /** Un plan pour CameraRig (rig.focus.shot) ; extra : de la place autour (m) ; sheet : la part d'écran que prend la fiche. */
  shot(camera, { extra = 0, lift = 0, sheet = SHEET } = {}) {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const isWide = camera.aspect > WIDE;
    const r = this.radius + extra;
    const h = this.height + extra;
    const forWidth = r / (half * camera.aspect * FRAME.width * (isWide ? 0.6 : 1));
    const forHeight = h / (2 * half * (isWide ? 0.62 : FRAME.height));
    const dist = Math.max(FRAME.min, forWidth, forHeight);
    this.dist = dist;
    const at = this.root.parent.localToWorld(this.center.clone());
    at.y += lift;
    const heading = this.plan.turn;
    if (isWide) {
      const side = dist * half * camera.aspect * 0.32;
      at.x += Math.cos(heading) * side;
      at.z -= Math.sin(heading) * side;
    } else at.y -= 2 * half * dist * sheet;
    return { at, heading, dist, yaw: isWide ? 0 : 0.16, pitch: this.plan.floor ? PITCH.floor : PITCH.niche };
  }

  dispose() {
    this.model?.dispose();
    this.model = null;
    this.shadow.dispose();
    this.root.removeFromParent();
  }
}
