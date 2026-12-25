// Bruit de valeur 3D lisse et léger (pour bosseler la laine, les rochers, semer l'herbe…). La ferme en demande des
// centaines de milliers en se construisant, presque toujours dans une case déjà vue : ses huit coins (huit sinus) sont
// gardés.

const CELLS = 4096; // (puissance de 2)
const CORNERS = 8;
const keys = new Float64Array(CELLS * 3).fill(NaN);
const corners = new Float64Array(CELLS * CORNERS);

function hash(i, j, k) {
  const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Place des huit coins de la case (i, j, k), calculés s'ils n'y sont pas. */
function cellAt(i, j, k) {
  const cell = ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) & (CELLS - 1);
  const key = cell * 3;
  const at = cell * CORNERS;
  if (keys[key] === i && keys[key + 1] === j && keys[key + 2] === k) return at;
  keys[key] = i;
  keys[key + 1] = j;
  keys[key + 2] = k;
  for (let c = 0; c < CORNERS; c++) corners[at + c] = hash(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2));
  return at;
}

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (f) => f * f * (3 - 2 * f);

export function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = ease(x - xi);
  const v = ease(y - yi);
  const at = cellAt(xi, yi, zi);
  const near = lerp(lerp(corners[at], corners[at + 1], u), lerp(corners[at + 2], corners[at + 3], u), v);
  const far = lerp(lerp(corners[at + 4], corners[at + 5], u), lerp(corners[at + 6], corners[at + 7], u), v);
  return lerp(near, far, ease(z - zi));
}
