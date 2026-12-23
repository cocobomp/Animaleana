// Arbres en feuilles, sapins et arbustes réalistes, faits par le code. Le feuillu : la ramure de l'hiver (bareTree.js),
// couverte de rameaux de petites feuilles ; on voit le ciel entre les masses, les branches dedans, et l'arbre garde la
// même silhouette toute l'année. Le sapin : des étages de palmes retombantes, plus courtes vers la cime, rondes vues
// d'en haut. Le tout en cartes transparentes instanciées (un appel par forme), éclairées comme un volume : normales vers
// l'extérieur, cœur sombre, feuilles qui laissent passer le soleil à contre-jour.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx, keepFrameAlpha } from '../gfx.js';
import { bareTreeGeometry, barkMaterial, treeInstances, TREE_SHAPES } from './bareTree.js';
import { keepCrownAtDistance } from './foliageAlpha.js';
import { foliageTexture } from './foliageTextures.js';
import { addWind } from './nature.js';
import { noise3 } from './shapes.js';
import { snowCap } from './snowCap.js';

// Détail d'un feuillu : niveaux de branches (bareTree.js), nombre de rameaux et leur taille (m).
const LEAFY = {
  near: { level: 3, cards: 230, size: 1.6 },
  far: { level: 2, cards: 80, size: 2.6 },
};
// Les rameaux pendent sous leur branche, jusqu'à DROOP m : la couronne descend autour du fût.
const DROOP = 2.6;
// Masses de feuillage : chaque rameau pousse au plus dense de MASS_TRIES places (un bruit de MASS_FREQ par m) ; les plus
// denses débordent de MASS_REACH m : des bouquets et des trouées, pas une boule.
const MASS_TRIES = 3;
const MASS_FREQ = 0.62;
const MASS_REACH = 1.5;
// Sapin : hauteur et rayon (m), étages et palmes par étage.
const FIR = { height: 9.2, radius: 2.3, near: { rows: 22, fronds: 8 }, far: { rows: 17, fronds: 6 } };
const FIR_SHAPES = 2;
// Arbuste : rameaux en dôme (m).
const SHRUB = { height: 1.15, cards: 34, size: 0.72 };
// Ombre au cœur du feuillage (0 : noir).
const CORE_SHADE = 0.42;
// Lumière du soleil qui traverse les feuilles quand on regarde vers lui.
const TRANSLUCENCY = 0.16;
// L'image des feuilles est un peu sombre (ombres entre les feuilles) : la teinte de la saison est relevée d'autant.
const LEAF_LIGHT = new THREE.Color(1.45, 1.4, 1.3);
const SNOW_LEAF = 0.35;
// (le sapin enneigé laisse voir son vert sous la neige)
const SNOW_ON_FIR = { threshold: 0.55, amount: 0.78, grain: 3.6, wear: 0.95, most: 0.62 };

const cache = new Map();

/** Accumule des cartes (positions, normales, uv, couleurs) puis en fait une géométrie. */
class Cards {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }

  /** Une carte : ses quatre coins (v, dans l'ordre bas gauche, bas droit, haut droit, haut gauche), normale(p) et clarté(p). */
  quad(corners, uvs, normalOf, shadeOf) {
    const base = this.pos.length / 3;
    corners.forEach((p, i) => {
      const n = normalOf(p);
      const s = shadeOf(p, i);
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(...uvs[i]);
      this.col.push(s, s, s);
    });
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    geo.computeBoundingSphere();
    return geo;
  }
}

const SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Une grappe de feuilles carrée, centrée en at, tournée au hasard mais plutôt vers dir. */
function clump(cards, rng, { at, dir, size, normalOf, shadeOf }) {
  const n = dir.clone().add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(1.9)).normalize();
  const u = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const s = (size * (0.75 + rng() * 0.5)) / 2;
  const corner = (a, b) => at.clone().addScaledVector(u, a * s).addScaledVector(v, b * s);
  cards.quad([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], SQUARE, normalOf, shadeOf);
}

