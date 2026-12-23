// Le join-up (logique pure, pas de three.js) : sans rien, il marche les naseaux à ton épaule, s'arrête en même temps que toi
// et se remet à ta hauteur. Sa place (env.spot) : groundworkFollow.js. Le reste de ses mouvements : groundworkMove.js.
import { wrapAngle } from './groundworkCircle.js';
import { goAround } from './groundworkFollow.js';
import { PACE, pace, spin, stopLength } from './groundworkGait.js';
import { leadAim } from './leading.js';

export const JOIN = {
  stop: 0.15, // (m/s) tu marches moins vite que ça : tu es arrêtée
  halted: 0.25, // (m/s) lui, presque arrêté : il s'est arrêté avec toi
  walking: 0.6, // (m/s) vous marchez vraiment ensemble
  pause: 0.45, // (s) il s'arrête d'abord, puis il se remet à ta hauteur
  off: 0.6, // (m) plus loin de sa place que ça, il s'y remet ; à moins de here, il y est
  here: 0.32,
  fixMax: 5, // (s) il n'y arrive pas (une barrière…) : il reste là
  last: 1, // (m/s) ses derniers pas, en avant ; en reculant : back
  back: 0.52,
  behind: 0.75, // (cosinus) sa place est bien derrière lui : il recule
  room: 0.97, // (m, taille 1) il passe au moins à cette distance de toi
  nose: { room: 0.45, side: 0.5, ease: 1.2 }, // (m) ses naseaux s'arrêtent là, si tu es dans ce couloir devant lui ; (1/s)
  bigTurn: 2.1, // (rad) à partir de là, il peut se tourner par l'autre côté
  sweep: 0.4, // (rad) la largeur de sa tête, et un peu d'air
};

/** Tu es juste devant ses naseaux : la vitesse qu'il peut garder sans te toucher, même si tu t'arrêtes net (m/s). */
function speedBehindYou(m, { leader, nose, stride }) {
  const s = Math.sin(m.heading);
  const c = Math.cos(m.heading);
  const dx = leader.x - m.x;
  const dz = leader.z - m.z;
  const ahead = dx * s + dz * c;
  if (ahead < 0 || Math.abs(dx * c - dz * s) > JOIN.nose.side) return Infinity;
  const room = ahead - nose - JOIN.nose.room - stopLength(m.speed, stride);
  return Math.max(0, leader.speed * Math.cos(leader.heading - m.heading) + room * JOIN.nose.ease);
}

/**
 * De combien il se tourne (rad), sans que sa tête te balaie. Tu es sur le chemin ? Un grand demi-tour passe de l'autre
 * côté ; sinon il s'arrête juste avant toi et te regarde, le temps que l'un de vous deux avance.
 */
function turnClear(m, turn, { leader, nose }) {
  const dx = leader.x - m.x;
  const dz = leader.z - m.z;
  if (Math.hypot(dx, dz) > nose + JOIN.nose.room) return turn;
  const to = wrapAngle(Math.atan2(dx, dz) - m.heading);
  if (to * turn <= 0 || Math.abs(to) > Math.abs(turn)) return turn;
  if (Math.abs(turn) > JOIN.bigTurn) return turn - Math.sign(turn) * 2 * Math.PI;
  return Math.sign(turn) * Math.max(0, Math.abs(to) - JOIN.sweep);
}

/** Tu marches : il te suit à ton pas, et passe à côté de toi si tu es sur son chemin. */
function walkWithYou(m, env, dt) {
  const L = env.leader;
  Object.assign(m.follow, { stood: 0, fixT: 0 });
  const aim = leadAim(m, env.spot, { x: Math.sin(L.heading), z: Math.cos(L.heading) }, L.speed, PACE.trot * env.stride);
  const to = goAround(m, aim, L, JOIN.room * env.scale);
  pace(m, Math.min(aim.speed, speedBehindYou(m, env)), env.stride, dt);
  spin(m, turnClear(m, wrapAngle(Math.atan2(to.x - m.x, to.z - m.z) - m.heading), env) * 2.6, dt);
  if (L.speed > JOIN.walking && m.speed > JOIN.walking * 0.8) m.follow.moving = true;
}

/** Un ou deux pas pour se remettre à ta hauteur : en reculant s'il est trop loin devant, ou si tu es sur son chemin. */
function fixPlace(m, env, dt) {
  const L = env.leader;
  const dx = env.spot.x - m.x;
  const dz = env.spot.z - m.z;
  const gap = Math.hypot(dx, dz);
  const along = dx * Math.sin(m.heading) + dz * Math.cos(m.heading);
  if (-along > gap * JOIN.behind) {
    pace(m, -Math.min(JOIN.back * env.stride, 0.12 + gap), env.stride, dt);
    spin(m, wrapAngle(L.heading - m.heading), dt);
    return;
  }
  const to = goAround(m, env.spot, L, JOIN.room * env.scale);
  const turn = wrapAngle(Math.atan2(to.x - m.x, to.z - m.z) - m.heading);
  const clear = turnClear(m, turn, env);
  const isBlocked = Math.abs(clear) < Math.abs(turn);
  const speed = isBlocked ? -JOIN.back * env.stride : Math.min(JOIN.last * env.stride, 0.15 + gap * 0.9, speedBehindYou(m, env));
  pace(m, speed, env.stride, dt);
  spin(m, clear * 2.6, dt);
}

/** Tu t'arrêtes : il s'arrête aussitôt, puis il se remet à ta hauteur et regarde où tu regardes. */
function stopWithYou(m, env, dt, out) {
  const f = m.follow;
  if (f.moving && Math.abs(m.speed) < JOIN.halted) {
    f.moving = false;
    f.stops += 1;
    out.push({ type: 'stoppedWith' });
  }
  if (!f.fixT && m.speed === 0) f.stood += dt;
  const gap = Math.hypot(env.spot.x - m.x, env.spot.z - m.z);
  const isOff = f.fixT ? gap > JOIN.here && f.fixT < JOIN.fixMax : f.stood > JOIN.pause && gap > JOIN.off;
  if (isOff) {
    f.fixT += dt;
    fixPlace(m, env, dt);
    return;
  }
  if (f.fixT) Object.assign(f, { stood: f.fixT < JOIN.fixMax ? 0 : -Infinity, fixT: 0 });
  pace(m, 0, env.stride, dt);
  spin(m, turnClear(m, wrapAngle(env.leader.heading - m.heading), env) * 1.8, dt);
}

/** Une image de join-up. m.follow : { dist (m), stops, moving, stood (s), fixT (s) } ; un arrêt ensemble : 'stoppedWith'. */
export function stepJoin(m, env, dt, out) {
  m.follow ??= { dist: 0, stops: 0, moving: false, stood: 0, fixT: 0 };
  m.follow.dist += Math.max(0, m.speed) * dt;
  if (env.leader.speed < JOIN.stop) stopWithYou(m, env, dt, out);
  else walkWithYou(m, env, dt);
}
