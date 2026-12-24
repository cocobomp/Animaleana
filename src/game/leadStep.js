// Un pas du cheval mené en main (AnimalEntity.update) : il rejoint sa place à côté de celui qui le mène (l'enfant à
// pied, ou le cheval monté), à son allure, et s'arrête quand il s'arrête, la tête dans le même sens.
import { crossesRect } from '../sim/crossRect.js';
import { leadAim, leadSpeed, pullIn, slotPoint } from '../sim/leading.js';
import { growTrail, nextOnTrail } from '../sim/leadTrail.js';
import { yieldTo } from '../sim/leadYield.js';

const ALIGN_TURN = 1.6; // (rad/s) arrêté, il se remet dans le sens de la marche
const KEEP_UP = 1.25; // il peut aller un quart plus vite que celui qui le mène, pour rattraper sa place
const BODY_R = 0.36; // (m) demi-largeur et longueur d'un cheval moyen, si son allure n'est pas connue
const BODY_LEN = 1.5;
const YIELD_SPEED = 0.7; // (m/s) poussé, il fait des pas : ses pieds ne glissent pas
const LOST = 8; // (m) plus loin de sa place que ça (un voyage, un obstacle sans passage) : il la rejoint d'un coup
const TUG = 1; // (m/s) la longe le tire au pas de celui qui mène, et au moins à cette vitesse
const BRUSH = 0.05; // (m) il longe un mur sans que ce mur lui barre le chemin
const NEAR = 13; // (m) les obstacles à regarder autour de lui : de quoi couvrir le chemin noté (src/sim/leadTrail.js)

/** Demi-largeur et demi-longueur d'un cheval (m, à son échelle). */
export function horseSize(e) {
  const look = e.data.look ?? {};
  const s = e.scale ?? 1;
  return { halfWidth: (look.bodyR ?? BODY_R) * (look.fluff ?? 1) * s, halfLength: ((look.bodyLen ?? BODY_LEN) * s) / 2 };
}

/** Celui qui mène : { x, z, heading, speed, size } (le cheval monté, ou l'enfant à pied). */
function leaderOf(pl) {
  const m = pl.mount;
  const p = m ? m.position : pl.position;
  return { x: p.x, z: p.z, heading: m ? m.heading : pl.heading, speed: Math.abs(pl.speed ?? 0), size: m ? horseSize(m) : null };
}

/**
 * Le cheval, au bout de sa longe : tiré vers sa place si la voie est libre (isFree), et il cède si on le pousse. Resté trop
 * loin, il la rejoint d'un coup. Renvoie true s'il a dû céder la place.
 */
function followRope(e, { spot, L, isFree, radius }, dt) {
  const p = e.position;
  let from = { x: p.x, z: p.z };
  let to = from;
  if (Math.hypot(p.x - spot.x, p.z - spot.z) > LOST) {
    from = L;
    to = spot;
  } else if (isFree) to = pullIn(p, spot, { maxStep: Math.max(L.speed, TUG) * dt });
  const horse = { x: to.x, z: to.z, heading: e.heading };
  const isPushed = yieldTo(horse, e.leadSize, L, L.size);
  p.x = horse.x;
  p.z = horse.z;
  e.heading = horse.heading;
  e.world.resolveCollisions(p, radius, { from });
  return isPushed;
}

/** Règle la cible et la vitesse voulue du cheval mené (e.target, e.targetSpeed) ; dt : pour le réalignement. */
export function leadStep(e, ctx, dt) {
  const L = leaderOf(ctx.game.player);
  const { world, position } = e;
  const radius = e.radius * 0.6;
  const settle = (point) => { // (du côté de celui qui le mène, là où un cheval tient)
    world.resolveCollisions(point, radius, { from: L });
    return point;
  };
  const around = world.colliders.filter((c) => Math.abs(position.x - c.x) < c.hw + NEAR && Math.abs(position.z - c.z) < c.hd + NEAR);
  const isBarred = (from, to) => around.some((c) => crossesRect(from, to, c, radius - BRUSH)); // (sur toute sa largeur)
  const spot = settle(slotPoint(L, e.leadSlot, e.leadSize, L.size ?? e.leadSize));
  e.leadTrail = growTrail(e.leadTrail ?? [], L, { settle, isBarred });
  const isFree = !isBarred(position, spot);
  const step = isFree ? null : nextOnTrail(e.leadTrail, position, isBarred); // (par où l'on est passé)
  e.hasClearLead = isFree || !!step;
  const isPushed = followRope(e, { spot, L, isFree, radius }, dt);
  const max = Math.max(e.sp.runSpeed, L.speed * KEEP_UP);
  const aim = step ? { x: step.x, z: step.z, speed: leadSpeed(L.speed, Math.hypot(position.x - spot.x, position.z - spot.z), max) }
    : leadAim(position, spot, { x: Math.sin(L.heading), z: Math.cos(L.heading) }, L.speed, max);
  e.target.set(aim.x, 0, aim.z);
  e.targetSpeed = isPushed ? Math.max(aim.speed, YIELD_SPEED) : aim.speed;
  if (e.targetSpeed > 0) return;
  let diff = L.heading - e.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  e.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * ALIGN_TURN);
}
