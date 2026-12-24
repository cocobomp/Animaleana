// Le dessous d'un sabot, sculpté d'une pièce : la paroi de corne, la ligne blanche, la sole creuse, les barres, la
// fourchette, ses deux lacunes et son sillon. Rayon 1 (le sabot) ; pince en +x, talons en -x ; +y : là où il touche le
// sol. hoof.js le pose sous le pied.

import * as THREE from 'three';

import { polarMesh } from './polarMesh.js';
import { canvasTex, rng } from './textures.js';

/** Les anneaux du maillage (part du contour) : serrés à la ligne blanche et au bord, plus lâches au milieu. */
const AROUND = 144;
const MIDDLE_RINGS = 26;
const RIM_RINGS = [0.8, 0.82, 0.835, 0.85, 0.865, 0.88, 0.91, 0.945, 0.97, 0.99, 1];
/** Puis le flanc du sabot : [part du contour, hauteur]. */
const SIDE = [[1.014, 0.045], [1.022, 0.015], [1.026, -0.05], [1.022, -0.15]];

const WALL = { inner: 0.868, top: 0.075, round: 0.03 };
const LINE = { inner: 0.836, deep: 0.02 };
const DISH = { rim: 0.05, deep: 0.17 };
const BAR = { from: [-0.72, 0.53], to: [0.02, 0.22], high: 0.13, half: 0.055 };
const FROG = { heel: -0.74, apex: 0.38, half: 0.36, high: 0.085, low: -0.035, dome: 0.06 };
const GROOVE = { half: 0.07, deep: 0.11, heel: 0.09 };
const CLEFT = { half: 0.05, deep: 0.14, from: -0.02, to: -0.42 };
/** Le creux entre les deux talons (part du rayon, et son demi-angle, rad). */
const NOTCH = { deep: 0.24, half: 0.4 };
/** Entre les deux talons, pas de paroi : la fourchette passe. */
const HEELS = { from: 0.33, to: 0.46 };

const COLOR = {
  wall: new THREE.Color(0x574a3e), wallEdge: new THREE.Color(0x3f352d), line: new THREE.Color(0xd9c69c),
  sole: new THREE.Color(0xb09d80), flake: new THREE.Color(0x8b7860), frog: new THREE.Color(0x6d6055), deep: new THREE.Color(0x2b231d),
};

/** Le grain de la corne : taches douces, écailles, fines fentes. */
const GRAIN = { size: 256, clouds: 150, flakes: 260, cracks: 90 };

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, k) => a + (b - a) * k;
const bell = (d, half) => Math.exp(-((d / half) ** 2));

