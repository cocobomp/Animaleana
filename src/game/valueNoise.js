// Bruit de valeur, rapide et sans répétition visible : pour peindre des cartes entières (neige au sol, plaques du pré).

const mix = (a, b, t) => a + (b - a) * t;
const fract = (v) => v - Math.floor(v);

function hash(x, z) {
  let a = fract(x * 0.1031);
  let b = fract(z * 0.1031);
  let c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}

const [TURN_C, TURN_S] = [Math.cos(0.65), Math.sin(0.65)];

/** Plusieurs échelles de bruit mêlées (0 à 1) : octaves = [[échelle (par m), part], …]. Chacune est tournée : aucun damier. */
export function layeredNoise(x, z, octaves) {
  let [px, pz] = [x, z];
  let sum = 0;
  let shift = 17;
  for (const [scale, share] of octaves) {
    sum += valueNoise(px * scale + shift, pz * scale + shift) * share;
    [px, pz] = [px * TURN_C - pz * TURN_S, px * TURN_S + pz * TURN_C];
    shift += 23;
  }
  return sum;
}

/** Bruit de valeur (0 à 1), lissé. */
export function valueNoise(x, z) {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const u = (x - i) ** 2 * (3 - 2 * (x - i));
  const v = (z - j) ** 2 * (3 - 2 * (z - j));
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
