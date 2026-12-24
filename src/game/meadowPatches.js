// Les plaques du pré, la même règle pour tout ce qui le montre (le sol, le tapis de brins, les touffes) : hautes herbes
// en épis, herbe broutée à ras, prés de fauche et leurs andains de foin, taches de trèfle. La carte (groundSnow.js,
// canaux B et A) est tirée une fois pour tous les lieux ; les couleurs viennent de la saison (MEADOW_LOOK).

import * as THREE from 'three';

import { layeredNoise, valueNoise } from './valueNoise.js';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Hauteur de l'herbe (0 : à ras, 0,5 : le pré, 1 : en épis).
const PLAIN = 0.5;
const GRAZED = 0.1;
// Plaques : [échelle (par m), part] de chaque bruit ; les hautes herbes et l'herbe rase naissent à ses extrêmes.
const PATCHES = [[0.027, 0.44], [0.075, 0.32], [0.2, 0.18], [0.45, 0.06]];
const TALL_FROM = [0.55, 0.74];
const SHORT_FROM = [0.47, 0.36];
// (rien de plus fin que deux pixels de la carte : au loin, on verrait son quadrillage ; le détail du sol s'en charge)
const CLOVER = [[0.075, 0.5], [0.2, 0.36], [0.42, 0.14]];
const CLOVER_FROM = [0.53, 0.72];
// Prés de fauche : centre, demi-côtés (m), orientation (radians) ; au large de la cour, là où l'on regarde au loin.
const HAYFIELDS = [
  { x: -13, z: 78, hw: 18, hd: 22, turn: 0.22 },
  { x: 72, z: -2, hw: 21, hd: 32, turn: -0.14 },
  { x: -66, z: -40, hw: 20, hd: 15, turn: 0.9 },
];
// Andains : écart entre deux rangs de foin (m) et demi-largeur d'un rang (part de l'écart).
// (height : de l'herbe un peu plus haute, à peine plus sombre ; jusqu'aux épis, chaque rang était cerné de deux traits verts
// et le pré, de loin, devenait un labyrinthe)
const WINDROW = { step: 5, half: 0.2, height: 0.34 };
const FIELD_RIM = 2.5; // (m : le bord du pré de fauche ondule d'autant)

/** Un pré de fauche en (x, z) : { cut (0 à 1 : fauché), row (0 à 1 : sur un andain) }, ou null au-dehors. */
function hayfield(f, x, z) {
  const [c, s] = [Math.cos(f.turn), Math.sin(f.turn)];
  const across = (x - f.x) * c - (z - f.z) * s;
  const along = (x - f.x) * s + (z - f.z) * c;
  const wobble = (valueNoise(x * 0.14 + 3, z * 0.14 + 8) - 0.5) * 2 * FIELD_RIM;
  const cut = smooth(-0.6, 0.9, Math.min(f.hw - Math.abs(across), f.hd - Math.abs(along)) + wobble);
  if (cut <= 0) return null;
  const u = across / WINDROW.step + (valueNoise(along * 0.09 + 5, f.x) - 0.5) * 0.35;
  const off = Math.abs(u - Math.round(u));
  const lumps = 0.65 + 0.35 * valueNoise(along * 0.7, Math.round(u) * 3.1);
  return { cut, row: (1 - smooth(WINDROW.half * 0.7, WINDROW.half * 1.5, off)) * lumps };
}

/** Un pré de fauche en (x, z) ? Son herbe est coupée : rien n'y monte en épis. */
export const isMown = (x, z) => HAYFIELDS.some((f) => hayfield(f, x, z));

/** Le pré en (x, z) : { height (hauteur de l'herbe, 0 à 1), clover (0 à 1 : trèfle) }. */
export function meadowPlace(x, z) {
  const wide = layeredNoise(x, z, PATCHES);
  let height = PLAIN + (1 - PLAIN) * smooth(...TALL_FROM, wide) - (PLAIN - GRAZED) * smooth(...SHORT_FROM, wide);
  for (const f of HAYFIELDS) {
    const hay = hayfield(f, x, z);
    if (hay) height += (GRAZED + (WINDROW.height - GRAZED) * hay.row - height) * hay.cut;
  }
  return { height, clover: smooth(...CLOVER_FROM, layeredNoise(x + 300, z + 120, CLOVER)) };
}

const rgb = (hex) => new THREE.Color(hex);
/**
 * Couleurs des hautes herbes et du foin selon la saison (tall) et la part qu'elles prennent (ears) ; relief : hauteur (m)
 * des hautes herbes que la lumière dessine. L'hiver, le pré est ras et terne.
 */