/** Le feuillage d'un feuillu de forme variant (detail : 'near' ou 'far'). */
function crownGeometry(variant, detail) {
  const key = `crown-${variant}-${detail}`;
  if (cache.has(key)) return cache.get(key);
  const { level, cards: count, size } = LEAFY[detail];
  const rng = mulberry32(variant * 71 + 19);
  const tips = bareTreeGeometry(variant, level).userData.tips;
  const box = new THREE.Box3().setFromPoints(tips);
  const center = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  center.y -= half.y * 0.25; // (éclairée d'en haut : les normales s'ouvrent depuis le bas de la couronne)
  const out = new THREE.Vector3();
  const spread = (p) => out.set((p.x - center.x) / half.x, (p.y - center.y) / (half.y * 1.25), (p.z - center.z) / half.z);
  const normalOf = (p) => spread(p).clone().normalize();
  const shadeOf = (p) => {
    const far = Math.min(1, spread(p).length());
    const up = THREE.MathUtils.clamp((p.y - box.min.y) / (half.y * 2), 0, 1);
    const patch = 1 + (noise3(p.x * 0.9 + variant * 9, p.y * 0.9, p.z * 0.9) - 0.5) * 0.45;
    return (CORE_SHADE + (1 - CORE_SHADE) * (0.55 * far * far + 0.45 * up)) * patch;
  };
  const cards = new Cards();
  for (let i = 0; i < count; i++) {
    let at = null;
    let mass = -1;
    for (let k = 0; k < MASS_TRIES; k++) {
      const tip = tips[Math.floor(((i + rng()) / count) * tips.length + k * 7) % tips.length];
      const p = tip.clone().add(new THREE.Vector3((rng() - 0.5) * 1.1, 0.35 - Math.pow(rng(), 1.6) * DROOP, (rng() - 0.5) * 1.1));
      const dense = noise3(p.x * MASS_FREQ + variant * 5, p.y * MASS_FREQ, p.z * MASS_FREQ);
      if (dense > mass) [at, mass] = [p, dense];
    }
    at.addScaledVector(normalOf(at), (mass - 0.45) * MASS_REACH);
    clump(cards, rng, { at, dir: normalOf(at), size, normalOf, shadeOf });
  }
  const geo = cards.build();
  cache.set(key, geo);
  return geo;
}

/** Les palmes d'un sapin (variant 0 ou 1) : chaque palme est pliée en V le long de sa nervure, et retombe. */
function firGeometry(variant, detail) {
  const key = `fir-${variant}-${detail}`;
  if (cache.has(key)) return cache.get(key);
  const rng = mulberry32(variant * 37 + 5);
  const { rows, fronds } = FIR[detail];
  const R = FIR.radius * (variant ? 0.82 : 1);
  const H = FIR.height;
  const cards = new Cards();
  for (let j = 0; j < rows; j++) {
    const t = j / (rows - 1);
    const y = 0.7 + (H - 1.35) * Math.pow(t, 0.8);
    const reach = Math.max(0.5, R * Math.pow(1 - t, 0.85)) * (0.9 + rng() * 0.2);
    const n = Math.max(4, Math.round(fronds * (1 - t * 0.4)));
    const turn = rng() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const len = reach * (0.82 + rng() * 0.36);
      const droop = THREE.MathUtils.lerp(0.42, -0.75, Math.pow(t, 1.6)); // (en bas elles retombent, en haut elles montent)
      const dir = new THREE.Vector3(Math.cos(a), -droop, Math.sin(a)).normalize();
      const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const root = new THREE.Vector3(0, y, 0);
      const wide = len * 0.7 + 0.2;
      const shadeOf = (p) => (0.34 + 0.66 * Math.min(1, Math.hypot(p.x, p.z) / (reach + 0.2))) * (0.78 + 0.3 * t);
      for (const s of [-1, 1]) {
        const wing = side.clone().multiplyScalar(s * wide).add(new THREE.Vector3(0, -wide * 0.62, 0));
        const tip = root.clone().addScaledVector(dir, len);
        const normal = new THREE.Vector3(Math.cos(a) * 0.55, 0.75, Math.sin(a) * 0.55).addScaledVector(side, s * 0.35).normalize();
        const u = s < 0 ? 0 : 1;
        cards.quad([root, root.clone().add(wing), tip.clone().add(wing), tip], [[0.5, 0], [u, 0], [u, 1], [0.5, 1]], () => normal, shadeOf);
      }
    }
  }
  const geo = cards.build();
  cache.set(key, geo);
  return geo;
}

/** Le tronc droit d'un sapin. */
function firTrunk() {
  if (cache.has('fir-trunk')) return cache.get('fir-trunk');
  const geo = new THREE.CylinderGeometry(0.03, 0.2, FIR.height, 7, 1, true).translate(0, FIR.height / 2 - 0.2, 0);
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [0.05, 0.05, 0.03][i % 3]), 3));
  cache.set('fir-trunk', geo);
  return geo;
}

