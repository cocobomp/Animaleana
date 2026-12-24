// Le tracé d'un ruisseau que la balade traverse : il passe au creux du chemin, suit le bas du terrain de part et d'autre
// du gué et s'arrête avant un mur, une clôture, un étang ou une côte. Fonctions pures (tests/brookPath.test.js).

const STEP = 1; // (m entre deux points)
const REACH = 44; // (m, de chaque côté du gué, au plus)
const SHORTEST = 9; // (m : même gêné, il dépasse un peu du chemin)
const DRIFT = 0.55; // (m de côté par mètre : ses méandres restent doux)
const STIFF = 0.09; // (ce qu'il en coûte de tourner, en m de dénivelé)
const CLIMB = 0.7; // (m : il ne remonte pas plus haut que ça après être descendu)
const TILT = 0.17; // (pente en travers : au-delà, l'eau aurait l'air de pencher)
const WIDTH = { half: 1.35, swing: 0.32, end: 0.25, taper: 9 }; // (demi-largeur, m)
const FORD = { middle: [0.25, 0.75], anywhere: [0.1, 0.9], probe: 1.5, bump: 0.06 };
const CLEAR = 1.6; // (m entre l'eau et un mur)
const BEND = [[0.13, 0.9], [0.31, 0.35]]; // (méandres : vague par mètre, écart en m)
const CALM = [3.5, 14]; // (tout droit dans le gué, les méandres viennent après)

const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Où le chemin a → b est le plus plat et le plus creux : le gué { x, z, dir (cap du chemin) }. */
export function fordOn(heightAt, a, b) {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const dir = Math.atan2(b.x - a.x, b.z - a.z);
  const at = (s) => ({ x: a.x + Math.sin(dir) * s, z: a.z + Math.cos(dir) * s });
  const height = (s) => { const q = at(s); return heightAt(q.x, q.z); };
  const flattest = ([from, to]) => {
    let best = { cost: Infinity, s: length / 2 };
    for (let s = length * from; s <= length * to; s += STEP) {
      const [before, here, after] = [height(s - FORD.probe), height(s), height(s + FORD.probe)];
      const cost = Math.abs(after - before) / (2 * FORD.probe) + (before + after < 2 * here ? FORD.bump : 0);
      if (cost < best.cost) best = { cost, s };
    }
    return best;
  };
  const middle = flattest(FORD.middle);
  return { ...at((middle.cost > TILT ? flattest(FORD.anywhere) : middle).s), dir };
}

/** Le même endroit, à side mètres sur la droite du chemin et along mètres plus loin. */
const shift = ({ x, z, dir }, side, along) => ({
  x: x + Math.cos(dir) * side + Math.sin(dir) * along,
  z: z - Math.sin(dir) * side + Math.cos(dir) * along,
});

/** Un côté du ruisseau, du gué vers l'amont ou l'aval : [{ side, along }]. */
function follow({ heightAt, isFree }, ford, sign) {
  const points = [];
  const start = heightAt(ford.x, ford.z);
  let along = 0;
  let low = start;
  let high = start;
  for (let d = STEP; d <= REACH; d += STEP) {
    let best = { cost: Infinity, along };
    for (let k = -2; k <= 2; k++) {
      const next = along + (k / 2) * DRIFT * STEP;
      const q = shift(ford, sign * d, next);
      const cost = heightAt(q.x, q.z) + Math.abs(k) * STIFF * 0.1;
      if (cost < best.cost) best = { cost, along: next };
    }
    along = best.along;
    const q = shift(ford, sign * d, along);
    const h = heightAt(q.x, q.z);
    low = Math.min(low, h);
    high = Math.max(high, h);
    const [left, right] = [-1, 1].map((m) => { const e = shift(ford, sign * d, along + m); return heightAt(e.x, e.z); });
    const isBlocked = !isFree(q.x, q.z, CLEAR) || Math.abs(right - left) / 2 > TILT || Math.min(h - low, high - h) > CLIMB;
    if (isBlocked && d > SHORTEST) break;
    points.push({ side: sign * d, along });
  }
  return points;
}

/**
 * Le ruisseau : { ford, points: [{ x, z, s (m le long de l'eau), half (demi-largeur), away (m du gué) }] }.
 * land : { heightAt(x, z), isFree(x, z, marge) } ; a, b : l'étape du chemin qu'il coupe.
 */
export function brookPath(land, a, b) {
  const ford = fordOn(land.heightAt, a, b);
  const line = [...follow(land, ford, -1).reverse(), { side: 0, along: 0 }, ...follow(land, ford, 1)];
  const ends = [line[0].side, line[line.length - 1].side];
  const mean = (i) => (line[Math.max(0, i - 2)].along + line[Math.max(0, i - 1)].along + line[i].along
    + line[Math.min(line.length - 1, i + 1)].along + line[Math.min(line.length - 1, i + 2)].along) / 5;
  const points = line.map(({ side }, i) => {
    const wild = smooth(...CALM, Math.abs(side));
    const bend = BEND.reduce((sum, [pace, wide], k) => sum + Math.sin(side * pace * 2 + k * 2 + ford.x) * wide, 0) * wild;
    const left = Math.min(side - ends[0], ends[1] - side);
    const half = (WIDTH.half + Math.sin(side * 0.41 + ford.z) * WIDTH.swing * wild) * smooth(-1, WIDTH.taper, left) + WIDTH.end;
    return { ...shift(ford, side, mean(i) + bend), half, away: side };
  });
  points.forEach((p, i) => { p.s = i ? points[i - 1].s + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0; });
  return { ford, points };
}
