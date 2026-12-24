// Avancer sans traverser un mur (logique pure, tests/bodyMove.test.js). Les murs et les clôtures sont fins : à dix images
// par seconde, un cheval au galop passait par-dessus d'un bond, et l'abreuvoir d'à côté pouvait pousser quelqu'un à
// travers. Ici, le trajet se fait par petits pas, chaque obstacle repousse du côté d'où l'on vient, et un pas qui en
// couperait un est refusé.
import { crossesRect } from './crossRect.js';

/** (m) Un petit pas : moins que la place de la plus petite bête devant un mur, rien ne se saute. */
const STEP = 0.3;
/** (m) On regarde aussi autour du trajet : un obstacle peut y pousser. */
const AROUND = 1;
/** Un coin : repoussé par un mur, puis par l'autre. */
const PASSES = 2;

const near = []; // (gardé d'un appel à l'autre : chaque bête passe par ici, à chaque image)
const at = { x: 0, z: 0 };
const next = { x: 0, z: 0 };

const isInside = (p, c) => Math.abs(p.x - c.x) < c.hw && Math.abs(p.z - c.z) < c.hd;

/** Les petits passent sous les barrières ; à cheval, on saute les obstacles. */
const isOpen = (c, { small, mounted }) => (small && (c.fence || c.jump)) || (mounted && c.jump);

/** Garde les obstacles qui sont sur le trajet from → to, ou tout près. */
function lookAround(from, to, reach, colliders, who) {
  near.length = 0;
  const x = (from.x + to.x) / 2;
  const z = (from.z + to.z) / 2;
  const rx = Math.abs(to.x - from.x) / 2 + reach;
  const rz = Math.abs(to.z - from.z) / 2 + reach;
  for (const c of colliders) {
    if (Math.abs(c.x - x) < c.hw + rx && Math.abs(c.z - z) < c.hd + rz && !isOpen(c, who)) near.push(c);
  }
}

/** Repousse next hors de c, du côté où il était (at) ; s'il était dedans, par le plus court. */
function pushOut(c, radius) {
  const dx = next.x - c.x;
  const dz = next.z - c.z;
  const ox = c.hw + radius - Math.abs(dx);
  const oz = c.hd + radius - Math.abs(dz);
  if (ox <= 0 || oz <= 0) return;
  const wasBesideX = Math.abs(at.x - c.x) >= c.hw;
  const wasBesideZ = Math.abs(at.z - c.z) >= c.hd;
  const isAlongX = wasBesideX === wasBesideZ ? ox < oz : wasBesideX;
  if (isAlongX) next.x = c.x + (Math.sign(wasBesideX ? at.x - c.x : dx) || 1) * (c.hw + radius);
  else next.z = c.z + (Math.sign(wasBesideZ ? at.z - c.z : dz) || 1) * (c.hd + radius);
}

/** Le pas at → next coupe-t-il un obstacle ? (celui où l'on est déjà pris ne compte pas : il faut pouvoir en sortir) */
const isCut = () => near.some((c) => crossesRect(at, next, c) && !isInside(at, c));

/** next : à (dx, dz) de at, hors de ce qui le touche. */
function shift(dx, dz, radius) {
  next.x = at.x + dx;
  next.z = at.z + dz;
  for (let pass = 0; pass < PASSES; pass++) for (const c of near) pushOut(c, radius);
}

/** Un petit pas de (dx, dz). */
function stepBy(dx, dz, radius) {
  shift(dx, dz, radius);
  if (isCut()) {
    // (pris entre deux obstacles trop serrés, qui le poussent l'un dans l'autre : il se faufile, ou il s'arrête)
    next.x = at.x + dx;
    next.z = at.z + dz;
    if (isCut()) return;
  }
  at.x = next.x;
  at.z = next.z;
}

/**
 * Pose pos là où il arrive vraiment. from : d'où il vient (absent : il est posé là, on le sort seulement de ce qui le
 * touche) ; radius : sa place (m) ; small, mounted : ce qu'il peut franchir.
 */
export function moveBody(pos, radius, { colliders, from = null, small = false, mounted = false }) {
  const start = from ?? pos;
  lookAround(start, pos, radius + AROUND, colliders, { small, mounted });
  if (!near.length) return;
  at.x = start.x;
  at.z = start.z;
  if (!from) {
    shift(0, 0, radius);
    pos.x = next.x;
    pos.z = next.z;
    return;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(pos.x - at.x, pos.z - at.z) / STEP));
  const [dx, dz] = [(pos.x - at.x) / steps, (pos.z - at.z) / steps];
  for (let i = 0; i < steps; i++) stepBy(dx, dz, radius);
  pos.x = at.x;
  pos.z = at.z;
}
