// Le cheval travaillé à pied, vu d'en haut (logique pure, pas de three.js) : il tourne autour de toi, change de main par un
// vrai demi-tour vers toi, vient à toi, recule, cède les hanches, ou te suit sans longe. Le jeu (src/game/Groundwork.js) lui
// donne tes ordres, le cercle possible (groundworkCircle.js) et recopie sa place, son cap et sa vitesse sur le vrai cheval.
import { CIRCLE, circleTurn, onCircle, wrapAngle } from './groundworkCircle.js';
import { leadAim, slotPoint } from './leading.js';

export const GAITS = ['halt', 'walk', 'trot', 'canter'];
/** Vitesse de chaque allure (m/s pour une foulée de 1) : bien au milieu de ses clips, jamais au bord de la suivante. */
export const PACE = { halt: 0, walk: 1.35, trot: 2.75, canter: 4.35 };
const GAIT_FROM = { walk: 0.12, trot: 2, canter: 3.7 };
export const MOVE = {
  up: 1.5, // (m/s²) il accélère, il ralentit : en douceur
  down: 1.9,
  ease: 2.4, // (1/s) la fin d'une transition s'arrondit
  turnEase: 7, // (1/s) sa rotation ne part pas d'un coup
  turnStill: 1.25, // (rad/s) au plus, sur place
  turnMove: 1.6,
  drift: 0.7, // (m/s) le cercle grandit ou rétrécit
  inward: 1.3, // (rad/s) le demi-tour vers toi
  faceTime: 0.45, // (s) il te regarde, au milieu du demi-tour
  faceNear: 0.3, // (rad) il est face à toi
  stopGap: 0.45, // (m) entre ses naseaux et toi quand il est venu
  tooNear: 0.14, // (m) plus près que ça, il te laisse la place : un petit pas en arrière
  giveWay: 0.4, // (m/s)
  again: 1.4, // (m) tu t'éloignes : il revient vers toi
  backDist: 1.45, // (m) trois pas en arrière
  backPace: 0.52,
  hipAngle: 1.2, // (rad) les hanches s'écartent
  hipTime: 3.2, // (s) un pied après l'autre
  fore: 0.5, // (m, taille 1) ses antérieurs, devant son milieu : le pivot des hanches
  off: 0.72, // (m, taille 1) il ne te marche pas dessus
};
const FAR_ROPE = 1; // (m) au bout de la corde, il presse le pas pour te suivre
const HURRY = 1.25;
const still = (m) => Math.abs(m.speed) < 0.03;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** L'allure d'une vitesse (stride : m/s pour une foulée de 1). */
export function gaitOf(speed, stride = 1) {
  const u = Math.abs(speed) / stride;
  if (u < GAIT_FROM.walk) return 'halt';
  if (u < GAIT_FROM.trot) return 'walk';
  return u < GAIT_FROM.canter ? 'trot' : 'canter';
}

/** Un cheval qui commence, là où il est. dir : 1 à main gauche (il part de ta droite), -1 à main droite. */
export function newMove({ x, z, heading, speed = 0, dir = 1, r = 4 }) {
  return { x, z, heading, speed, turn: 0, mode: 'near', gait: 'halt', dir, r, phase: '', t: 0, arc: 0, hipSide: 1, rest: null, follow: null, resume: 'walk' };
}

/** Sa vitesse va vers want, sans à-coup. */
function pace(m, want, stride, dt) {
  const a = clamp((want - m.speed) * MOVE.ease, -MOVE.down * stride, MOVE.up * stride);
  m.speed += a * dt;
  if (want === 0 && Math.abs(m.speed) < 0.06) m.speed = 0;
}

function spin(m, want, dt) {
  const max = still(m) ? MOVE.turnStill : MOVE.turnMove;
  m.turn += (clamp(want, -max, max) - m.turn) * Math.min(1, dt * MOVE.turnEase);
  if (Math.abs(m.turn) < 0.004 && Math.abs(want) < 0.004) m.turn = 0;
}

