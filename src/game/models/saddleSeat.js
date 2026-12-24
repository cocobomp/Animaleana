// Le siège d'une selle anglaise portée et ce qui le relie aux quartiers : un troussequin en lèvre arrondie, un jonc tout
// autour, et dessous deux panneaux de cuir posés sur le tapis, séparés par la gouttière. (Avant, le siège flottait au-dessus
// d'une bande de tapis blanc, et le troussequin finissait en boudin.)

import * as THREE from 'three';

import { densify, loft, solid } from './shapes.js';

/** Le troussequin vu de dessus : un demi-ovale (angles, rad), large (part du siège) et profond (m). */
const CANTLE = { turns: [0.3, 0.75, 1.15], wide: 0.86, deep: 0.055, from: 0.035, down: 0.012, lip: 0.022, crown: 0.033 };
/**
 * Les panneaux : places le long du siège (0 : le troussequin), écart au milieu et demi-largeur (m), de combien ils entrent
 * dans le tapis ; least : au plus étroit, la part de cette largeur.
 */
const PANEL = { along: [0.09, 0.24, 0.45, 0.66, 0.84], out: 0.066, wide: 0.058, deep: 0.075, least: 0.78 };
const WELT = 0.0042;

const mix = (a, b, t) => a + (b - a) * t;
/** Une forme lisse à bouts arrondis (radial : points par tour ; exp : plus grand, plus carré). */
const softLoft = (sections, opts) => solid(loft(densify(sections, 2), { ...opts, sub: 1 }));

/** Coupes du siège à voir (secs : celles où s'assoit le cavalier, du troussequin au pommeau) ; k : l'échelle. */
export function cantleArc(secs, k, seatW) {
  const [rear, next, ...rest] = secs;
  const rx = Math.max(rear.rx, CANTLE.wide * seatW * k);
  // (le même dessus au milieu, mais arrondi : le haut du troussequin est un arc)
  const lip = { ry: CANTLE.crown * k, ryb: CANTLE.lip * k };
  const y = (sec) => sec.p[1] + sec.ry - lip.ry;
  const slope = (y(next) - y(rear)) / (next.p[2] - rear.p[2]);
  const front = rear.p[2] + CANTLE.from * k;
  const arc = CANTLE.turns.map((a) => {
    const z = front - CANTLE.deep * k * Math.cos(a);
    const high = y(rear) + slope * Math.max(0, z - rear.p[2]) - CANTLE.down * k * Math.cos(a);
    return { p: [0, high, z], rx: rx * Math.sin(a), ...lip };
  });
  return [...arc, { ...next, ryb: lip.ryb, p: [0, next.p[1], Math.max(next.p[2], front + 0.004 * k)] }, ...rest];
}

/** Le siège plein, et le jonc cousu sur son bord. */
export function seatPieces(sections, tube) {
  const side = (s) => sections.map(({ p, rx }) => [s * rx * 0.99, p[1], p[2]]);
  return {
    shell: softLoft(sections, { radial: 14, exp: 2.6, round: [0.6, 0.8] }),
    welt: tube([...side(1).reverse(), ...side(-1)], WELT, false, 5),
  };
}

/** Le siège à la place f (0 : le troussequin, 1 : le pommeau) : { y, z, w }. */
function seatAt(secs, f) {
  const z = mix(secs[0].p[2], secs.at(-1).p[2], f);
  const i = Math.max(1, secs.findIndex((sec) => sec.p[2] >= z));
  const [a, b] = [secs[i - 1], secs[i]];
  const t = (z - a.p[2]) / (b.p[2] - a.p[2]);
  return { z, y: mix(a.p[1], b.p[1], t), w: mix(a.rx, b.rx, t) };
}

/** Les deux panneaux, du dessous du siège au tapis. backTop(z) : la hauteur du dos. */
export function seatPanels(secs, k, backTop) {
  const widest = Math.max(...secs.map((sec) => sec.rx));
  return [1, -1].map((s) => softLoft(PANEL.along.map((f) => {
    const { y, z, w } = seatAt(secs, f);
    const share = Math.max(PANEL.least, w / widest);
    const low = backTop(z);
    return { p: [s * PANEL.out * share * k, low, z], rx: PANEL.wide * share * k, ry: Math.max(PANEL.wide * k * 0.3, y - low), ryb: PANEL.deep * k };
  }), { radial: 12, exp: 3, round: [0.45, 0.4] }));
}
