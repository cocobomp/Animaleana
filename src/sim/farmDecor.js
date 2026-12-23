// Le décor qui suit les élevages de la ferme, à la maison. Sans écurie ni paddock (ferme sans chevaux), l'ouest de la
// cour serait une prairie vide avec la sellerie seule : on y plante un verger et un potager, À LA PLACE gardée pour
// l'écurie et le paddock, et nulle part ailleurs (tout autour, la joueuse construit ce qu'elle veut). Le jour où les
// chevaux arrivent, le lieu est reconstruit sans ce décor : l'écurie et le paddock prennent leur place.
// Aussi : le chemin de terre du poulailler offert, qui contourne les bâtiments. Logique pure (tests/farmDecor.test.js) ;
// les modèles : src/game/westDecor.js ; la pose : World.build.

import { coreRect, doorOf } from './construction.js';
import { stableRect } from './facilities.js';
import { coreShown, LIVESTOCK_IDS, anyAvailable } from './species.js';
import { SHOWGROUND } from './activities.js';
import { seeded } from './rng.js';

/** Rayon de la cour (m) : les chemins s'arrêtent là, comme ceux des portes (World.build). */
export const YARD_RADIUS = 11;
const TREE_GAP = { x: 6.5, z: 5.5 }; // entre deux arbres du verger
const TREE_ROWS = 3;
const TREE_COLS = 3;
const TREE_SCALE = [0.46, 0.58]; // (un fruitier : la moitié d'un arbre de la campagne)
const TREE_TRUNK = 0.35; // demi-largeur de l'obstacle au pied d'un arbre
const LANE_MARGIN = 5; // du chemin du terrain de concours au premier rang d'arbres
const HEDGE_STEP = 1.7;
const BED = { w: 1.4, d: 5, gap: 1.0, count: 3 };
const DETOUR = 2.4; // m : à quelle distance un chemin contourne le coin d'un bâtiment

/** Les deux places gardées de l'ouest : le paddock (verger) et l'écurie (potager), aux places d'origine. */
export function westPlots() {
  return { orchard: coreRect(null, 'paddock'), garden: stableRect(0) };
}

/** Le décor de l'ouest est-il là ? Seulement à la maison, tant qu'il n'y a ni écurie ni paddock. */
export const westDecorShown = (profile, placeId) => placeId === profile.home && !coreShown(profile, 'stable') && !coreShown(profile, 'paddock');

/**
 * Le plan du décor de l'ouest (null avec une écurie ou un paddock, ou ailleurs qu'à la maison) :
 *   trees  : les fruitiers du verger { x, z, s (échelle), r (lacet) } ;
 *   hedge  : les arbustes de la haie, au bord du verger { x, z, s, r } ;
 *   lanes  : les chemins de terre { x0, z0, x1, z1 } (vers le terrain de concours, vers le potager) ;
 *   beds   : les planches du potager { x, z, hw, hd, crop } ;
 *   props  : { scarecrow, stack: { kind: 'bales' | 'logs', … }, ladder, crates, barrow } { x, z, rot } ;
 *   colliders : les petits obstacles (on les contourne), dans world.colliders.
 */
export function westDecor(profile, placeId) {
  if (!westDecorShown(profile, placeId)) return null;
  const { orchard, garden } = westPlots();
  const rng = seeded('verger');
  // Le chemin du terrain de concours traverse le haut du verger (avec un paddock, on en fait le tour).
  const gate = { x: SHOWGROUND.x + SHOWGROUND.hw + 2.2, z: SHOWGROUND.gate.at };
  const laneStart = { x: orchard.x + orchard.hw - 2.5, z: orchard.z - orchard.hd + 2.5 };
  const lanes = [{ x0: gate.x, z0: gate.z, x1: laneStart.x, z1: laneStart.z }];
  const rowZ0 = Math.max(gate.z, laneStart.z) + LANE_MARGIN;
  const trees = [];
  for (let i = 0; i < TREE_ROWS; i++) {
    for (let j = 0; j < TREE_COLS; j++) {
      trees.push({
        x: orchard.x + (j - (TREE_COLS - 1) / 2) * TREE_GAP.x + (rng() - 0.5) * 0.8,
        z: rowZ0 + i * TREE_GAP.z + (rng() - 0.5) * 0.8,
        s: TREE_SCALE[0] + rng() * (TREE_SCALE[1] - TREE_SCALE[0]),
        r: rng() * Math.PI * 2,
      });
    }
  }
  // La haie : le long du bord ouest (sous le chemin) et du bord sud du verger, juste en dedans.
  const hedge = [];
  const bush = (x, z) => hedge.push({ x: x + (rng() - 0.5) * 0.3, z: z + (rng() - 0.5) * 0.3, s: 0.75 + rng() * 0.3, r: rng() * Math.PI * 2 });
  const west = orchard.x - orchard.hw + 0.7;
  const south = orchard.z + orchard.hd - 0.7;
  for (let z = rowZ0 - 1; z < south; z += HEDGE_STEP) bush(west, z);
  for (let x = west; x < orchard.x + orchard.hw - 0.7; x += HEDGE_STEP) bush(x, south);
  // Le potager : des planches côte à côte, l'épouvantail au bout, le tas (foin du bétail, ou bûches) dans le coin.
  const beds = [];
  const span = BED.count * BED.w + (BED.count - 1) * BED.gap;
  const CROPS = ['cabbage', 'carrot', 'tomato'];
  for (let k = 0; k < BED.count; k++) {
    beds.push({ x: garden.x - span / 2 + BED.w / 2 + k * (BED.w + BED.gap), z: garden.z - 1.5, hw: BED.w / 2, hd: BED.d / 2, crop: CROPS[k % CROPS.length] });
  }
  const isLivestock = anyAvailable(profile, LIVESTOCK_IDS);
  const props = {
    scarecrow: { x: garden.x + 0.2, z: garden.z + 2.6, rot: 0.5 },
    stack: { kind: isLivestock ? 'bales' : 'logs', x: garden.x - 2.4, z: garden.z + 5.6, rot: 0.15 },
    ladder: { x: trees[1].x + 0.5, z: trees[1].z + 0.25, rot: -1.2 },
    crates: { x: trees[4].x + 1.3, z: trees[4].z - 0.9, rot: 0.4 },
    barrow: { x: garden.x + 3.4, z: garden.z + 1.4, rot: 2.2 },
  };
  lanes.push({ x0: garden.x + garden.hw - 0.5, z0: garden.z - 1, x1: -YARD_RADIUS, z1: -1.4 });
  const colliders = [
    ...trees.map((p) => ({ x: p.x, z: p.z, hw: TREE_TRUNK, hd: TREE_TRUNK, small: true })),
    ...beds.map((b) => ({ x: b.x, z: b.z, hw: b.hw, hd: b.hd, small: true })),
    { x: props.stack.x, z: props.stack.z, hw: 1.3, hd: 0.8, small: true },
    { x: props.scarecrow.x, z: props.scarecrow.z, hw: 0.25, hd: 0.25, small: true },
    { x: props.crates.x, z: props.crates.z, hw: 0.6, hd: 0.5, small: true },
  ];
  return { trees, hedge, lanes, beds, props, colliders };
}

