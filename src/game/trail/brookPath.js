// Le tracé d'un ruisseau que la balade traverse : du gué, il suit le bas du terrain de part et d'autre et s'arrête avant un
// mur, une clôture, un étang ou une côte. Fonctions pures (tests/brookPath.test.js).

const STEP = 1; // (m entre deux points)
const REACH = 40; // (m, de chaque côté du gué, au plus)
const SHORTEST = 9; // (m : même gêné, il dépasse un peu du chemin)
const DRIFT = 0.8; // (m de côté par mètre, au plus)
const TURNS = 3; // (directions essayées de chaque côté)
const STIFF = 0.004; // (ce que coûte chaque cran, en pente en travers)
const AGAINST = 2.5; // (et chaque mètre de dénivelé à contre-pente)
const BUMP = 0.6; // (et de frôler un arbre)
const WRONG = 0.25; // (m à contre-pente, au plus)
const TILT = 0.17; // (pente en travers : au-delà, il s'arrête dès qu'il peut)
const WIDTH = { half: 1.1, swing: 0.3, ford: 0.25, end: 0.2, taper: 9 }; // (demi-largeur, m)
const FORD = { along: [0.1, 0.86], every: 3 }; // (part de l'étape où l'eau peut passer ; m entre deux essais)
const CLEAR = 1.6; // (m entre l'eau et un mur)
const BEND = [[0.26, 0.9], [0.62, 0.35]]; // (méandres : vague par mètre, écart en m)
const CALM = [3.5, 14]; // (tout droit dans le gué, les méandres viennent après)

const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Où l'étape a → b pourrait passer l'eau, tous les trois mètres : [{ x, z, dir (cap du chemin) }]. */
export function fords(a, b) {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const dir = Math.atan2(b.x - a.x, b.z - a.z);
  const [from, to] = FORD.along.map((part) => part * length);
  const count = Math.floor((to - from) / FORD.every) + 1;
  return Array.from({ length: count }, (_, i) => {
    const s = from + i * FORD.every;
    return { x: a.x + Math.sin(dir) * s, z: a.z + Math.cos(dir) * s, dir };
  });
}

/** Le même endroit, à side mètres sur la droite du chemin et along mètres plus loin. */
const shift = ({ x, z, dir }, side, along) => ({
  x: x + Math.cos(dir) * side + Math.sin(dir) * along,
  z: z - Math.sin(dir) * side + Math.cos(dir) * along,
});

/** Pente (m/m) en travers d'une eau qui avance de step m, et de next - along m de côté. */
function crossSlope(heightAt, ford, { side, step, along, next }) {
  const length = Math.hypot(step, next - along);
  const [across, forth] = [(next - along) / length, step / length];
  const [left, right] = [-1, 1].map((m) => { const e = shift(ford, side - across * m, next + forth * m); return heightAt(e.x, e.z); });
  return Math.abs(right - left) / 2;
}

/**
 * Un côté du ruisseau, du gué vers l'amont (climb = 1) ou l'aval (climb = -1) : à chaque mètre, il prend la direction où le
 * terrain est le plus plat en travers, sans aller à contre-pente. sign : à droite ou à gauche du chemin. Rend [{ side, along }].
 */
function follow({ heightAt, isFree }, ford, sign, climb) {
  const points = [];
  let along = 0;
  let last = heightAt(ford.x, ford.z);
  let wrong = 0;
  for (let d = STEP; d <= REACH; d += STEP) {
    const side = sign * d;
    let best = { cost: Infinity };
    for (let k = -TURNS; k <= TURNS; k++) {
      const next = along + (k / TURNS) * DRIFT * STEP;
      const q = shift(ford, side, next);
      const h = heightAt(q.x, q.z);
      const cross = crossSlope(heightAt, ford, { side, step: sign * STEP, along, next });
      const cost = cross + Math.max(0, (last - h) * climb) * AGAINST + Math.abs(k) * STIFF + (isFree(q.x, q.z, CLEAR) ? 0 : BUMP);
      if (cost < best.cost) best = { cost, next, h, cross, isClosed: !isFree(q.x, q.z, CLEAR) };
    }
    wrong = Math.max(0, wrong + (last - best.h) * climb);
    if ((best.isClosed || best.cross > TILT || wrong > WRONG) && d > SHORTEST) break;
    along = best.next;
    last = best.h;
    points.push({ side, along });
  }
  return points;
}

/** Demi-largeur de l'eau à side m du gué, à left m du bout le plus proche. */
function halfWidth(side, left, seed, wild) {
  const body = WIDTH.half + Math.sin(side * 0.41 + seed) * WIDTH.swing * wild + WIDTH.ford * (1 - wild);
  return body * smooth(-1, WIDTH.taper, left) + WIDTH.end;
}

/**
 * Le ruisseau qui passe au gué ford, d'amont en aval : [{ x, z, s (m le long de l'eau), half (demi-largeur), away (m du gué) }].
 * land : { heightAt(x, z), isFree(x, z, marge) } ; source : le côté du chemin d'où il vient (-1 ou 1).
 */
export function brookPath(land, ford, source) {
  const line = [...follow(land, ford, source, 1).reverse(), { side: 0, along: 0 }, ...follow(land, ford, -source, -1)];
  const [first, last] = [line[0].side, line[line.length - 1].side].map(Math.abs);
  const near = (i) => line[Math.min(line.length - 1, Math.max(0, i))].along;
  const mean = (i) => [-2, -1, 0, 1, 2].reduce((sum, k) => sum + near(i + k), 0) / 5;
  const points = line.map(({ side }, i) => {
    const wild = smooth(...CALM, Math.abs(side));
    const bend = BEND.reduce((sum, [pace, wide], k) => sum + Math.sin(side * pace + k * 2 + ford.x) * wide, 0) * wild;
    const left = (side * source > 0 ? first : last) - Math.abs(side);
    const half = halfWidth(side, left, ford.z, wild);
    return { ...shift(ford, side, mean(i) + bend), half, away: side };
  });
  points.forEach((p, i) => { p.s = i ? points[i - 1].s + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0; });
  return points;
}
