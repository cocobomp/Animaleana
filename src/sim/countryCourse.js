// 🎶 Le parcours country : sept figures de maniabilité dans la carrière, en musique, notées sur 10 pour la précision et le
// calme : le portail ouvert depuis la selle, le petit pont, le slalom, reculer entre deux barres, le cercle au petit
// galop, le « spin » (un tour sur place) et le « sliding stop » (l'arrêt glissé). Logique pure
// (tests/countryCourse.test.js) ; le jeu : src/game/western/CountrySession.js. Repère : la carrière, entrée vers +x.
//
// Chaque figure : { id, gait (allure qu'il prend), at (où aller), heading (cap), begin() → état, tick(état, cheval, dt) →
// note (0 à 10) une fois finie, sinon null }. cheval : { x, z, heading, speed, scale, opened, backing, spun, sliding }.

import { wrapAngle } from './western.js';

const WEST = -Math.PI / 2;
const EAST = Math.PI / 2;
const NORTH = 0;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const MARK_MIN = 2; // (essayer compte toujours)
export const mark = (v) => Math.round(clamp(v, MARK_MIN, 10) * 2) / 2;

export const GATE = { x: 9, z: -8, width: 3, latch: -9.5, reach: 2.4, slow: 1.9 }; // (le loquet : à main droite)
export const BRIDGE = { x: -1, z: -8, length: 4.4, width: 1.9, height: 0.13, ramp: 0.6 };
export const SLALOM = { x: -14.3, from: -6.4, gap: 3.2, count: 5, wide: 2.6, touch: 0.42 };
export const CHUTE = { z: 9.4, front: -4.6, back: -9, width: 1.7, distance: 3 };
export const RING = { x: 5, z: 3.6, r: 5 };
export const SPIN = { x: 14.6, z: 7.6, r: 2.1 };
export const STOP = { z: 0, from: 13.5, near: -5, far: -11, gallop: 5 };

/** Hauteur (m) des planches du pont sous ce point (0 à côté). */
export function bridgeHeight(x, z) {
  const u = BRIDGE.length / 2 - Math.abs(x - BRIDGE.x);
  if (u <= 0 || Math.abs(z - BRIDGE.z) > BRIDGE.width / 2 + 0.15) return 0;
  return BRIDGE.height * Math.min(1, u / BRIDGE.ramp);
}

export const slalomPoles = () => Array.from({ length: SLALOM.count }, (_, i) => ({ x: SLALOM.x, z: SLALOM.from + i * SLALOM.gap }));

const gate = {
  id: 'gate', gait: 'walk', at: { x: GATE.x + 1.9, z: GATE.z - 0.6 }, heading: WEST,
  begin: () => ({ wait: 0, open: false }),
  /** Assez près du loquet, au pas ou arrêté : la cavalière peut l'attraper. */
  canOpen: (s, h) => !s.open && h.x > GATE.x && Math.hypot(h.x - GATE.x, h.z - GATE.latch) < GATE.reach + 0.6 * h.scale && h.speed < GATE.slow,
  tick(s, h, dt) {
    if (h.opened) s.open = true;
    else if (Math.hypot(h.x - GATE.x, h.z - GATE.z) < 4.5) s.wait += dt;
    return s.open && h.x < GATE.x - 1.2 * h.scale - 0.5 ? mark(10.5 - Math.max(0, s.wait - 5) * 0.4) : null;
  },
};

const bridge = {
  id: 'bridge', gait: 'walk', at: { x: BRIDGE.x + 3.4, z: BRIDGE.z }, heading: WEST,
  begin: () => ({ off: 0, n: 0, on: false }),
  tick(s, h, dt) {
    const u = BRIDGE.x - h.x;
    if (Math.abs(u) < BRIDGE.length / 2) {
      s.off += Math.abs(h.z - BRIDGE.z) * dt;
      s.n += dt;
      if (Math.abs(h.z - BRIDGE.z) < BRIDGE.width / 2) s.on = true;
    }
    if (u < BRIDGE.length / 2 + 0.6 || s.n === 0) return null;
    return s.on ? mark(10.5 - Math.max(0, s.off / s.n - 0.12) * 9) : 3;
  },
};

const slalom = {
  id: 'slalom', gait: 'trot', at: { x: SLALOM.x + 1.2, z: SLALOM.from - 1.6 }, heading: NORTH,
  begin: () => ({ next: 0, side: 0, wrong: 0, wide: 0, touched: [], last: null }),
  tick(s, h) {
    const poles = slalomPoles();
    poles.forEach((p, i) => {
      if (!s.touched.includes(i) && Math.hypot(h.x - p.x, h.z - p.z) < SLALOM.touch * (0.5 + 0.5 * h.scale)) s.touched.push(i);
    });
    const p = poles[s.next];
    const crossed = s.last !== null && s.last < p.z && h.z >= p.z && Math.abs(h.x - p.x) < SLALOM.wide * 2;
    s.last = h.z;
    if (!crossed) return null;
    const side = Math.sign(h.x - p.x) || 1;
    if (side === s.side) s.wrong += 1;
    s.wide += Math.max(0, Math.abs(h.x - p.x) - SLALOM.wide * 0.6);
    s.side = side;
    s.next += 1;
    return s.next < poles.length ? null : mark(10 - s.wrong * 2 - s.touched.length * 1.5 - s.wide * 0.8);
  },
};