/** Un point du contour (angle depuis la pince) : presque rond, les talons droits, un creux entre eux. */
export function outlineAt(angle) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const fromHeels = Math.PI - Math.abs(((angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const x = c * (c > 0 ? 1.05 : 0.95) + NOTCH.deep * bell(fromHeels, NOTCH.half);
  return { x, z: s * 0.96 * (1 + 0.05 * smooth(0.3, 0.7, -x)) };
}

/** Un relief doux et irrégulier (-1 à 1), sans hasard : toujours le même pied. */
const ripple = (x, z) => 0.5 * Math.sin(x * 9.1 + Math.sin(z * 7.3) * 1.7) + 0.5 * Math.sin(z * 11.7 - x * 4.3 + Math.sin(x * 13.1));

/** La distance au segment d'une barre, et où l'on est le long d'elle (0 au talon, 1 au bout). */
function barAt(x, z) {
  const [[ax, az], [bx, bz]] = [BAR.from, BAR.to];
  const [dx, dz] = [bx - ax, bz - az];
  const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
  return { along: t, d: Math.hypot(x - ax - dx * t, z - az - dz * t) };
}

/** Ce qu'il y a en (x, z), à la part k du contour : chaque morceau, de 0 à 1. */
function partsAt(x, z, k) {
  const side = Math.abs(z);
  const back = smooth(-0.45, -0.66, x);
  const closed = lerp(1, smooth(HEELS.from, HEELS.to, side), back);
  const u = clamp01((FROG.apex - x) / (FROG.apex - FROG.heel));
  const width = FROG.half * u ** 0.72;
  const out = side - width;
  const bar = barAt(x, side);
  return {
    u, side, width, closed,
    wall: smooth(LINE.inner + 0.02, WALL.inner, k) * closed,
    line: smooth(LINE.inner - 0.012, LINE.inner, k) * (1 - smooth(LINE.inner + 0.02, WALL.inner, k)) * closed,
    frog: 1 - smooth(-0.045, 0.02, out),
    groove: bell(Math.max(0, out), GROOVE.half) * smooth(FROG.apex + 0.1, FROG.apex - 0.12, x),
    cleft: bell(z, CLEFT.half) * smooth(CLEFT.from, CLEFT.to, x),
    bar: bell(bar.d, BAR.half) * (1 - bar.along) ** 0.6 * (1 - smooth(-0.02, 0.05, -out)),
  };
}

function heightAt(x, z, k, p) {
  const rough = ripple(x, z);
  const dish = DISH.rim - DISH.deep * (1 - Math.min(1, k / LINE.inner) ** 2.4) + 0.012 * rough;
  const sole = dish - p.groove * (GROOVE.deep + GROOVE.heel * p.u) + p.bar * BAR.high - p.line * LINE.deep;
  const across = p.width > 0 ? Math.min(1, p.side / p.width) : 1;
  const frog = lerp(FROG.low, FROG.high, p.u) - FROG.dome * across ** 3 - p.cleft * CLEFT.deep + 0.006 * rough;
  const wall = WALL.top - WALL.round * smooth(0.93, 1, k) ** 2;
  return lerp(lerp(sole, frog, p.frog), wall, p.wall);
}

function colorAt(x, z, k, p, out) {
  const flakes = smooth(-0.2, 0.9, ripple(x * 1.7 + 3, z * 1.9 - 1));
  out.copy(COLOR.sole).lerp(COLOR.flake, 0.75 * flakes);
  out.lerp(COLOR.wall, 0.8 * p.bar);
  out.lerp(COLOR.frog, p.frog);
  out.lerp(COLOR.line, p.line);
  // (la corne pousse en couches : de fins anneaux, plus sombres dehors)
  out.lerp(COLOR.wall, p.wall);
  if (p.wall > 0.5) out.lerp(COLOR.wallEdge, clamp01(smooth(0.9, 1, k) * 0.8 + 0.18 * Math.sin(k * 260)));
  const shade = Math.max(0.85 * p.groove * (1 - p.frog), 0.95 * p.cleft * p.frog);
  return out.lerp(COLOR.deep, shade * (1 - p.wall));
}

/** Le dessous du sabot (couleurs aux sommets ; uv à plat : 1 = le rayon). */
export function soleGeometry() {
  const middle = Array.from({ length: MIDDLE_RINGS }, (_, i) => ((i + 1) / (MIDDLE_RINGS + 1)) * RIM_RINGS[0]);
  const tint = new THREE.Color();
  return polarMesh({
    around: AROUND, rings: [...middle, ...RIM_RINGS], outline: outlineAt,
    surface: (x, z, k) => {
      const p = partsAt(x, z, k);
      return { y: heightAt(x, z, k, p), color: colorAt(x, z, k, p, tint) };
    },
    skirt: SIDE.map(([k, y]) => (edge) => ({ x: edge.x * k, y, z: edge.z * k, color: COLOR.wallEdge })),
  });
}

function hornGrain(x) {
  const { size, clouds, flakes, cracks } = GRAIN;
  const r = rng(13);
  x.fillStyle = '#d6d2cc';
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < clouds + flakes; i++) {
    const isCloud = i < clouds;
    const rad = isCloud ? 14 + r() * 26 : 2 + r() * 7;
    const alpha = isCloud ? 0.07 : 0.16;
    x.fillStyle = r() < 0.5 ? `rgba(255,255,250,${alpha})` : `rgba(74,60,46,${alpha})`;
    x.beginPath();
    x.ellipse(r() * size, r() * size, rad, rad * (0.35 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
    x.fill();
  }
  for (let i = 0; i < cracks; i++) {
    let [u, w, a] = [r() * size, r() * size, r() * Math.PI * 2];
    x.strokeStyle = `rgba(52,40,30,${0.15 + r() * 0.3})`;
    x.lineWidth = 0.5 + r() * 0.8;
    x.beginPath();
    x.moveTo(u, w);
    for (let k = 0; k < 4; k++) {
      a += (r() - 0.5) * 1.1;
      u += Math.cos(a) * 5;
      w += Math.sin(a) * 5;
      x.lineTo(u, w);
    }
    x.stroke();
  }
}

export const hornGrainTexture = () => canvasTex(GRAIN.size, GRAIN.size, hornGrain, { key: 'hoofHorn' });

/** La corne : les couleurs du maillage, le même grain en couleur et en relief. keep : ce qu'on crée, à libérer. */
export function hornMaterial(keep) {
  const map = keep(hornGrainTexture());
  return keep(new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: map, bumpScale: 3, roughness: 0.8 }));
}
