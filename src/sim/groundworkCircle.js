// Le cercle du travail à pied (logique pure, pas de three.js) : où le cheval peut tourner autour de toi sans traverser une
// barrière, et comment il tient ce cercle. Caps comme partout : avant = (sin h, cos h) ; un cap qui monte tourne à gauche.
// dir : 1 à main gauche (tu es à sa gauche), -1 à main droite.

/** Rayon voulu selon l'allure (m, cheval de taille 1), avec une corde de tous les jours ou avec la longue longe. */
export const RADIUS = {
  short: { halt: 4.2, walk: 4.2, trot: 4.7, canter: 5.2 },
  long: { halt: 5, walk: 5, trot: 5.9, canter: 6.9 },
};
export const CIRCLE = {
  min: 3, // (m) plus petit, un grand cheval ne tourne plus rond
  small: 0.62, // (part du rayon gardée par un tout petit poney : ses foulées sont courtes)
  shift: 4, // (m) au plus, le cercle se décale pour s'éloigner d'une barrière (tu vas te remettre au milieu)
  shiftWalking: 1.4, // (m) pendant que tu marches : pas plus, il passerait sur toi
  rays: 28,
  step: 0.3, // (m) pas de la recherche le long d'un rayon
  from: 1.2, // (m) plus près de toi, rien à chercher
  settle: 1.5, // (m) écart au cercle qui le fait piquer à 45° vers lui
  tries: 6,
};

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Un angle ramené entre -π et π. */
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Rayon voulu (m) : l'allure, la longueur de la corde, la taille du cheval. */
export function wantedRadius(gait, { long = false, scale = 1 } = {}) {
  const base = RADIUS[long ? 'long' : 'short'][gait] ?? RADIUS.short.walk;
  const size = CIRCLE.small + (1 - CIRCLE.small) * clamp(scale, 0, 1.05);
  return Math.max(CIRCLE.min, base * size);
}

/** Jusqu'où c'est libre autour de (x, z), dans chaque direction (m, au plus max). free(x, z) : le cheval y tient-il ? */
export function openings(x, z, max, free) {
  const out = [];
  for (let i = 0; i < CIRCLE.rays; i++) {
    const a = (i / CIRCLE.rays) * TAU;
    const s = Math.sin(a);
    const c = Math.cos(a);
    let d = CIRCLE.from;
    while (d < max && free(x + s * Math.min(max, d + CIRCLE.step), z + c * Math.min(max, d + CIRCLE.step))) d += CIRCLE.step;
    out.push(Math.min(max, d));
  }
  return out;
}

/** Vers où décaler le centre : à l'opposé de ce qui gêne, d'autant plus que c'est près. */
function away(open, want) {
  let x = 0;
  let z = 0;
  open.forEach((d, i) => {
    const lack = want - d;
    if (lack <= 0) return;
    const a = (i / CIRCLE.rays) * TAU;
    x -= Math.sin(a) * lack;
    z -= Math.cos(a) * lack;
  });
  const len = Math.hypot(x, z);
  const far = want - Math.min(...open);
  return len < 1e-6 ? null : { x: (x / len) * far, z: (z / len) * far };
}

/**
 * Le cercle possible ici : { x, z, r, ok }. D'abord centré sur toi, plus petit s'il le faut ; trop petit, il se décale
 * (shift au plus) ; ok: false s'il n'y a vraiment pas la place de tourner.
 */
export function planCircle(at, want, free, shift = CIRCLE.shift) {
  let best = null;
  const spot = { x: at.x, z: at.z };
  const enough = Math.max(CIRCLE.min, want * 0.8);
  for (let i = 0; i < CIRCLE.tries; i++) {
    const open = openings(spot.x, spot.z, want, free);
    const r = Math.min(...open);
    if (!best || r > best.r + 0.05) best = { x: spot.x, z: spot.z, r };
    if (r >= enough) break;
    const move = away(open, want);
    if (!move) break;
    const dx = spot.x + move.x - at.x;
    const dz = spot.z + move.z - at.z;
    const k = Math.min(1, shift / Math.max(1e-6, Math.hypot(dx, dz)));
    spot.x = at.x + dx * k;
    spot.z = at.z + dz * k;
  }
  return { ...best, ok: best.r >= CIRCLE.min - 0.2 };
}

/** Où est le cheval sur le cercle : son angle vu du centre (phi), sa distance (d) et le cap de la tangente. */
export function onCircle(pos, center, dir) {
  const dx = pos.x - center.x;
  const dz = pos.z - center.z;
  const phi = Math.atan2(dx, dz);
  return { phi, d: Math.hypot(dx, dz), tangent: phi + (dir * Math.PI) / 2 };
}

/**
 * Vitesse de rotation (rad/s) pour rejoindre le cercle de rayon r et le suivre. Il pique vers lui quand il en est loin,
 * et tourne juste ce qu'il faut quand il y est. slack : prudence de sa correction (1/s).
 */
export function circleTurn(m, center, { dir, r, speed, grip = 2.4 }) {
  const c = onCircle(m, center, dir);
  const want = c.tangent + dir * Math.atan((c.d - r) / CIRCLE.settle);
  const off = wrapAngle(want - m.heading);
  const along = Math.cos(wrapAngle(c.tangent - m.heading));
  return (dir * speed * Math.max(0, along)) / Math.max(CIRCLE.from, c.d) + grip * off;
}

/** Le point du cercle atteint dans s mètres. */
export function ahead(pos, center, dir, r, s) {
  const { phi } = onCircle(pos, center, dir);
  const a = phi + (dir * s) / Math.max(1, r);
  return { x: center.x + Math.sin(a) * r, z: center.z + Math.cos(a) * r };
}