/** Un arbuste : un dôme de rameaux posé au sol. */
function shrubGeometry() {
  if (cache.has('shrub')) return cache.get('shrub');
  const rng = mulberry32(83);
  const cards = new Cards();
  const H = SHRUB.height;
  const normalOf = (p) => new THREE.Vector3(p.x, p.y * 0.8 + 0.15, p.z).normalize();
  const shadeOf = (p) => 0.34 + 0.66 * THREE.MathUtils.clamp(p.y / H, 0, 1) * (0.8 + 0.4 * noise3(p.x * 3, p.y * 3, p.z * 3));
  for (let i = 0; i < SHRUB.cards; i++) {
    const a = i * 2.4 + rng() * 0.5;
    const up = rng();
    const r = Math.sqrt(1 - up * up) * 0.6;
    const at = new THREE.Vector3(Math.cos(a) * r, 0.18 + up * (H - 0.45), Math.sin(a) * r);
    clump(cards, rng, { at, dir: normalOf(at), size: SHRUB.size, normalOf, shadeOf });
  }
  const geo = cards.build();
  cache.set('shrub', geo);
  return geo;
}

/** Le soleil à travers les feuilles, quand on regarde vers lui (après le vent et l'éclairage des cartes). */
function letSunThrough(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  float against = pow(clamp(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0, 1.0), 3.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.05, 0.6) * directionalLights[0].color * against * ${TRANSLUCENCY.toFixed(2)};
}
#endif`);
  };
}

/** Matière d'un feuillage : kind ('broad' ou 'fir'), vent en qualité haute, neige dessus si capped. */
function foliageMaterial(kind, { wind, height, capped }) {
  const m = new THREE.MeshStandardMaterial({
    color: LEAF_LIGHT, map: foliageTexture(kind), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.88, envMapIntensity: 0.85,
  });
  if (gfx.msaa) {
    m.alphaToCoverage = true;
    keepFrameAlpha(m);
  }
  addWind(m, gfx.quality === 'high' ? wind : 0, height, `leafy-${kind}-${height}`, true);
  keepCrownAtDistance(m);
  if (kind !== 'fir') letSunThrough(m);
  if (capped) snowCap(m, kind === 'fir' ? SNOW_ON_FIR : { threshold: SNOW_LEAF, grain: 3 });
  return m;
}

/** Instances d'un feuillage, chacune de sa couleur (tint(spot, i, couleur)). */
function foliageInstances(geo, mat, spots, { tint, shadow }) {
  const im = treeInstances(geo, mat, spots, shadow);
  const c = new THREE.Color();
  spots.forEach((p, i) => im.setColorAt(i, tint(p, i, c)));
  return im;
}

/** Sépare les arbres proches (entiers) et lointains (allégés, sans ombre portée) de l'origine. */
const byDistance = (spots, from) => [
  ['near', spots.filter((p) => Math.hypot(p.x, p.z) < from)],
  ['far', spots.filter((p) => Math.hypot(p.x, p.z) >= from)],
].filter(([, list]) => list.length);

/** Feuillus en feuilles. spots : { x, y, z, s, r } ; opts : tint, capped, lodFrom (m), variants (formes, 0 : toutes). */
export function leafyForest(spots, { tint, capped, lodFrom, variants = 0 }) {
  const g = new THREE.Group();
  const shapes = variants > 0 ? Math.min(variants, TREE_SHAPES) : TREE_SHAPES;
  const bark = barkMaterial(capped);
  const leaves = foliageMaterial('broad', { wind: 0.1, height: 8, capped });
  for (let v = 0; v < shapes; v++) {
    for (const [detail, list] of byDistance(spots.filter((_, i) => i % shapes === v), lodFrom)) {
      const near = detail === 'near';
      g.add(treeInstances(bareTreeGeometry(v, LEAFY[detail].level), bark, list, near));
      g.add(foliageInstances(crownGeometry(v, detail), leaves, list, { tint, shadow: near }));
    }
  }
  return g;
}

/** Sapins, mêmes options que leafyForest. */
export function firForest(spots, { tint, capped, lodFrom, variants = 0 }) {
  const g = new THREE.Group();
  const shapes = variants > 0 ? Math.min(variants, FIR_SHAPES) : FIR_SHAPES;
  const trunk = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const needles = foliageMaterial('fir', { wind: 0.06, height: FIR.height, capped });
  g.add(treeInstances(firTrunk(), trunk, spots, false));
  for (let v = 0; v < shapes; v++) {
    for (const [detail, list] of byDistance(spots.filter((_, i) => i % shapes === v), lodFrom)) {
      g.add(foliageInstances(firGeometry(v, detail), needles, list, { tint, shadow: detail === 'near' }));
    }
  }
  return g;
}

/** Arbustes (haies, pieds de murs), mêmes spots ; tint et capped comme leafyForest. */
export function leafyShrubs(spots, { tint, capped }) {
  if (!spots.length) return new THREE.Group();
  const mat = foliageMaterial('broad', { wind: 0.03, height: SHRUB.height, capped });
  return foliageInstances(shrubGeometry(), mat, spots, { tint, shadow: true });
}