const toYou = (m, at) => Math.atan2(at.x - m.x, at.z - m.z);
const gapTo = (m, env) => Math.hypot(env.at.x - m.x, env.at.z - m.z) - env.nose - MOVE.stopGap;
/** Face à toi, il tourne d'abord sur place : il ne te marche pas dessus en partant. */
const leaveShare = (m, env) => clamp((1 - Math.cos(wrapAngle(toYou(m, env.at) - m.heading))) / 1.3, 0, 1);

function stepCircle(m, env, dt, out) {
  const c = env.circle;
  const { d } = onCircle(m, c, m.dir);
  m.r += clamp(c.r - m.r, -MOVE.drift * dt, MOVE.drift * dt);
  let want = PACE[m.gait] * env.stride * (env.clear ?? 1);
  if (d < m.r - 1) want = Math.min(want, PACE.walk * env.stride) * leaveShare(m, env); // (il rejoint le cercle au pas)
  if (d > m.r + FAR_ROPE && m.gait !== 'halt') want *= HURRY;
  if (!c.ok) want = 0;
  pace(m, want, env.stride, dt);
  spin(m, m.gait === 'halt' && still(m) ? 0 : circleTurn(m, c, { dir: m.dir, r: m.r, speed: m.speed }), dt);
  if (m.gait === 'halt' && still(m) && !m.stood) {
    m.stood = true;
    out.push({ type: 'halted' });
  } else if (m.gait !== 'halt') m.stood = false;
}

/** Il ralentit au pas sur le cercle, puis tourne vers toi. Vrai quand il te fait face. */
function turnIn(m, env, dt) {
  const s = env.stride;
  if (m.phase === 'slow') {
    pace(m, PACE.walk * 0.85 * s, s, dt);
    spin(m, circleTurn(m, env.circle, { dir: m.dir, r: m.r, speed: m.speed }), dt);
    if (m.speed <= PACE.walk * 1.1 * s) m.phase = 'in';
    return false;
  }
  const off = wrapAngle(toYou(m, env.at) - m.heading);
  pace(m, PACE.walk * 0.7 * s, s, dt);
  spin(m, Math.abs(off) > 1 ? Math.sign(off) * MOVE.inward : off * 2.2, dt);
  return Math.abs(off) < MOVE.faceNear;
}

function stepChange(m, env, dt, out) {
  const s = env.stride;
  if (m.phase === 'slow' || m.phase === 'in') {
    if (!turnIn(m, env, dt)) return;
    m.phase = 'face';
    m.t = 0;
    out.push({ type: 'facing' });
    return;
  }
  if (m.phase === 'face') {
    m.t += dt;
    pace(m, PACE.walk * 0.3 * s, s, dt);
    spin(m, wrapAngle(toYou(m, env.at) - m.heading) * 2.2, dt);
    if (m.t < MOVE.faceTime) return;
    m.dir = -m.dir;
    m.phase = 'out';
    out.push({ type: 'turned' });
    return;
  }
  pace(m, PACE.walk * s * Math.max(0.25, leaveShare(m, env)), s, dt);
  spin(m, circleTurn(m, env.circle, { dir: m.dir, r: m.r, speed: m.speed }), dt);
  const c = onCircle(m, env.circle, m.dir);
  if (Math.cos(wrapAngle(c.tangent - m.heading)) < 0.4) return;
  m.mode = 'circle';
  m.gait = m.resume;
  out.push({ type: 'changed' });
}

function stepCome(m, env, dt, out) {
  const gap = gapTo(m, env);
  if (m.phase !== 'walk') {
    if (turnIn(m, env, dt) || gap < 0.1) m.phase = 'walk';
    return;
  }
  const s = env.stride;
  pace(m, gap < 0.05 ? 0 : Math.min(PACE.walk * s, 0.25 + gap * 1.1), s, dt);
  spin(m, wrapAngle(toYou(m, env.at) - m.heading) * 2.2, dt);
  if (gap >= 0.05 || !still(m)) return;
  rest(m, env);
  out.push({ type: 'came' });
}

