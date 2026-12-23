// 🐮 Le petit troupeau de veaux dans la carrière : ils broutent, se regroupent, s'écartent du cheval qui arrive, longent
// la barrière, s'essoufflent et ralentissent. Un veau attrapé s'arrête, se tourne vers le cheval et le suit au bout de la
// corde ; au parc, il rentre tout seul. Logique pure (tests/calves.test.js) ; le jeu : src/game/western/LassoSession.js.
// Repère : la carrière, centre en 0. Un veau : { id, x, z, heading, speed, nerve, breath, mode }.

import { lerp, wrapAngle } from './western.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export const CALF = {
  calm: 0.55, // (m/s : il se promène)
  flight: [3.2, 7], // (m : distance où il s'écarte du cheval, calme ou inquiet)
  rush: 0.35, // (m de plus par m/s du cheval)
  turn: 2.8, // (rad/s)
  push: 5, // (m/s²)
  brake: 6,
  tire: 0.13, // (souffle perdu par seconde de course)
  rest: 0.16,
  winded: 0.52, // (part de sa vitesse quand il est essoufflé)
  apart: 1.7, // (m entre deux veaux)
  together: 3, // (m : plus loin du groupe, il le rejoint)
  wall: 2.6, // (m : il sent la barrière)
  corner: 4, // (m : il ne se laisse pas coincer)
  body: { half: 0.85, r: 0.95 }, // (m, cheval de taille 1 : la place du cheval, un veau ne passe jamais au travers)
};
export const LEAD = { slack: 2.6, length: 4.6, pull: 1.7, max: 5, face: 3.4 };

export const newCalf = ({ id, x, z, heading = 0, nerve = 0.5 }) => ({ id, x, z, heading, speed: 0, nerve, breath: 1, mode: 'free', idle: 0 });

/** Vitesse de pointe d'un veau : jamais plus vite que les trois quarts du galop de ce cheval. */
export const calfTopSpeed = (gallop, nerve) => Math.min(5.2, gallop * lerp(0.5, 0.74, nerve));

const flightZone = (calf, horse) => lerp(...CALF.flight, calf.nerve) + horse.speed * CALF.rush;

/** Il fuit vers la barrière : il file le long d'elle, et jamais dans un coin. axis : 'x' ou 'z' (le mur), other : l'autre. */
function alongWall(calf, box, out) {
  const inX = box.hw - Math.abs(calf.x);
  const inZ = box.hd - Math.abs(calf.z);
  const [axis, other, near, half] = inX < inZ ? ['x', 'z', inX, box.hd] : ['z', 'x', inZ, box.hw];
  const toWall = out[axis] * Math.sign(calf[axis]);
  if (near > CALF.wall || toWall <= 0) return;
  const facing = other === 'z' ? Math.cos(calf.heading) : Math.sin(calf.heading);
  const isCornered = half - Math.abs(calf[other]) < CALF.corner;
  const way = isCornered ? -Math.sign(calf[other]) : Math.sign(out[other] + facing) || 1;
  const kept = near / CALF.wall;
  out[axis] *= kept;
  out[other] = isCornered ? way * Math.max(toWall, Math.abs(out[other])) : out[other] + way * toWall * (1 - kept);
}

/** Pousse vers l'intérieur près de la barrière et autour du parc. box : { hw, hd, keep : [{ x, z, r }] }. */
function wallPush(calf, box, out) {
  const inX = box.hw - Math.abs(calf.x);
  const inZ = box.hd - Math.abs(calf.z);
  if (inX < CALF.wall) out.x -= Math.sign(calf.x) * (1 - inX / CALF.wall) * 2.2;
  if (inZ < CALF.wall) out.z -= Math.sign(calf.z) * (1 - inZ / CALF.wall) * 2.2;
  for (const k of box.keep ?? []) {
    const dx = calf.x - k.x;
    const dz = calf.z - k.z;
    const d = Math.hypot(dx, dz) || 1;
    const near = 1 - (d - k.r) / CALF.wall;
    if (near > 0) {
      out.x += (dx / d) * near * 2.4;
      out.z += (dz / d) * near * 2.4;
    }
  }
}

/** Le troupeau : rester groupés, sans se marcher dessus. */
function herdPush(calf, herd, out) {
  const others = herd.filter((o) => o !== calf && o.mode === 'free');
  if (!others.length) return;
  const cx = others.reduce((s, o) => s + o.x, 0) / others.length - calf.x;
  const cz = others.reduce((s, o) => s + o.z, 0) / others.length - calf.z;
  const far = Math.hypot(cx, cz);
  if (far > CALF.together) {
    out.x += (cx / far) * 0.55;
    out.z += (cz / far) * 0.55;
  }
  for (const o of others) {
    const d = Math.hypot(calf.x - o.x, calf.z - o.z) || 1;
    if (d >= CALF.apart) continue;
    out.x += ((calf.x - o.x) / d) * (1 - d / CALF.apart) * 2;
    out.z += ((calf.z - o.z) / d) * (1 - d / CALF.apart) * 2;
  }
}

const turnTo = (heading, want, rate, dt) => heading + clamp(wrapAngle(want - heading), -rate * dt, rate * dt);
const speedTo = (speed, want, dt) => (want > speed ? Math.min(want, speed + CALF.push * dt) : Math.max(want, speed - CALF.brake * dt));

function step(calf, dt, box) {
  calf.x += Math.sin(calf.heading) * calf.speed * dt;
  calf.z += Math.cos(calf.heading) * calf.speed * dt;
  if (!box) return;
  calf.x = clamp(calf.x, -box.hw + 0.7, box.hw - 0.7);
  calf.z = clamp(calf.z, -box.hd + 0.7, box.hd - 0.7);
}

