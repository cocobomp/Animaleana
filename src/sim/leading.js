// Mener un cheval en main, au licol (ou à la cordelette) : à pied (un cheval à la fois, à droite de l'enfant, l'épaule à sa hauteur),
// ou à cheval (un ou deux chevaux de plus, à côté du cheval monté). Le cheval mené suit l'allure de celui qui le
// mène et s'arrête quand il s'arrête. Logique pure (pas de three.js) : la place de chaque cheval mené, sa
// vitesse, et la forme de la longe qui pend entre la main et l'anneau du licol (src/game/Leading.js la dessine).

import { wears, unsaddle } from './gear.js';
import { isTooSmall } from './crossBreed.js';

export const LEAD = {
  maxOnFoot: 1, // à pied : un cheval en main
  maxMounted: 2, // à cheval : deux chevaux menés en plus de celui qu'on monte
  stopSpeed: 0.15, // (m/s) celui qui mène va moins vite : il est arrêté
  settle: 0.35, // (m) le cheval est à sa place : il ne bouge plus
  catchUp: 0.9, // (m/s par mètre de retard) il rattrape sa place
  lastSteps: 1.2, // (m/s) au plus, pour ses derniers pas quand on vient de s'arrêter
  sideGap: 0.55, // (m) entre l'épaule de l'enfant et le flanc du cheval
  mountGap: 0.5, // (m) entre deux chevaux côte à côte
  shoulder: 0.45, // le centre du cheval est derrière son épaule (part de sa demi-longueur)
  mountedBack: 0.35, // à cheval, les menés ont la tête au niveau de l'épaule du cheval monté
  walkCap: 1.9, // (m/s) l'enfant qui mène au pas (cheval de taille 1 ; un poney, à sa taille)
  trotCap: 3.1, // (m/s) l'enfant qui court : le cheval trotte à côté (sans partir au galop)
  minCap: 1.1, // (m/s) au plus lent, avec un tout petit poney
  ropeLen: 1.6, // (m) longueur de longe entre la main et l'anneau du licol
  ropeFloor: 0.03, // (m) la longe traîne au sol au plus bas
  maxGap: 2.5, // (m) au plus, entre le cheval et sa place : la longe le tire (elle ne s'étire pas)
};

/** Par quoi on le tient en main : 'halter' (licol ou filet), sinon 'neckRope' (sa cordelette), sinon null. */
export function leadHold(a) {
  if (wears(a, 'halter') || wears(a, 'bridle')) return 'halter';
  return wears(a, 'neckRope') ? 'neckRope' : null;
}

/** Le cheval est-il mené en main (il suit, avec un licol, un filet ou sa cordelette) ? Sans rien, il suit en liberté. */
export const isLedInHand = (a) => !!a?.following && a.species === 'horse' && leadHold(a) !== null;

/**
 * Peut-on prendre ce cheval en main ? led : nombre de chevaux déjà menés ; mounted : on est à cheval.
 * Renvoie { ok } ou { ok: false, reason: 'notHorse' | 'needHalter' | 'tooMany' | 'tooManyMounted' }.
 */
export function canLeadInHand(a, { led = 0, mounted = false } = {}) {
  if (a?.species !== 'horse') return { ok: false, reason: 'notHorse' };
  if (leadHold(a) === null) return { ok: false, reason: 'needHalter' };
  if (!mounted && led >= LEAD.maxOnFoot) return { ok: false, reason: 'tooMany' };
  if (mounted && led >= LEAD.maxMounted) return { ok: false, reason: 'tooManyMounted' };
  return { ok: true };
}

/** Place du i-ème cheval mené : side 1 à droite de celui qui mène, -1 à gauche ; mounted : à côté d'un cheval. */
export function leadSlot(i, { mounted = false } = {}) {
  const side = i % 2 === 0 ? 1 : -1;
  return { side, mounted, rank: Math.floor(i / 2) };
}

/**
 * Où doit être le centre du cheval mené. leader : { x, z, heading } (cap : avant = (sin, cos)) ;
 * size : { halfWidth, halfLength } du cheval mené ; leaderSize : celle du cheval monté (à cheval).
 */
export function slotPoint(leader, slot, size, leaderSize = size) {
  const fx = Math.sin(leader.heading);
  const fz = Math.cos(leader.heading);
  const rx = -fz; // droite = avant × haut
  const rz = fx;
  const out = slot.mounted
    ? leaderSize.halfWidth + LEAD.mountGap + size.halfWidth
    : LEAD.sideGap + size.halfWidth;
  const back = size.halfLength * LEAD.shoulder + (slot.mounted ? leaderSize.halfLength * LEAD.mountedBack : 0)
    + slot.rank * size.halfLength * 2;
  return {
    x: leader.x + rx * out * slot.side - fx * back,
    z: leader.z + rz * out * slot.side - fz * back,
  };
}

/**
 * Vitesse du cheval mené : celle de celui qui le mène, plus de quoi rattraper son retard (gap, m), jamais plus
 * que max (son galop). Arrêté : il fait ses derniers pas jusqu'à sa place, puis il s'arrête.
 */
