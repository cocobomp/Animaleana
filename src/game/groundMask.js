// Carte fine du sol autour de la ferme (une texture de 256 à 512 px) : où le sol est tassé (cour, chemins, tour des
// bâtiments), s'il est en gravier ou en terre, et l'ombre de contact au pied des murs. Les sommets du terrain sont
// espacés de 2,5 m : trop peu pour un chemin net ou une ombre au ras d'un mur ; le shader du sol lit cette carte.

import * as THREE from 'three';
import { noise3 } from './models/shapes.js';

// Marge autour des bâtiments et des chemins (m), taille de la carte (px) selon la qualité.
const MARGIN = 8;
const SIZE = { high: 512, low: 320 };
// Ombre de contact : au pied du mur, la lumière du ciel tombe à AO_FLOOR ; elle revient à AO_REACH m du mur.
const AO_FLOOR = 0.6;
const AO_REACH = 2.2;

// En dessous de cette part, le sol n'est pas tassé du tout.
const BARE = 0.08;
// Ornières : deux traces de roues par chemin (écart au milieu et demi-largeur, m) et une boucle dans la cour (rayon, m).
const RUT = { side: 0.72, half: 0.34, loop: 8.6 };
// Entre les ornières d'un chemin de terre, l'herbe repousse : demi-largeur de la bande (m), part d'herbe au plus.
const CROWN = { half: 0.44, grass: 0.9 };

// Au pied des murs, ni les pas ni les roues ne passent : l'herbe folle reprend le gravier, par plaques (distances au mur, m).
const WEEDS = { inside: -0.15, full: 0.3, reach: 0.85 };
// Au pied des clôtures, des troncs et des pierres : un peu d'ombre (lumière gardée au contact), sur tant de mètres ;
// l'herbe qu'on n'y fauche pas y monte (models/nearGrass.js).
const FOOT = { light: 0.78, reach: 0.75 };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Rectangle (x0, z0, x1, z1) qui couvre les bâtiments et les chemins, avec une marge. */
function bounds(world) {
  let x0 = -24;
  let z0 = -24;
  let x1 = 24;
  let z1 = 24;
  for (const f of world.footprints ?? []) {
    x0 = Math.min(x0, f.x - f.hw);
    x1 = Math.max(x1, f.x + f.hw);
    z0 = Math.min(z0, f.z - f.hd);
    z1 = Math.max(z1, f.z + f.hd);
  }
  for (const p of world.paths ?? []) {
    x0 = Math.min(x0, p.x0, p.x1);
    x1 = Math.max(x1, p.x0, p.x1);
    z0 = Math.min(z0, p.z0, p.z1);
    z1 = Math.max(z1, p.z0, p.z1);
  }
  return { x0: x0 - MARGIN, z0: z0 - MARGIN, x1: x1 + MARGIN, z1: z1 + MARGIN };
}

/** Distance (m) d'un point au plus proche rectangle de bâtiment (négative dedans). */
function wallDistance(world, x, z) {
  let d = Infinity;
  for (const f of world.footprints ?? []) {
    const dx = Math.abs(x - f.x) - f.hw;
    const dz = Math.abs(z - f.z) - f.hd;
    const out = Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
    d = Math.min(d, out + Math.min(Math.max(dx, dz), 0));
  }
  return d;
}

/** Part d'herbe folle au pied d'un mur, à wall m de lui : par plaques, jamais dans le bâtiment. */
function weedsAt(x, z, wall) {
  if (wall < WEEDS.inside || wall > WEEDS.reach) return 0;
  return (1 - smooth(WEEDS.full, WEEDS.reach, wall)) * smooth(0.36, 0.5, noise3(x * 0.55, z * 0.55 + 3, 6.6));
}

/** Ornières en (x, z), de 0 à 1 : là où passent les roues, la terre est creusée, sombre et nue. lane : distance (m) au milieu du chemin. */
function rutAt(world, x, z, lane) {
  const sway = (noise3(x * 0.12, z * 0.12, 4.4) - 0.5) * 1.6;
  let rut = 0;
  const mark = (d, fade) => {
    rut = Math.max(rut, (1 - smooth(0, RUT.half, Math.abs(Math.abs(d + sway) - RUT.side))) * fade);
  };
  if (lane < Infinity) rut = 1 - smooth(0, RUT.half, Math.abs(lane - RUT.side));
  mark(Math.hypot(x, z) - RUT.loop, 0.8);
  // (effacées par endroits)
  return rut * smooth(0.3, 0.55, noise3(x * 0.3 + 9, z * 0.3, 7.7));
}

/**
 * Ce que le sol est en (x, z) : packed (0 à 1, déjà « vu » : bords irréguliers compris), gravel (part de gravier dans
 * le sol tassé, le reste est de la terre), ao (1 : rien ne cache le ciel) et tone (0 à 1 : terre sombre ou claire). Les parts viennent de world.groundParts.
 */