export const MEADOW_LOOK = {
  spring: { tall: rgb(0x7f9048), ears: 0.45, relief: 0.4 },
  summer: { tall: rgb(0x8c8650), ears: 0.6, relief: 0.5 },
  autumn: { tall: rgb(0x8f7a4a), ears: 0.6, relief: 0.45 },
  winter: { tall: rgb(0x8f8258), ears: 0.5, relief: 0.25 },
};

// Teintes (sur la couleur du pré) : herbe grasse, herbe sèche, herbe rase, trèfle, sente ; puis, à hauteur d'œil, les
// touffes drues et sombres et les plaques jaunies d'un à trois mètres ; vert un peu moins cru d'autant.
const TINT = {
  lush: [0.66, 0.57, 0.23], dry: [0.96, 0.74, 0.35], short: [1.12, 0.92, 0.42], clover: [0.46, 0.52, 0.24], trail: [1.1, 0.82, 0.5],
  rank: [0.4, 0.44, 0.17], straw: [1.34, 0.94, 0.46],
};
/** La teinte moyenne du pré (à multiplier par sa couleur), pour ce qui y pousse d'une seule couleur (herbe au pied des clôtures). */
export const MEADOW_MEAN = new THREE.Color().setRGB(...TINT.lush.map((v, i) => (v + TINT.dry[i]) / 2));
const RANK_SHARE = 0.75;
const STRAW_SHARE = 0.6;
const VIVID = 0.9;
const v3 = (a) => `vec3(${a.map((v) => v.toFixed(3)).join(', ')})`;

/**
 * GLSL : meadowTint(pré, détail à 5 m, détail à 14 m, détail à 53 m, carte) — la couleur de l'herbe vue d'ici : c'est la même pour le
 * sol et pour les brins qui le couvrent, sinon le tapis d'herbe se découpe sur le pré.
 */
export const MEADOW_TINT = `
uniform vec3 uTall;
uniform float uEars;
vec3 meadowTint(vec3 meadow, vec4 fine, vec4 mid, vec4 wide, vec4 place) {
  vec3 tint = mix(${v3(TINT.lush)}, ${v3(TINT.dry)}, smoothstep(0.25, 0.75, wide.r * 0.6 + mid.r * 0.4));
  tint = mix(tint, ${v3(TINT.short)}, smoothstep(0.42, 0.12, place.b) * 0.8);
  tint = mix(tint, ${v3(TINT.clover)}, smoothstep(0.2, 0.8, place.a + (mid.g - 0.5) * 0.6) * smoothstep(0.75, 0.5, place.b) * 0.8);
  float patchy = fine.r * 0.5 + mid.r * 0.5;
  tint = mix(tint, ${v3(TINT.rank)}, smoothstep(0.52, 0.62, patchy) * ${RANK_SHARE.toFixed(2)});
  tint = mix(tint, ${v3(TINT.straw)}, smoothstep(0.47, 0.37, patchy + (wide.g - 0.47) * 0.3) * ${STRAW_SHARE.toFixed(2)});
  tint = mix(tint, ${v3(TINT.trail)}, place.g * 0.7);
  vec3 c = meadow * tint * (1.0 + (mid.r - 0.5) * 0.6 + (wide.r - 0.5) * 0.8);
  c = mix(c, uTall * (0.8 + mid.g * 0.4), smoothstep(0.55, 1.0, place.b) * uEars);
  return mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, ${VIVID.toFixed(2)});
}`;

/** Les réglages de meadowTint pour une matière, selon la saison. */
export function meadowUniforms(season) {
  const look = MEADOW_LOOK[season] ?? MEADOW_LOOK.summer;
  return { uTall: { value: look.tall }, uEars: { value: look.ears } };
}

const _tint = new THREE.Color();
/** Comme meadowTint, sans le détail fin : change la couleur du pré c en celle qu'on voit en (x, z). Pour les touffes. */
export function tintMeadow(c, x, z, season) {
  const look = MEADOW_LOOK[season] ?? MEADOW_LOOK.summer;
  const { height, clover } = meadowPlace(x, z);
  const mixIn = (list, k) => _tint.lerp({ r: list[0], g: list[1], b: list[2] }, k);
  _tint.copy(MEADOW_MEAN);
  mixIn(TINT.short, smooth(0.42, 0.12, height) * 0.8);
  mixIn(TINT.clover, clover * smooth(0.75, 0.5, height) * 0.8);
  c.multiply(_tint).lerp(look.tall, smooth(0.55, 1, height) * look.ears);
  const grey = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  return c.lerp(_tint.setRGB(grey, grey, grey), 1 - VIVID);
}
