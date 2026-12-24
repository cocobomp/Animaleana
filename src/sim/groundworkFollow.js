// Le join-up et les pas en arrière, quand il y a des barrières (logique pure, pas de three.js) : où il marche pour te suivre
// sans traverser quoi que ce soit, et combien de place il a derrière lui. free(x, z) : rien ne gêne ce cheval là ?
import { slotPoint } from './leading.js';

export const FOLLOW = {
  every: 0.35, // (m) un repère tous les tant de pas, là où tu es passée
  keep: 24,
  behind: 1.25, // (m) derrière toi, plus sa demi-longueur : il ne te marche pas sur les talons
  probe: 0.3, // (m)
  berth: 1.15, // (part de la place qu'il te laisse) il passe un peu plus large
  croup: 0.8, // (m, taille 1) sa croupe, derrière son milieu
};

/** Note où tu passes (trail : du plus ancien au plus récent). */
export function leaveTrail(trail, at) {
  const last = trail[trail.length - 1];
  if (last && Math.hypot(at.x - last.x, at.z - last.z) < FOLLOW.every) return;
  trail.push({ x: at.x, z: at.z });
  if (trail.length > FOLLOW.keep) trail.shift();
}

/** Tout est libre entre a et b ? */
function isOpenLine(a, b, free) {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(d / FOLLOW.probe));
  for (let i = 1; i <= n; i++) if (!free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
  return true;
}

/** Un point de ton chemin, à far mètres derrière toi (le plus ancien s'il est plus court : isShort). */
function onTrail(trail, leader, far) {
  let left = far;
  let from = leader;
  for (let i = trail.length - 1; i >= 0; i--) {
    const to = trail[i];
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    if (d >= left && d > 0) return { x: from.x + ((to.x - from.x) * left) / d, z: from.z + ((to.z - from.z) * left) / d };
    left -= d;
    from = to;
  }
  return { x: from.x, z: from.z, isShort: true };
}

/** À ton épaule de ce côté (1 : la droite), ou null s'il n'y tient pas. */
function shoulder(leader, side, { size, free, lag }) {
  const spot = slotPoint(leader, { side, mounted: false, rank: 0 }, size);
  spot.x -= Math.sin(leader.heading) * lag;
  spot.z -= Math.cos(leader.heading) * lag;
  const croup = { x: spot.x - Math.sin(leader.heading) * size.halfLength, z: spot.z - Math.cos(leader.heading) * size.halfLength };
  return isOpenLine(leader, spot, free) && isOpenLine(spot, croup, free) ? spot : null;
}

/**
 * Sa place quand il te suit : à ton épaule droite ; une barrière de ce côté (ou un passage étroit) : dans tes pas ; et si tu
 * n'as pas encore marché, de l'autre côté, sinon là où il est (null). lag (m) : ce qu'il lui faut pour s'arrêter ; il reste
 * d'autant en arrière, et s'arrête à ta hauteur quand tu t'arrêtes.
 */
export function followSpot(leader, trail, { size, free, lag = 0 }) {
  const right = shoulder(leader, 1, { size, free, lag });
  if (right) return right;
  const steps = onTrail(trail, leader, FOLLOW.behind + size.halfLength + lag);
  return steps.isShort && !lag ? shoulder(leader, -1, { size, free, lag }) : steps;
}

/** Tu es sur son chemin vers aim : il passe à côté de toi, pas à travers. room : la place à te laisser (m). */
export function goAround(m, aim, you, room) {
  const dx = aim.x - m.x;
  const dz = aim.z - m.z;
  const len = Math.hypot(dx, dz);
  if (len < FOLLOW.probe) return aim;
  const t = ((you.x - m.x) * dx + (you.z - m.z) * dz) / (len * len);
  if (t <= 0 || t >= 1) return aim;
  // (l'écart entre toi et sa ligne droite ; pile sur toi : il passe d'un côté, toujours le même)
  const px = m.x + dx * t - you.x || dz / len;
  const pz = m.z + dz * t - you.z || -dx / len;
  const d = Math.hypot(px, pz);
  if (d >= room && Math.hypot(m.x + dx * t - you.x, m.z + dz * t - you.z) >= room) return aim;
  return { x: you.x + (px / d) * room * FOLLOW.berth, z: you.z + (pz / d) * room * FOLLOW.berth };
}

/** Combien il peut reculer (m, au plus far) avant que sa croupe touche quelque chose. */
export function roomBehind(m, scale, { free, far }) {
  const s = Math.sin(m.heading);
  const c = Math.cos(m.heading);
  const from = FOLLOW.croup * scale;
  let d = 0;
  while (d < far && free(m.x - s * (from + d + FOLLOW.probe), m.z - c * (from + d + FOLLOW.probe))) d += FOLLOW.probe;
  return Math.min(far, d);
}
