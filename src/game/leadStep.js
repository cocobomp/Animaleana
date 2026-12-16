// Un pas du cheval mené en main (AnimalEntity.update) : il rejoint sa place à côté de celui qui le mène (l'enfant à
// pied, ou le cheval monté), à son allure, et s'arrête quand il s'arrête, la tête dans le même sens.
import { leadAim, pullIn, slotPoint } from '../sim/leading.js';

const ALIGN_TURN = 1.6; // (rad/s) arrêté, il se remet dans le sens de la marche
const KEEP_UP = 1.25; // il peut aller un quart plus vite que celui qui le mène, pour rattraper sa place
const BODY_R = 0.36; // (m) demi-largeur et longueur d'un cheval moyen, si son allure n'est pas connue
const BODY_LEN = 1.5;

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

/** Règle la cible et la vitesse voulue du cheval mené (e.target, e.targetSpeed) ; dt : pour le réalignement. */
export function leadStep(e, ctx, dt) {
  const pl = ctx.game.player;
  const L = leaderOf(pl);
  const spot = slotPoint(L, e.leadSlot, e.leadSize, L.size ?? e.leadSize);
  const fwd = { x: Math.sin(L.heading), z: Math.cos(L.heading) };
  const held = pullIn(e.position, spot);
  e.position.x = held.x;
  e.position.z = held.z;
  const aim = leadAim(e.position, spot, fwd, L.speed, Math.max(e.sp.runSpeed, L.speed * KEEP_UP));
  e.target.set(aim.x, 0, aim.z);
  e.targetSpeed = aim.speed;
  if (aim.speed > 0) return;
  let diff = L.heading - e.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  e.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * ALIGN_TURN);
}