/** Il attend devant toi (rest : où tu étais à ce moment-là). */
function rest(m, env) {
  m.mode = 'near';
  m.gait = 'halt';
  m.rest = { x: env.at.x, z: env.at.z };
}

/** Devant toi : immobile ; si tu bouges, il te suit des yeux, puis il revient vers toi. */
function stepNear(m, env, dt) {
  m.rest ??= { x: env.at.x, z: env.at.z };
  const moved = Math.hypot(env.at.x - m.rest.x, env.at.z - m.rest.z);
  const off = wrapAngle(toYou(m, env.at) - m.heading);
  // (nez à nez, trop près : il recule d'un pas)
  const gap = gapTo(m, env);
  m.isYielding = Math.abs(off) < 0.7 && gap < (m.isYielding ? 0 : -MOVE.tooNear);
  pace(m, m.isYielding ? -MOVE.giveWay * env.stride : 0, env.stride, dt);
  m.look = moved > 0.5 && Math.abs(off) > (m.look ? 0.12 : 0.5);
  spin(m, m.look ? off * 2 : 0, dt);
  if (moved < MOVE.again || gap < MOVE.again) return;
  m.mode = 'come';
  m.phase = 'in';
}

function stepBack(m, env, dt, out) {
  m.t += dt;
  const s = env.stride;
  const left = MOVE.backDist * env.scale - m.done;
  const want = left > 0.02 ? -Math.min(MOVE.backPace * s, 0.12 + left) : 0;
  pace(m, m.t < 0.25 ? 0 : want, s, dt);
  spin(m, 0, dt);
  m.done += Math.max(0, -m.speed) * dt;
  if (left > 0.02 || !still(m)) return;
  rest(m, env);
  out.push({ type: 'backed' });
}

/** Les hanches tournent autour des antérieurs, qui restent presque en place. */
function stepHips(m, env, dt, out) {
  pace(m, 0, env.stride, dt);
  const k0 = Math.min(1, m.t / MOVE.hipTime);
  m.t += dt;
  const k = Math.min(1, m.t / MOVE.hipTime);
  const smooth = (x) => x * x * (3 - 2 * x);
  const turn = m.hipSide * MOVE.hipAngle * (smooth(k) - smooth(k0));
  const f = MOVE.fore * env.scale;
  const fx = m.x + Math.sin(m.heading) * f;
  const fz = m.z + Math.cos(m.heading) * f;
  m.heading += turn;
  m.x = fx - Math.sin(m.heading) * f;
  m.z = fz - Math.cos(m.heading) * f;
  m.turn = 0;
  if (k < 1) return;
  out.push({ type: 'yielded', side: m.hipSide });
  m.hipSide = -m.hipSide;
  rest(m, env);
}

/** Le join-up : il marche à ton épaule sans rien, s'arrête et tourne avec toi (la place d'un cheval mené, leading.js). */
function stepJoin(m, env, dt, out) {
  const L = env.leader;
  const spot = slotPoint(L, { side: 1, mounted: false, rank: 0 }, env.size);
  const fwd = { x: Math.sin(L.heading), z: Math.cos(L.heading) };
  const aim = leadAim(m, spot, fwd, L.speed, PACE.trot * env.stride);
  const go = aim.speed > 0.05;
  pace(m, aim.speed, env.stride, dt);
  const want = go ? Math.atan2(aim.x - m.x, aim.z - m.z) : L.heading;
  spin(m, wrapAngle(want - m.heading) * (go ? 2.6 : 1.8), dt);
  const f = (m.follow ??= { dist: 0, stops: 0, moving: false });
  f.dist += Math.max(0, m.speed) * dt;
  if (L.speed > 0.6 && m.speed > 0.5) f.moving = true;
  if (f.moving && L.speed < 0.1 && still(m)) {
    f.moving = false;
    f.stops += 1;
    out.push({ type: 'stoppedWith' });
  }
}

