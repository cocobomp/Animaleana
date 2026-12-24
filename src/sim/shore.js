// Le bord de mer, en nombres : où passe le trait de côte, la pente de la plage et du fond, les dunes, le cap de rochers.
// La même règle sert au terrain (World.heightAt), à l'eau et au sable mouillé (SHORE_GLSL : la même côte, sur la carte
// graphique). La mer est à l'est (+x) ; s est la distance (m) au trait de côte, négative sur la plage.

/** Niveau moyen de la mer (m) : la ferme, à 0, la domine, et la plage descend vers elle. */
export const SEA_LEVEL = -3;
/** Eau (m) où l'on entre encore à pied ou à cheval ; les petites bêtes s'arrêtent au bord. */
export const WADE = 0.42;
export const PAW_WADE = 0.05;
/** Haut de la plage (m au trait de côte) : au-delà, le pré ; en deçà, rien ne pousse que les oyats. */
export const BEACH_TOP = -27;

// Trait de côte : x moyen, ondulations [hauteur, fréquence, phase], avancées [m, milieu en z, largeur].
const COAST_X = 62;
const RIPPLES = [[2.6, 0.045, 0.6], [1.3, 0.11, 2]];
const POINTS = [[30, -82, 20], [20, 112, 26]];
// Au loin, la côte s'avance des deux côtés : la baie se referme (m, et pente).
const BAY = { from: 170, slope: 0.5 };
// Profil : distance au trait de côte → hauteur sur la mer (m). Presque plat là où les vagues viennent mourir.
const PROFILE = [[-24, 3], [-16, 2.15], [-9, 1.05], [-5, 0.46], [-2, 0.13], [0, 0], [3, -0.12], [8, -0.3], [14, -0.6], [25, -1.4], [45, -3.4], [90, -7.5], [160, -11]];
// Dunes : le long de la plage, sauf la trouée par où l'on descend ; le cap : un dos de rochers.
const DUNE = { at: -20, half: 7, height: 1.9 };
const GAP = { z: 4, half: 13 };
const HEAD = { at: -10, z: -82, long: 26, wide: 13, height: 4.6 };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (u) => Math.exp(-u * u);

/** x du trait de côte (m), à la hauteur z. */
export function shoreX(z) {
  let x = COAST_X;
  for (const [a, f, p] of RIPPLES) x += a * Math.sin(z * f + p);
  for (const [a, at, w] of POINTS) x += a * bump((z - at) / w);
  return x + Math.max(0, Math.abs(z) - BAY.from) * BAY.slope;
}

/** Hauteur (m) du sable ou du fond, au-dessus du niveau de la mer, à s mètres du trait de côte. */
export function beachProfile(s) {
  if (s <= PROFILE[0][0]) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) {
    const [s1, h1] = PROFILE[i];
    if (s > s1) continue;
    const [s0, h0] = PROFILE[i - 1];
    return h0 + (h1 - h0) * ((s - s0) / (s1 - s0));
  }
  return PROFILE.at(-1)[1];
}

/** Part de plage en (x, z) : 0 dans le pré, 1 sur le sable et sous l'eau. fray (−1 à 1) : le bord ondule. */
export function beachShare(x, z, fray = 0) {
  return smooth(BEACH_TOP - 2, BEACH_TOP + 5, x - shoreX(z) + fray * 3);
}

/** Part de rocher du cap en (x, z), de 0 à 1. */
export function headland(x, z) {
  const s = x - shoreX(z);
  return bump((z - HEAD.z) / HEAD.wide) * smooth(HEAD.at - HEAD.long, HEAD.at - 6, s) * (1 - smooth(1, 9, s));
}

/**
 * La côte posée sur un terrain : land, sa hauteur (m) sans la mer. isHome : à la ferme, tout ce qui est à l'ouest de
 * x = 38 garde sa place (constructions), et rien ne cache la vue.
 */
export function coastHeight(land, x, z, isHome = false) {
  const s = x - shoreX(z);
  const k = isHome ? smooth(38, 50, x) : smooth(-34, -20, s);
  if (k <= 0) return land;
  let h = SEA_LEVEL + beachProfile(s);
  if (!isHome) {
    const open = smooth(GAP.half * 0.6, GAP.half * 1.5, Math.abs(z - GAP.z));
    h += DUNE.height * bump((s - DUNE.at) / DUNE.half) * open * (0.75 + 0.35 * Math.sin(z * 0.16 + 1) * Math.sin(z * 0.047));
  }
  h += HEAD.height * headland(x, z);
  return land + (h - land) * k;
}

const f = (v) => v.toFixed(3);
/** GLSL : shoreX(z), et beachRise(s) (hauteur du sable sur la mer, de -9 à 45 m du trait de côte). */
export const SHORE_GLSL = `
float shoreX(float z) {
  float x = ${f(COAST_X)};
${RIPPLES.map(([a, w, p]) => `  x += ${f(a)} * sin(z * ${f(w)} + ${f(p)});`).join('\n')}
  vec2 u = (z - vec2(${POINTS.map((p) => f(p[1])).join(', ')})) / vec2(${POINTS.map((p) => f(p[2])).join(', ')});
  return x + dot(vec2(${POINTS.map((p) => f(p[0])).join(', ')}), exp(-u * u)) + max(0.0, abs(z) - ${f(BAY.from)}) * ${f(BAY.slope)};
}
float beachRise(float s) {
  float h = ${f(PROFILE[2][1])};
${PROFILE.slice(3, 11).map(([s1, h1], i) => {
    const [s0, h0] = PROFILE[i + 2];
    return `  h += ${f(h1 - h0)} * clamp((s - ${f(s0)}) / ${f(s1 - s0)}, 0.0, 1.0);`;
  }).join('\n')}
  return h;
}`;