/** Le segment a → b touche-t-il le rectangle f (agrandi de margin) ? */
function crosses(a, b, f, margin) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
  for (let i = 0; i <= steps; i++) {
    const k = i / Math.max(1, steps);
    const x = a.x + (b.x - a.x) * k;
    const z = a.z + (b.z - a.z) * k;
    if (Math.abs(x - f.x) < f.hw + margin && Math.abs(z - f.z) < f.hd + margin) return true;
  }
  return false;
}

// Écart entre le sentier et les barrières qu'il longe (m).
const PEN_BYPASS = 2;

/**
 * Le chemin de terre d'une porte (le poulailler offert, loin au sud-est) jusqu'à la cour : droit vers le centre, ou
 * par le coin d'un bâtiment quand il y en a un sur la route. footprints : les rectangles des bâtiments { x, z, hw, hd }.
 * Renvoie des segments { x0, z0, x1, z1 } (aucun si la porte est déjà dans la cour).
 */
export function trackToYard(door, footprints = []) {
  const d = Math.hypot(door.x, door.z);
  if (d <= YARD_RADIUS) return [];
  const end = { x: (door.x * YARD_RADIUS) / d, z: (door.z * YARD_RADIUS) / d };
  const isFree = (a, b) => !footprints.some((f) => crosses(a, b, f, 0.6));
  const seg = (a, b) => ({ x0: a.x, z0: a.z, x1: b.x, z1: b.z });
  if (isFree(door, end)) return [seg(door, end)];
  // Par un coin (le plus court des détours libres) ; faute de mieux, tout droit.
  let best = null;
  for (const f of footprints) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const via = { x: f.x + sx * (f.hw + DETOUR), z: f.z + sz * (f.hd + DETOUR) };
        if (!isFree(door, via) || !isFree(via, end)) continue;
        const len = Math.hypot(via.x - door.x, via.z - door.z) + Math.hypot(end.x - via.x, end.z - via.z);
        if (!best || len < best.len) best = { via, len };
      }
    }
  }
  return best ? [seg(door, best.via), seg(best.via, end)] : [seg(door, end)];
}

/**
 * Le sentier de la porte d'un enclos ouvert au sud (la bergerie) : le long d'un de ses côtés, puis droit vers la cour ;
 * jamais à travers ses barrières. pen : { x, z, hw, hd } ; obstacles : les autres rectangles. Le premier segment part de
 * la porte (isOpen : il se perd dans l'herbe). Aucun côté libre : le chemin direct, comme trackToYard.
 */
export function trackAroundPen(door, pen, obstacles = []) {
  const seg = (a, b, isOpen = false) => ({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, isOpen });
  for (const s of door.x > 0 ? [-1, 1] : [1, -1]) {
    const x = pen.x + s * (pen.hw + PEN_BYPASS);
    const low = { x, z: door.z - PEN_BYPASS };
    const high = { x, z: pen.z - pen.hd - PEN_BYPASS };
    const d = Math.hypot(high.x, high.z);
    const end = d > YARD_RADIUS ? { x: (high.x * YARD_RADIUS) / d, z: (high.z * YARD_RADIUS) / d } : high;
    const legs = [[door, low], [low, high], [high, end]];
    if (!legs.some(([a, b]) => obstacles.some((f) => crosses(a, b, f, 0.6)))) return legs.map(([a, b], i) => seg(a, b, i === 0));
  }
  return trackToYard(door, [...obstacles, pen]);
}

/**
 * Tout le décor du lieu pour World.build : { west (le plan de l'ouest ou null), doors (les portes qui méritent un
 * chemin de terre : celle du poulailler) }.
 */
export function farmDecor(profile, placeId) {
  const coops = (profile.structures ?? []).filter((s) => s.type === 'coop' && s.place === placeId);
  return { west: westDecor(profile, placeId), doors: placeId === profile.home ? coops.map(doorOf) : [] };
}