/** Il ne te marche jamais dessus : son corps s'écarte de toi. */
function keepOff(m, env) {
  const s = Math.sin(m.heading);
  const c = Math.cos(m.heading);
  const half = MOVE.off * env.scale;
  const t = clamp((env.at.x - m.x) * s + (env.at.z - m.z) * c, -half, half);
  const dx = m.x + s * t - env.at.x;
  const dz = m.z + c * t - env.at.z;
  const d = Math.hypot(dx, dz);
  const need = MOVE.off * env.scale + 0.1;
  if (d >= need || d < 1e-4) return;
  m.x += (dx / d) * (need - d) * 0.2;
  m.z += (dz / d) * (need - d) * 0.2;
}

const STEPS = { circle: stepCircle, change: stepChange, come: stepCome, near: stepNear, back: stepBack, hips: stepHips, join: stepJoin };

/**
 * Une image. env : { at (toi), circle ({ x, z, r, ok }), scale, stride (vitesse d'une foulée de 1), nose (m, de son milieu
 * à ses naseaux), clear (0 à 1 : la voie est libre devant lui), leader et size (join-up, comme leading.js) }.
 * m.arc : le chemin fait autour de toi pendant cette image (rad). Renvoie ce qui vient d'arriver ([{ type }]).
 */
export function stepMove(m, env, dt) {
  const out = [];
  const before = Math.atan2(m.x - env.circle.x, m.z - env.circle.z);
  STEPS[m.mode](m, env, dt, out);
  m.heading += m.turn * dt;
  m.x += Math.sin(m.heading) * m.speed * dt;
  m.z += Math.cos(m.heading) * m.speed * dt;
  keepOff(m, env);
  const after = Math.atan2(m.x - env.circle.x, m.z - env.circle.z);
  m.arc = m.mode === 'circle' ? wrapAngle(after - before) * m.dir : 0;
  return out;
}

const goCircle = (m, gait) => {
  m.mode = 'circle';
  m.gait = gait;
  m.stood = false;
};
const start = (m, mode, phase = '') => Object.assign(m, { mode, phase, t: 0, done: 0, follow: null });
const step = (m, by) => GAITS[clamp(GAITS.indexOf(m.gait) + by, 0, GAITS.length - 1)];

const ORDERS = {
  faster: (m) => goCircle(m, m.mode === 'circle' ? step(m, 1) : 'walk'),
  slower: (m) => { if (m.mode === 'circle') m.gait = step(m, -1); },
  change: (m) => {
    m.resume = m.gait === 'halt' ? 'walk' : m.gait;
    start(m, 'change', 'slow');
  },
  come: (m) => start(m, 'come', 'slow'),
  back: (m) => start(m, 'back'),
  hips: (m) => start(m, 'hips'),
  join: (m) => start(m, 'join'),
};
/** Quels ordres il comprend, là où il en est. */
const FROM = {
  circle: ['faster', 'slower', 'change', 'come'],
  near: ['faster', 'back', 'hips', 'join'],
  join: ['faster', 'come'],
  come: ['faster'],
};

export const canOrder = (m, cmd) => !!FROM[m.mode]?.includes(cmd) && !(cmd === 'slower' && m.gait === 'halt') && !(cmd === 'faster' && m.gait === 'canter');

/** Il obéit à l'ordre (faux : pas maintenant, il est en plein demi-tour). */
export function order(m, cmd) {
  if (!canOrder(m, cmd)) return false;
  ORDERS[cmd](m);
  return true;
}

/** « Fini » : d'où qu'il soit, il rejoint ton épaule. */
export const sendBeside = (m) => start(m, 'join');

/** Plus près de toi que cela (m), le cercle n'est pas encore rejoint : rien à mesurer. */
export const isOnCircle = (m, circle) => m.mode === 'circle' && Math.abs(onCircle(m, circle, m.dir).d - m.r) < 0.6 && m.r > CIRCLE.min - 0.3;