export function leadSpeed(leaderSpeed, gap, max) {
  if (leaderSpeed < LEAD.stopSpeed) {
    if (gap < LEAD.settle) return 0;
    return Math.min(LEAD.lastSteps, gap * LEAD.catchUp);
  }
  return Math.min(max, leaderSpeed + Math.max(0, gap - LEAD.settle) * LEAD.catchUp);
}

/**
 * Vitesse de l'enfant qui mène un cheval à pied : au pas du cheval, ou au trot en courant. scale : taille du plus
 * petit cheval mené (un poney a de petites foulées : on va moins vite pour qu'il ne galope pas).
 */
export const leadCap = (running, scale = 1) => Math.max(LEAD.minCap, (running ? LEAD.trotCap : LEAD.walkCap) * scale);

/**
 * La longe : n points de la main (hand) à l'anneau du licol (ring), qui pend d'autant plus qu'elle est lâche
 * (len : sa longueur). Points { x, y, z }. Flèche d'une corde de longueur L entre deux points à d : ≈ √(3d(L−d)/8),
 * ou presque la moitié du mou quand les deux bouts sont proches. Jamais sous le sol.
 */
export function ropePoints(hand, ring, len, n) {
  const d = Math.hypot(ring.x - hand.x, ring.y - hand.y, ring.z - hand.z);
  const slack = Math.max(0, len - d);
  const sag = Math.max(Math.sqrt((3 * d * slack) / 8), slack * 0.42);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const y = hand.y + (ring.y - hand.y) * t - 4 * sag * t * (1 - t);
    pts.push({
      x: hand.x + (ring.x - hand.x) * t,
      y: i === 0 || i === n - 1 ? hand.y + (ring.y - hand.y) * t : Math.max(LEAD.ropeFloor, y),
      z: hand.z + (ring.z - hand.z) * t,
    });
  }
  return pts;
}

/** (m) on vise ce point devant le cheval quand il est en avance sur sa place (il ralentit sans faire demi-tour). */
const AIM_AHEAD = 2;

/**
 * Où viser et à quelle vitesse, pour un cheval en pos qui doit rejoindre spot, celui qui mène allant vers fwd
 * ({ x, z } unitaire) à leaderSpeed. En retard : il vise sa place et accélère. En avance : il continue tout droit
 * en ralentissant (sans demi-tour), et glisse de côté vers sa place.
 */
export function leadAim(pos, spot, fwd, leaderSpeed, max) {
  const dx = spot.x - pos.x;
  const dz = spot.z - pos.z;
  const along = dx * fwd.x + dz * fwd.z; // > 0 : sa place est devant lui
  const gap = Math.hypot(dx, dz);
  if (along >= 0 || leaderSpeed < LEAD.stopSpeed) return { x: spot.x, z: spot.z, speed: leadSpeed(leaderSpeed, gap, max) };
  const side = { x: dx - along * fwd.x, z: dz - along * fwd.z };
  return {
    x: pos.x + fwd.x * AIM_AHEAD + side.x,
    z: pos.z + fwd.z * AIM_AHEAD + side.z,
    speed: Math.max(0, leaderSpeed + along * LEAD.catchUp),
  };
}

/**
 * La longe ne s'étire pas : un cheval à plus de maxGap de sa place (images lentes, coin de barrière) y est ramené à
 * maxGap, de maxStep mètres au plus. Renvoie la nouvelle position { x, z } (la même s'il est assez près).
 */
export function pullIn(pos, spot, { maxGap = LEAD.maxGap, maxStep = Infinity } = {}) {
  const dx = pos.x - spot.x;
  const dz = pos.z - spot.z;
  const d = Math.hypot(dx, dz);
  if (d <= maxGap) return { x: pos.x, z: pos.z };
  const step = Math.min(d - maxGap, maxStep);
  return { x: pos.x - (dx / d) * step, z: pos.z - (dz / d) * step };
}

/**
 * Partie d'avant les poneys miniatures (une seule fois, src/sim/profile.js migrate) : si tous les chevaux de la ferme
 * sont des poneys miniatures, ils restent montables (legacyRide) — sinon l'enfant ne pourrait plus monter du tout.
 */
export function keepLegacyRide(animals = []) {
  const horses = animals.filter((a) => a?.species === 'horse' && !a.client && !a.guest && !a.foster);
  if (!horses.length || !horses.every(isTooSmall)) return;
  for (const a of horses) a.legacyRide = true;
}

/**
 * Anciennes parties (src/sim/profile.js, migrate) : un poney miniature rend sa selle à la sellerie (on ne le monte
 * plus, sauf legacyRide) ; la partie reprend à pied, avec un seul cheval en main (les autres restent où ils sont).
 */
export function migrateLeading(animals = []) {
  let led = 0;
  for (const a of animals) {
    if (a?.species !== 'horse') continue;
    if (isTooSmall(a) && !a.legacyRide && a.gear?.saddle) unsaddle(a);
    if (!isLedInHand(a)) continue;
    led += 1;
    if (led > LEAD.maxOnFoot) a.following = false;
  }
}
