// Un nœud de crins pour le peigne du pansage (src/ui/minigames/pansage3d.js) : des mèches emmêlées de la couleur des
// crins, pas une pelote à facettes. Une icosphère aux sommets tirés au hasard se lisait de près en papier froissé gris
// (crins lavés de l'haflinger) ou en tache noire (frison). Ici : un cœur de crins tassés, lisse, allongé dans le sens
// des crins (qui pendent), couvert de brins fins qui descendent en vrille autour de lui comme une mèche tordue, et de
// quelques brins pris en travers (sans jour entre eux : des brins seuls, en l'air, se lisaient en fil de fer ; tous
// enroulés en travers, en pelote de laine), quelques brins qui s'en échappent vers le bas, chacun d'un ton un peu
// différent (crins plus clairs ou plus foncés) ; mats comme les crins.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { rng as seeded } from './textures.js';

/** Brins en vrille, brins pris en travers, brins qui pendent, points par brin, épaisseur d'un brin (× rayon du nœud). */
const KNOT = { twists: 30, cross: 7, strays: 7, points: 9, strand: 0.05, stray: 0.035, core: 0.86 };
/** Vrille d'un brin du haut en bas du nœud (demi-tours) : brin en vrille, brin pris en travers. */
const KNOT_TURN = { twist: [0.5, 1.1], cross: [2.2, 3.4] };
/** Élongation du nœud : en hauteur (le long des crins qui pendent), en profondeur. */
const KNOT_SHAPE = { tall: 1.35, deep: 0.7 };
/** Écart de ton entre deux brins (× la couleur des crins) et ombre au cœur du nœud. */
const KNOT_TONE = { spread: 0.16, core: 0.9 };

/** Un brin : un tube le long d'une courbe, coloré d'un seul ton (attribut color). */
function strandTube(points, radius, tone) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, points.length * 4, radius, 5, false);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  const p = geo.attributes.position;
  for (let i = 0; i < n; i++) {
    // (au cœur du nœud, dans l'ombre des brins voisins ; dehors, la lumière)
    const d = Math.min(1, Math.hypot(p.getX(i), p.getY(i) / KNOT_SHAPE.tall, p.getZ(i) / KNOT_SHAPE.deep));
    const k = tone * (KNOT_TONE.core + (1 - KNOT_TONE.core) * d);
    colors.set([k, k, k], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.deleteAttribute('uv');
  return geo;
}

/**
 * Un brin posé sur le cœur (un peu dedans, un peu dehors : des brins tassés, pas une coquille lisse), qui tourne
 * autour de lui de turn demi-tours ; en vrille, il le parcourt du haut en bas ; pris en travers, d'une hauteur à une
 * autre au hasard.
 */
function strandPoints(r, [t0, t1], fullLength) {
  const pts = [];
  const a0 = r() * Math.PI * 2;
  const turn = (r() < 0.5 ? -1 : 1) * (t0 + r() * (t1 - t0));
  const y0 = fullLength ? 0.95 : (r() * 2 - 1) * 0.9;
  const y1 = fullLength ? -0.95 : (r() * 2 - 1) * 0.9;
  for (let i = 0; i < KNOT.points; i++) {
    const t = i / (KNOT.points - 1);
    const a = a0 + turn * Math.PI * t;
    const y = y0 + (y1 - y0) * t + (r() - 0.5) * 0.12;
    const ring = Math.sqrt(Math.max(0.03, 1 - y * y)) * KNOT.core * (0.98 + r() * 0.1);
    pts.push(new THREE.Vector3(Math.cos(a) * ring, y * KNOT_SHAPE.tall * KNOT.core, Math.sin(a) * ring * KNOT_SHAPE.deep));
  }
  return pts;
}

/** Le cœur du nœud : crins tassés, un ellipsoïde lisse un peu plus sombre (dans l'ombre des brins). */
function coreGeometry(tone) {
  const geo = new THREE.SphereGeometry(KNOT.core * 0.97, 20, 14);
  geo.scale(1, KNOT_SHAPE.tall, KNOT_SHAPE.deep);
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(tone * KNOT_TONE.core), 3));
  geo.deleteAttribute('uv');
  return geo;
}

/** Un brin échappé : il part du nœud et pend, un peu ondulé. */
function strayPoints(r) {
  const x0 = (r() * 2 - 1) * 0.5;
  const z0 = (r() * 2 - 1) * 0.3;
  const len = 1.2 + r() * 0.9;
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    pts.push(new THREE.Vector3(x0 + Math.sin(t * 4 + x0 * 7) * 0.12, -0.3 - t * len, z0 + Math.cos(t * 3 + z0 * 5) * 0.08));
  }
  return pts;
}

/** Géométrie du nœud (rayon 1, crins vers le bas : y négatif), couleurs par sommet. */
export function knotGeometry(seed = 4) {
  const r = seeded(seed);
  const tone = () => 1 + (r() * 2 - 1) * KNOT_TONE.spread;
  const parts = [coreGeometry(1)];
  for (let i = 0; i < KNOT.twists; i++) parts.push(strandTube(strandPoints(r, KNOT_TURN.twist, true), KNOT.strand * (0.8 + r() * 0.4), tone()));
  for (let i = 0; i < KNOT.cross; i++) parts.push(strandTube(strandPoints(r, KNOT_TURN.cross, false), KNOT.strand * (0.8 + r() * 0.4), tone()));
  for (let i = 0; i < KNOT.strays; i++) parts.push(strandTube(strayPoints(r), KNOT.stray, tone()));
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Couleur du nœud au rendu : les crins sont éclairés par leurs normales « de volume » et leurs reflets (horseCoat.js,
 * maneMaterial), un nœud de la même couleur brute sortait plus sombre qu'eux (tache noire dans la crinière du frison,
 * pelote gris-vert dans les crins lavés de l'haflinger) : crins presque noirs relevés vers un noir brun, et un peu de
 * lumière propre (part de la couleur).
 */
const KNOT_LIGHT = { darkLum: 0.12, darkFloor: 0x3a3532, darkLift: 0.6, glow: 0.3, rough: 0.62 };

/** Matière du nœud : la couleur des crins (sRGB), comme eux au rendu, nuancée brin par brin. */
export function knotMaterial(maneHex) {
  const color = new THREE.Color(maneHex);
  const lum = (((maneHex >> 16) & 255) * 0.2126 + ((maneHex >> 8) & 255) * 0.7152 + (maneHex & 255) * 0.0722) / 255;
  if (lum < KNOT_LIGHT.darkLum) color.lerp(new THREE.Color(KNOT_LIGHT.darkFloor), KNOT_LIGHT.darkLift);
  return new THREE.MeshStandardMaterial({
    color, vertexColors: true, roughness: KNOT_LIGHT.rough, emissive: color.clone().multiplyScalar(KNOT_LIGHT.glow),
  });
}