export function groundSample(world, x, z) {
  const { yard, apron, path, lane = Infinity } = world.groundParts(x, z);
  const w = Math.max(yard, apron, path);
  const wall = wallDistance(world, x, z);
  const ao = AO_FLOOR + (1 - AO_FLOOR) * smooth(0, AO_REACH, wall);
  if (w < BARE) return { packed: 0, gravel: 0, ao, tone: 0.5 }; // (le pré : rien d'autre à calculer)
  // Bord irrégulier, plus fin que les sommets : des touffes d'herbe mordent sur le chemin.
  const edge = noise3(x * 0.9, z * 0.9, 2.3) * 0.55 + noise3(x * 0.23, z * 0.23, 6.1) * 0.45;
  let packed = smooth(0.12, 0.62, w * (0.5 + edge));
  // Dans la cour, des plaques d'herbe rase repoussent entre les passages (grandes et petites), sauf sur les chemins.
  const patch = noise3(x * 0.11 + 3, z * 0.11, 9.4) * 0.7 + noise3(x * 0.37, z * 0.37 + 5, 4.2) * 0.3;
  packed *= 1 - smooth(0.5, 0.64, patch) * (1 - smooth(0.4, 0.9, Math.max(apron, path))) * 0.9;
  // Terre battue : les chemins et les ornières ; gravier : une bande au pied des murs, et de larges plaques dans la cour.
  const gravelSide = apron - Math.max(yard, path) * 0.8;
  const spots = noise3(x * 0.09, z * 0.09 + 11, 1.2);
  const rut = rutAt(world, x, z, lane);
  const gravel = Math.max(smooth(0.05, 0.3, gravelSide), smooth(0.42, 0.62, spots) * 0.75 * smooth(0, 0.3, yard)) * (1 - rut * 0.7);
  // Teinte du sol tassé : terre plus sombre et humide par endroits, poussière claire ailleurs (pas d'aplat uniforme).
  const tone = noise3(x * 0.06 + 7, z * 0.06, 3.3) * 0.65 + noise3(x * 0.21, z * 0.21 + 2, 5.7) * 0.35;
  packed = Math.max(packed, rut * smooth(0.25, 0.6, w));
  // (une bande d'herbe au milieu des chemins, hors de la cour ; elle manque par endroits)
  const crown = (1 - smooth(CROWN.half * 0.5, CROWN.half, lane)) * (1 - smooth(0.1, 0.4, Math.max(yard, apron)));
  packed *= 1 - crown * CROWN.grass * smooth(0.36, 0.5, noise3(x * 0.35 + 4, z * 0.35, 8.8));
  // (sauf au bout d'un chemin : il mène à une porte)
  packed *= 1 - weedsAt(x, z, wall) * (1 - smooth(0.2, 0.5, path));
  return { packed, gravel, ao, tone: tone * (1 - rut * 0.75) };
}

/**
 * La carte : texture RGBA (R : sol tassé, G : gravier, B : ombre de contact, A : teinte du sol tassé) et son rectangle dans le monde
 * (rect : x0, z0, 1 / largeur, 1 / profondeur, pour le shader).
 */
export function buildGroundMask(world, quality) {
  const b = bounds(world);
  const n = SIZE[quality] ?? SIZE.low;
  const data = new Uint8Array(n * n * 4);
  const sx = (b.x1 - b.x0) / (n - 1);
  const sz = (b.z1 - b.z0) / (n - 1);
  for (let j = 0; j < n; j++) {
    const z = b.z0 + j * sz;
    for (let i = 0; i < n; i++) {
      const x = b.x0 + i * sx;
      const s = groundSample(world, x, z);
      const k = (j * n + i) * 4;
      data[k] = Math.round(s.packed * 255);
      data[k + 1] = Math.round(s.gravel * 255);
      data[k + 2] = Math.round(s.ao * 255);
      data[k + 3] = Math.round(s.tone * 255);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  const rect = new THREE.Vector4(b.x0, b.z0, 1 / (b.x1 - b.x0), 1 / (b.z1 - b.z0));
  return { texture: tex, rect };
}

/** Assombrit la carte au pied de ce qui est planté au sol : feet, des rectangles { x, z, hw, hd } (clôtures, troncs, pierres). */
export function shadeFeet({ texture, rect }, feet) {
  const { data, width: n } = texture.image;
  const step = [1 / rect.z / (n - 1), 1 / rect.w / (n - 1)];
  const span = (at, half, from, size) => [Math.max(0, Math.ceil((at - half - FOOT.reach - from) / size)), Math.min(n - 1, Math.floor((at + half + FOOT.reach - from) / size))];
  for (const f of feet) {
    const [i0, i1] = span(f.x, f.hw, rect.x, step[0]);
    const [j0, j1] = span(f.z, f.hd, rect.y, step[1]);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const away = Math.hypot(Math.max(0, Math.abs(rect.x + i * step[0] - f.x) - f.hw), Math.max(0, Math.abs(rect.y + j * step[1] - f.z) - f.hd));
        const k = (j * n + i) * 4 + 2;
        data[k] = Math.min(data[k], Math.round((FOOT.light + (1 - FOOT.light) * smooth(0, FOOT.reach, away)) * 255));
      }
    }
  }
  texture.needsUpdate = true;
}