/** Le cheval ne traverse jamais un veau : il est repoussé de côté, et le long de la barrière s'il y est collé. */
export function besideHorse(calf, horse, box) {
  const { half, r } = CALF.body;
  const scale = horse.scale ?? 1;
  const fx = Math.sin(horse.heading ?? 0);
  const fz = Math.cos(horse.heading ?? 0);
  for (let i = 0; i < 2; i++) {
    const dx = calf.x - horse.x;
    const dz = calf.z - horse.z;
    const along = clamp(dx * fx + dz * fz, -half * scale, half * scale);
    const ox = dx - fx * along;
    const oz = dz - fz * along;
    const d = Math.hypot(ox, oz) || 0.01;
    const gap = r * scale - d;
    if (gap <= 0) return;
    calf.x += (ox / d) * gap;
    calf.z += (oz / d) * gap;
    if (!box) continue;
    const x = clamp(calf.x, -box.hw + 0.7, box.hw - 0.7);
    const z = clamp(calf.z, -box.hd + 0.7, box.hd - 0.7);
    // (contre la barrière : il glisse le long d'elle, vers la croupe)
    if (z !== calf.z) calf.x -= Math.sign(fx || 1) * gap;
    if (x !== calf.x) calf.z -= Math.sign(fz || 1) * gap;
    calf.x = clamp(calf.x, -box.hw + 0.7, box.hw - 0.7);
    calf.z = z;
  }
}

/** Un veau libre, un pas de temps. horse : { x, z, speed } ; o : { herd, box, top (m/s), rng }. Renvoie sa peur (0 à 1). */
export function freeCalf(calf, horse, dt, o) {
  const dx = calf.x - horse.x;
  const dz = calf.z - horse.z;
  const d = Math.hypot(dx, dz) || 0.01;
  const fear = clamp(1 - d / flightZone(calf, horse), 0, 1) ** 0.6;
  const go = { x: (dx / d) * fear * 1.8, z: (dz / d) * fear * 1.8 };
  alongWall(calf, o.box, go);
  wallPush(calf, o.box, go);
  herdPush(calf, o.herd, go);
  const running = fear > 0.12;
  calf.breath = clamp(calf.breath + (running && calf.speed > 1.5 ? -CALF.tire : CALF.rest) * dt, 0, 1);
  // (tranquille : il fait quelques pas, s'arrête, repart ; seul loin des autres, il les rejoint)
  calf.idle -= dt;
  if (calf.idle <= 0) {
    calf.idle = 1.5 + o.rng() * 3;
    calf.stroll = o.rng() < 0.45 ? calf.heading + (o.rng() - 0.5) * 2.4 : null;
  }
  const pull = Math.hypot(go.x, go.z);
  let want = calf.heading;
  let speed = 0;
  if (running || pull > 0.5) {
    want = Math.atan2(go.x, go.z);
    const top = o.top * lerp(CALF.winded, 1, calf.breath);
    speed = running ? lerp(1.1, top, Math.min(1, fear * 1.5)) : CALF.calm * 1.8;
  } else if (calf.stroll !== null && calf.stroll !== undefined) {
    want = calf.stroll;
    speed = CALF.calm;
  }
  // (un grand virage : il ralentit pour tourner)
  const bend = Math.abs(wrapAngle(want - calf.heading));
  calf.heading = turnTo(calf.heading, want, CALF.turn, dt);
  calf.speed = speedTo(calf.speed, speed * (1 - 0.5 * clamp(bend / Math.PI, 0, 1)), dt);
  step(calf, dt, o.box);
  besideHorse(calf, horse, o.box);
  return fear;
}

/**
 * Un veau au bout de la corde. mode 'caught' : il s'arrête et se tourne vers le cheval ; 'led' : il le suit, tiré
 * seulement quand la corde est tendue. holder : { x, z, speed }. Renvoie la tension de la corde (0 : molle, 1 : tendue).
 */
export function ropedCalf(calf, holder, dt, box) {
  const dx = holder.x - calf.x;
  const dz = holder.z - calf.z;
  const d = Math.hypot(dx, dz) || 0.01;
  const tight = clamp((d - LEAD.slack) / (LEAD.length - LEAD.slack), 0, 1);
  if (calf.mode === 'caught') {
    calf.speed = speedTo(calf.speed, 0, dt);
    // (il finit sa foulée, puis fait face)
    if (calf.speed < 1.2) calf.heading = turnTo(calf.heading, Math.atan2(dx, dz), CALF.turn, dt);
    step(calf, dt, box);
    return Math.max(tight, 0.75);
  }
  const follow = d > LEAD.slack ? Math.min(LEAD.max, holder.speed * 0.9 + (d - LEAD.slack) * LEAD.pull) : 0;
  if (follow > 0.1) calf.heading = turnTo(calf.heading, Math.atan2(dx, dz), LEAD.face, dt);
  calf.speed = speedTo(calf.speed, follow, dt);
  step(calf, dt, box);
  besideHorse(calf, holder, box);
  return tight;
}

/** Un veau libéré rentre au parc : il suit path ([{ x, z }]) au petit trot. Renvoie vrai une fois arrivé. */
export function calfGoes(calf, path, dt, speed = 1.6) {
  const goal = path[0];
  if (!goal) {
    calf.speed = speedTo(calf.speed, 0, dt);
    return calf.speed === 0;
  }
  const d = Math.hypot(goal.x - calf.x, goal.z - calf.z);
  if (d < 0.45) {
    path.shift();
    return false;
  }
  calf.heading = turnTo(calf.heading, Math.atan2(goal.x - calf.x, goal.z - calf.z), CALF.turn, dt);
  calf.speed = speedTo(calf.speed, path.length > 1 ? speed : Math.min(speed, 0.4 + d), dt);
  step(calf, dt, null);
  return false;
}