const back = {
  id: 'back', gait: 'walk', at: { x: CHUTE.back - 1, z: CHUTE.z }, heading: EAST,
  begin: () => ({ ready: false, from: null, drift: 0 }),
  /** Au bout des barres, presque arrêté : on peut reculer. */
  canBack: (h) => h.x > CHUTE.front - 1.6 - 0.4 * h.scale && h.x < CHUTE.front + 1.4 && Math.abs(h.z - CHUTE.z) < CHUTE.width / 2 + 0.2 && Math.abs(wrapAngle(h.heading - EAST)) < 0.7,
  tick(s, h) {
    if (!s.ready) s.ready = back.canBack(h);
    if (!s.ready) return null;
    if (h.backing && s.from === null) s.from = h.x;
    if (s.from === null) return null;
    s.drift = Math.max(s.drift, Math.abs(h.z - CHUTE.z), Math.abs(Math.sin(h.heading - EAST)) * 1.2);
    return s.from - h.x >= CHUTE.distance ? mark(10.5 - Math.max(0, s.drift - 0.25) * 9) : null;
  },
};

const circle = {
  id: 'circle', gait: 'canter', at: { x: RING.x - 4.4, z: RING.z + 4.4 }, heading: EAST,
  begin: () => ({ wind: 0, angle: null, sum: 0, off: 0, n: 0 }),
  tick(s, h, dt) {
    const r = Math.hypot(h.x - RING.x, h.z - RING.z);
    const angle = Math.atan2(h.z - RING.z, h.x - RING.x);
    if (s.angle !== null && r > 1.5 && r < RING.r * 1.9 && h.speed > 1) {
      s.wind += wrapAngle(angle - s.angle);
      s.off += Math.abs(r - RING.r) * dt;
      s.n += dt;
    }
    s.angle = angle;
    return Math.abs(s.wind) >= Math.PI * 2 ? mark(10.8 - Math.max(0, s.off / s.n - 0.2) * 6) : null;
  },
};

const spin = {
  id: 'spin', gait: 'walk', at: { x: SPIN.x, z: SPIN.z }, heading: null,
  begin: () => ({ turned: 0, from: null, still: 0 }),
  inBox: (h) => Math.hypot(h.x - SPIN.x, h.z - SPIN.z) < SPIN.r,
  tick(s, h, dt) {
    if (!spin.inBox(h)) return null;
    if (h.spun) {
      s.turned += h.spun;
      s.still = 0;
      return null;
    }
    // (il s'arrête de tourner : on regarde s'il a fini le tour, bien en face)
    if (Math.abs(s.turned) < Math.PI * 1.2) return null;
    s.still += dt;
    return s.still > 0.35 ? spinMark(s.turned) : null;
  },
};
/** Un tour entier, arrêté en face : 10. */
export const spinMark = (turned) => mark(10.5 - Math.max(0, (Math.abs(Math.abs(turned) - Math.PI * 2) * 180) / Math.PI - 12) / 9);

const stop = {
  id: 'stop', gait: 'gallop', at: { x: STOP.from, z: STOP.z }, heading: WEST,
  begin: () => ({ from: null, top: 0 }),
  tick(s, h) {
    s.top = Math.max(h.speed, s.top * 0.995);
    if (h.sliding && s.from === null) s.from = { x: h.x, z: h.z };
    if (s.from === null || h.speed > 0.05) return null;
    const slid = Math.hypot(h.x - s.from.x, h.z - s.from.z);
    const nose = h.x;
    const out = Math.max(0, nose - STOP.near, STOP.far - nose);
    s.slid = slid;
    return mark(10.5 - out * 1.1 - Math.max(0, Math.abs(h.z - STOP.z) - 1) * 1.2 - Math.max(0, 2.2 * h.scale - slid) * 2);
  },
};

export const FIGURES = [gate, bridge, slalom, back, circle, spin, stop];
export const FIGURE_IDS = FIGURES.map((f) => f.id);
export const FIGURE_MAX_TIME = 40; // (s : après, on passe à la suivante avec une petite note)

export const newCountryRun = () => ({ i: 0, state: FIGURES[0].begin(), marks: [], t: 0, total: 0 });
export const figureNow = (run) => FIGURES[run.i] ?? null;

/** Un pas de temps. Renvoie null ou { id, mark, last (parcours fini), passed (trop long) }. */
export function countryTick(run, horse, dt) {
  const f = figureNow(run);
  if (!f) return null;
  run.t += dt;
  run.total += dt;
  const passed = run.t > FIGURE_MAX_TIME;
  const m = passed ? MARK_MIN : f.tick(run.state, horse, dt);
  if (m === null) return null;
  run.marks.push({ id: f.id, mark: m });
  run.i += 1;
  run.t = 0;
  run.state = figureNow(run)?.begin() ?? null;
  return { id: f.id, mark: m, passed, last: !figureNow(run) };
}

const STAR_AT = [0.5, 0.7, 0.86];
/** Le total : { percent (0 à 100), stars (0 à 3), best, worst }. */
export function countryResult(marks) {
  const total = marks.reduce((s, m) => s + m.mark, 0) / (FIGURES.length * 10);
  const sorted = [...marks].reverse().sort((a, b) => b.mark - a.mark); // (à égalité : la dernière, la plus spectaculaire)
  return { percent: Math.round(total * 100), stars: STAR_AT.filter((k) => total >= k).length, best: sorted[0] ?? null, worst: sorted.at(-1) ?? null };
}
