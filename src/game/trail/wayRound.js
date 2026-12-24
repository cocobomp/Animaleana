// Le tour des obstacles entre deux étapes d'une balade : le chemin le moins cher sur une grille, puis tendu comme une ficelle
// de coin en coin. Il existe toujours : longer un mur coûte cher, le traverser bien plus. Pur (tests/wayRound.test.js).

const CELL = 1.25; // (m)
const AROUND = 22; // (m de part et d'autre de l'étape, où chercher)
const CLEAR = { easy: 1.7, tight: 0.7 }; // (m de chaque côté : un cheval passe à l'aise, ou tout juste)
const PRICE = { easy: 1, tight: 5, shut: 60 }; // (par mètre)
const STEPS = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j])).filter(([i, j]) => i || j);
const SLACK = 1.001; // (la ligne droite vaut le détour : arrondis)

/** La grille posée le long de a → b : place d'une case, et son prix, calculé une seule fois. */
function gridOf(a, b, isFree) {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const count = Math.max(1, Math.round(length / CELL));
  const size = length / count;
  const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
  const edge = Math.ceil(AROUND / CELL);
  const [wide, high] = [count + 2 * edge + 1, 2 * edge + 1];
  const prices = new Float32Array(wide * high);
  const at = (i, j) => { const [u, v] = [(i - edge) * size, (j - edge) * size]; return { x: a.x + ux * u - uz * v, z: a.z + uz * u + ux * v }; };
  const price = (i, j) => {
    const k = j * wide + i;
    if (prices[k]) return prices[k];
    const { x, z } = at(i, j);
    if (isFree(x, z, CLEAR.easy)) prices[k] = PRICE.easy;
    else prices[k] = isFree(x, z, CLEAR.tight) ? PRICE.tight : PRICE.shut;
    return prices[k];
  };
  return { at, price, wide, high, size, from: [edge, edge], to: [edge + count, edge] };
}

/** La file des cases à visiter, la moins chère d'abord (un tas). */
class Queue {
  constructor() {
    this.list = [];
  }

  push(cost, k) {
    const { list } = this;
    let i = list.push([cost, k]) - 1;
    while (i && list[(i - 1) >> 1][0] > cost) {
      const up = (i - 1) >> 1;
      [list[i], list[up]] = [list[up], list[i]];
      i = up;
    }
  }

  pop() {
    const { list } = this;
    const [first] = list;
    const last = list.pop();
    if (!list.length) return first[1];
    list[0] = last;
    for (let i = 0; ;) {
      const child = [2 * i + 1, 2 * i + 2].filter((c) => c < list.length).reduce((m, c) => (list[c][0] < list[m][0] ? c : m), i);
      if (child === i) return first[1];
      [list[i], list[child]] = [list[child], list[i]];
      i = child;
    }
  }
}

/** Les cases du chemin le moins cher : [[i, j]]. */
function cheapest({ price, wide, high, from, to }) {
  const costs = new Float32Array(wide * high).fill(Infinity);
  const back = new Int32Array(wide * high).fill(-1);
  const [start, goal] = [from, to].map(([i, j]) => j * wide + i);
  const queue = new Queue();
  costs[start] = 0;
  queue.push(0, start);
  while (queue.list.length) {
    const k = queue.pop();
    if (k === goal) break;
    const [i, j] = [k % wide, Math.floor(k / wide)];
    for (const [di, dj] of STEPS) {
      const [ni, nj] = [i + di, j + dj];
      if (ni < 0 || nj < 0 || ni >= wide || nj >= high) continue;
      const next = nj * wide + ni;
      const cost = costs[k] + (Math.hypot(di, dj) * (price(i, j) + price(ni, nj))) / 2;
      if (cost >= costs[next]) continue;
      costs[next] = cost;
      back[next] = k;
      queue.push(cost + Math.hypot(ni - to[0], nj - to[1]) * PRICE.easy, next);
    }
  }
  const cells = [];
  for (let k = goal; k >= 0; k = back[k]) cells.unshift([k % wide, Math.floor(k / wide)]);
  return { cells, costs: cells.map(([i, j]) => costs[j * wide + i]) };
}

/** Ce que coûte la ligne droite d'une case à l'autre. */
function straight({ price }, [ai, aj], [bi, bj]) {
  const far = Math.hypot(bi - ai, bj - aj);
  const count = Math.max(1, Math.ceil(far));
  let sum = 0;
  for (let k = 0; k <= count; k++) {
    const share = k === 0 || k === count ? 0.5 : 1;
    sum += share * price(Math.round(ai + ((bi - ai) * k) / count), Math.round(aj + ((bj - aj) * k) / count));
  }
  return (sum / count) * far;
}

/** Les coins à prendre de a à b : [a, …, b]. isFree(x, z, marge). */
export function wayRound(a, b, isFree) {
  if (Math.hypot(b.x - a.x, b.z - a.z) < CELL) return [a, b];
  const grid = gridOf(a, b, isFree);
  const direct = Math.hypot(grid.to[0] - grid.from[0], grid.to[1] - grid.from[1]) * PRICE.easy;
  if (straight(grid, grid.from, grid.to) <= direct * SLACK) return [a, b];
  const { cells, costs } = cheapest(grid);
  const corners = [];
  for (let i = 0; i < cells.length - 1;) {
    let j = cells.length - 1;
    while (j > i + 1 && straight(grid, cells[i], cells[j]) > (costs[j] - costs[i]) * SLACK) j--;
    corners.push(grid.at(...cells[j]));
    i = j;
  }
  return [a, ...corners.slice(0, -1), b];
}
