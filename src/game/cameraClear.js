// 🎥 Garder le personnage en vue (CameraRig, src/game/Player.js). Un mur derrière lui : la caméra s'approche, puis glisse
// sur le côté, le long du mur (on voit toujours l'horizon) ; elle ne monte que si les deux côtés sont pris. (Les arbres :
// models/treeVeil.js.)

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
