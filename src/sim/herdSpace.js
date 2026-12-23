// La place de chacun dans le troupeau (logique pure, tests/herdSpace.test.js) : un animal est une capsule (son axe, de la
// croupe au poitrail, et sa demi-largeur), pas un rond. Deux chevaux peuvent brouter côte à côte sans se traverser, et
// celui qui marche contourne ceux qu'il a devant lui.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Le point de l'axe de b (demi-longueur hb, cap) le plus proche de (x, z). */
function nearestOnAxis(x, z, b, out) {
  const s = Math.sin(b.heading);
  const c = Math.cos(b.heading);
  const t = clamp((x - b.x) * s + (z - b.z) * c, -b.half, b.half);
  out.x = b.x + s * t;
  out.z = b.z + c * t;
  return out;
}

const _p = {};
const _q = {};
const ENDS = [-1, 0, 1];

/**
 * Écart entre deux capsules { x, z, heading, half, r } : { gap (m, négatif : elles se traversent), nx, nz (direction pour
 * que a s'écarte de b) }.
 */
export function bodyGap(a, b, out = {}) {
  let best = Infinity;
  const test = (from, to, sign) => {
    const s = Math.sin(from.heading);
    const c = Math.cos(from.heading);
    for (const e of ENDS) {
      _p.x = from.x + s * from.half * e;
      _p.z = from.z + c * from.half * e;
      nearestOnAxis(_p.x, _p.z, to, _q);
      const dx = (_p.x - _q.x) * sign;
      const dz = (_p.z - _q.z) * sign;
      const d = Math.hypot(dx, dz);
      if (d >= best) continue;
      best = d;
      out.nx = dx;
      out.nz = dz;
    }
  };
  test(a, b, 1);
  test(b, a, -1);
  if (best < 1e-3) {
    // (l'un sur l'autre : ils s'écartent de côté)
    out.nx = Math.cos(a.heading);
    out.nz = -Math.sin(a.heading);
  } else {
    out.nx /= best;
    out.nz /= best;
  }
  // (croisés : les axes se coupent entre leurs bouts, l'écart mesuré aux bouts est trop grand de peu)
  out.gap = best - a.r - b.r;
  return out;
}

export const AVOID = { ahead: 2.6, side: 1.1, turn: 1.3, slow: 0.3 };

/**
 * Contourner celui qui est devant : rx, rz : où il est par rapport au marcheur (vers l'avant z, vers sa gauche x), room :
 * la place à garder (rayons). Renvoie { turn (rad ajoutés au cap voulu), slow (part de la vitesse gardée) }.
 */
export function avoidAhead(rx, rz, room, out = {}) {
  out.turn = 0;
  out.slow = 1;
  const reach = AVOID.ahead + room;
  if (rz <= 0 || rz > reach || Math.abs(rx) > room) return out;
  const near = 1 - rz / reach;
  const centre = 1 - Math.abs(rx) / room;
  out.turn = -(rx >= 0 ? 1 : -1) * AVOID.turn * near * (0.4 + 0.6 * centre);
  if (rz < room * 1.4) out.slow = 1 - (1 - AVOID.slow) * centre;
  return out;
}

/** Place du n-ième client d'une mangeoire (m, de côté) : 0, à droite, à gauche, plus loin à droite… */
export const feederSpot = (n, width = 1.35) => Math.ceil(n / 2) * (n % 2 ? 1 : -1) * width || 0;
