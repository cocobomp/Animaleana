// 🎥 Garder le personnage en vue (CameraRig, src/game/Player.js). Un mur derrière lui : la caméra s'approche, puis glisse
// sur le côté, le long du mur (on voit toujours l'horizon) ; elle ne monte que si les deux côtés sont pris. Une grande
// bête arrêtée devant l'objectif : elle se décale juste assez pour voir à côté. (Les arbres : models/treeVeil.js.)

import * as THREE from 'three';

// (m) Jusqu'où elle s'approche avant de passer sur le côté, et ce qu'elle garde devant le mur.
const NEAR = 2.6;
const SKIN = 0.25;
// (rad) Au plus sur le côté (elle est sur le pas d'une porte) ; au plus en hauteur (55° : au-delà, on ne voit que le sol).
const ASIDE = 1.75;
const HIGH = 0.96;
const STEP = { away: 0.35, turn: 0.06, up: 0.1 };
const HALVINGS = 3;
const MIN_GAIN = 0.05;

/** Hauteur (m) d'une construction posée dans le monde : la caméra passe au-dessus d'une niche, pas au travers d'une grange. */
export const topOf = (root) => new THREE.Box3().setFromObject(root).max.y - root.position.y;

/** Jusqu'où (m, au plus wanted) la caméra recule dans une direction ; isInside(away) : un mur à away m du personnage ? */
export function roomBack(wanted, isInside) {
  for (let d = 0; d < wanted;) {
    const next = Math.min(wanted, d + STEP.away);
    if (isInside(next)) {
      let [free, wall] = [d, next];
      for (let i = 0; i < HALVINGS; i++) {
        const middle = (free + wall) / 2;
        if (isInside(middle)) wall = middle;
        else free = middle;
      }
      return Math.max(0, free - SKIN);
    }
    d = next;
  }
  return wanted;
}

/** L'angle (rad, signé) dont elle tourne pour avoir near mètres : du côté side s'il y en a un, sinon le plus court ; 0 : aucun. */
function turnAside(near, pitch, side, isInside) {
  const isFree = (aside) => roomBack(near, (d) => isInside(pitch, aside, d)) >= near;
  const turn = (sign, most) => {
    for (let a = STEP.turn; a <= most; a += STEP.turn) if (isFree(a * sign)) return a * sign;
    return 0;
  };
  if (side) return turn(side, ASIDE) || turn(-side, ASIDE);
  const left = turn(1, ASIDE);
  return turn(-1, left || ASIDE) || left;
}

/**
 * La place de la caméra quand un mur gêne celle qu'elle veut ({ pitch, dist }) : rend { pitch, aside, dist }, aside étant
 * l'angle (rad) dont elle tourne autour du personnage. grow (m) : la place en plus que demande un cheval ; side (±1, ou
 * 0) : le côté qu'elle garde. isInside(pitch, aside, away) : y a-t-il un mur là ?
 */
export function clearSpot({ pitch, dist, grow = 0, side = 0 }, isInside) {
  const near = Math.min(dist, NEAR + grow);
  const straight = roomBack(dist, (d) => isInside(pitch, 0, d));
  let best = { pitch, aside: 0, dist: straight };
  if (straight >= near) return best;
  const aside = turnAside(near, pitch, side, isInside);
  if (aside) return { pitch, aside, dist: near };
  for (let p = pitch + STEP.up; p < HIGH + STEP.up && best.dist < near; p += STEP.up) {
    const up = Math.min(p, HIGH);
    const room = roomBack(near, (d) => isInside(up, 0, d));
    if (room > best.dist + MIN_GAIN) best = { pitch: up, aside: 0, dist: room };
  }
  return best;
}

// Les grandes bêtes, à la taille 1 : du centre au poitrail et à la croupe, de l'axe au flanc, du sol à l'encolure (m).
const BIG = { horse: { long: 1.15, wide: 0.42, high: 1.75 }, cow: { long: 1.05, wide: 0.45, high: 1.5 } };
const STILL = 0.5; // (m/s) : une bête qui passe ne fait pas tourner la caméra
// (m) Place libre autour du regard : à côté du personnage, une bête ne le cache pas ; à l'objectif, elle remplit l'écran.
const ROOM = { person: 0.05, lens: 0.5 };
// (m) Sous le regard : ses pieds ; sous l'objectif : ce qui remplit le bas de l'écran.
const UNDER = { person: 1.3, lens: 0.6 };
const DODGE = { most: 1.2, step: 0.12 };
const LOOKS = 10;

const isBigAndStill = (b) => !!BIG[b.data.species] && !b.data.following && (b.speed ?? 0) < STILL && b.root?.visible !== false;

/** La bête b est-elle entre le personnage (from, sa tête) et l'objectif, reculé de dist à l'angle yaw, pitch ? */
function crosses(b, { from, pitch, dist }, yaw) {
  const { long, wide, high } = BIG[b.data.species];
  const size = b.scale ?? 1;
  const [bx, bz] = [Math.sin(b.heading), Math.cos(b.heading)];
  for (let i = 1; i <= LOOKS; i++) {
    const k = i / LOOKS;
    const flat = dist * k * Math.cos(pitch);
    const y = from.y + dist * k * Math.sin(pitch) - UNDER.person - (UNDER.lens - UNDER.person) * k;
    if (y > b.position.y + high * size) return false; // (on voit par-dessus)
    const dx = from.x - Math.sin(yaw) * flat - b.position.x;
    const dz = from.z - Math.cos(yaw) * flat - b.position.z;
    const along = Math.max(-long * size, Math.min(long * size, dx * bx + dz * bz));
    if (Math.hypot(dx - bx * along, dz - bz * along) < wide * size + ROOM.person + (ROOM.lens - ROOM.person) * k) return true;
  }
  return false;
}

/**
 * De combien (rad) la caméra se décale pour qu'aucune grande bête arrêtée de beasts ne soit devant le personnage : le
 * moins possible, d'abord du côté side (±1) où elle est déjà ; 0 quand rien ne gêne, ou si aucun côté n'est libre.
 */
export function dodgeBeasts(beasts, view, side = 1) {
  const reach = view.dist + 2;
  const near = beasts.filter((b) => isBigAndStill(b) && Math.hypot(b.position.x - view.from.x, b.position.z - view.from.z) < reach);
  const isFree = (aside) => !near.some((b) => crosses(b, view, view.yaw + aside));
  if (!near.length || isFree(0)) return 0;
  for (let a = DODGE.step; a <= DODGE.most; a += DODGE.step) {
    if (isFree(a * side)) return a * side;
    if (isFree(-a * side)) return -a * side;
  }
  return 0;
}
