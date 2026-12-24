// L'aide discrète du parcours country : le cheval s'arrête tout seul devant le portail, au bout des barres, au milieu du
// cercle ; il recule ou pivote seulement là où c'est demandé. Et le chemin doré de chaque figure (guidePath.js).
import { BRIDGE, CHUTE, GATE, RING, SLALOM, slalomPoles, SPIN, STOP } from '../../sim/countryCourse.js';

const NOSE = 1.3; // (m du milieu du cheval à son nez, taille 1)
const EASE = 1.5; // (il ralentit en approchant : m/s par mètre)
const ARRIVED = 0.55; // (m)
const LAST_CALL = 2.2; // (m avant le fond de la zone : il glisse de lui-même)
const SLIDE_FROM = 2.8; // (m/s, taille 1)

const near = (v) => Math.max(0, v) * EASE;
const facing = (h, heading) => Math.cos(h.heading - heading) > 0.5;

const HELP = {
  gate(s, h, handling) {
    if (s.open || h.x < GATE.x || Math.abs(h.z - GATE.z) > GATE.width || !facing(h, -Math.PI / 2)) return;
    handling.limit = near(h.x - GATE.x - NOSE * h.scale);
  },
  back(s, h, handling, figure) {
    handling.canBack = figure.canBack(h) || s.from !== null; // (parti, il recule jusqu'au bout)
    const isInside = Math.abs(h.z - CHUTE.z) < CHUTE.width / 2 && h.x > CHUTE.back;
    if (isInside && facing(h, Math.PI / 2)) handling.limit = near(CHUTE.front + 0.6 - h.x);
  },
  spin(s, h, handling, figure) {
    const d = Math.hypot(h.x - SPIN.x, h.z - SPIN.z);
    handling.canSpin = figure.inBox(h) && (d < ARRIVED || s.turned !== 0 || h.speed < 0.2);
    // (il s'arrête au milieu ; un tour fini, il se pose de lui-même)
    if (d < SPIN.r + 0.6) handling.limit = d < ARRIVED ? 0 : Math.max(0.5, near(d));
    if (Math.abs(s.turned) > Math.PI * 2 + 0.12) handling.canSpin = false;
  },
};

/** Ce que le cheval fait tout seul, à cette image. */
export function assist(figure, state, h, handling) {
  handling.limit = Infinity;
  handling.canBack = false;
  handling.canSpin = false;
  HELP[figure.id]?.(state, h, handling, figure);
}

/** Le moment de glisser : on a tout lâché, ou le fond de la zone arrive. */
export function wantsSlide(h, stick) {
  if (h.speed < SLIDE_FROM * h.scale || h.x > STOP.from - 5) return false;
  return stick === null || h.x < STOP.far + LAST_CALL;
}

const arc = (cx, cz, r, from, turn, n = 24) => Array.from({ length: n + 1 }, (_, i) => {
  const a = from + (turn * i) / n;
  return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
});

const WAYS = {
  gate: () => [{ x: GATE.x, z: GATE.z }, { x: GATE.x - 3, z: GATE.z }],
  bridge: () => [{ x: BRIDGE.x, z: BRIDGE.z }, { x: BRIDGE.x - 4, z: BRIDGE.z }],
  slalom: () => slalomPoles().flatMap((p, i) => [{ x: p.x + (i % 2 ? -1.15 : 1.15), z: p.z }]).concat({ x: SLALOM.x, z: SLALOM.from + SLALOM.count * SLALOM.gap }),
  back: () => [{ x: CHUTE.front + 0.4, z: CHUTE.z }],
  circle: () => arc(RING.x, RING.z, RING.r, Math.PI * 0.75, -Math.PI * 2),
  spin: () => [{ x: SPIN.x - 0.3, z: SPIN.z }],
  stop: () => [{ x: 4, z: STOP.z }, { x: STOP.far + 3, z: STOP.z }],
};
/** Une fois sur place : reculer entre les barres, tourner sur place. */
const SECOND = {
  back: (h) => [{ x: h.x - 0.8, z: CHUTE.z }, { x: h.x - CHUTE.distance - 0.8, z: CHUTE.z }],
  spin: () => arc(SPIN.x, SPIN.z, 1.45, 0, -Math.PI * 1.96),
};

/** Le chemin du cheval jusqu'à la figure, et dedans. */
export function wayTo(figure, h) {
  const { at } = figure;
  const heading = figure.heading ?? Math.atan2(at.x - h.x, at.z - h.z);
  const lead = Math.min(2.4, Math.hypot(at.x - h.x, at.z - h.z) * 0.3);
  const ahead = (p, a, d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
  return [ahead(h, h.heading, 1.2), ahead(h, h.heading, 1.2 + lead), ahead(at, heading, -lead), at, ...WAYS[figure.id]()];
}
export const secondWay = (figure, h) => SECOND[figure.id]?.(h) ?? null;
