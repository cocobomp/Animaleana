// Fleurs, trèfles, fougères et rochers du « Stylized Nature MegaKit » de Quaternius (CC0), dans public/models/nature.glb
// (tools/nature/pack.mjs) : un nœud par modèle, nommé par sa clé. Les arbres, sapins et arbustes viennent de leafyTree.js
// (le kit donnait des arbres de dessin animé : grosses feuilles, troncs épais), les arbres nus de bareTree.js. Même
// signature que forest()/rocks()/bushes() de nature.js, qui restent le repli sans le fichier.

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { getModel } from '../assets.js';
import { addWind, FOLIAGE, tintHSL } from './nature.js';
import { snowCap } from './snowCap.js';
import { bareForest } from './bareTree.js';
import { firForest, leafyForest, leafyShrubs } from './leafyTree.js';

const KIT = 'nature';
// Hauteur (m) de chaque modèle à l'échelle 1 du spot (le spot varie de 0,8 à 1,5).
const HEIGHT = {
  flowers_a: 0.55, flowers_b: 0.6, fern: 0.5, clover: 0.32,
  stone_1: 1.1, stone_2: 0.9, stone_3: 1.2,
};
// Au-delà de LOD_FROM m du centre de la ferme, les arbres prennent leur version allégée.
const LOD_FROM = 62;
// Couleurs d'automne en plus de celle du lieu (un arbre sur deux) : roux, doré, rouge, encore vert.
const AUTUMN = [0xd2742a, 0xe0a531, 0xb8432a, 0x9aa23e, 0xc95f26];
const SNOW = new THREE.Color(0xf2f5f8);
const cache = new Map();

/** Vrai si le kit est chargé. */
export const hasNatureKit = () => !!getModel(KIT);

/** Copie en flottants d'un attribut (les GLB sont quantifiés), transformée par la matrice m (positions) ou n (normales). */
function floatAttr(attr, size) {
  const out = new Float32Array(attr.count * size);
  for (let i = 0; i < attr.count; i++) {
    out[i * size] = attr.getX(i);
    if (size > 1) out[i * size + 1] = attr.getY(i);
    if (size > 2) out[i * size + 2] = attr.getZ(i);
    if (size > 3) out[i * size + 3] = attr.getW(i);
  }
  return new THREE.BufferAttribute(out, size);
}

/** Géométrie autonome (flottants, repère du monde du nœud) d'un maillage du GLB. */
function plainGeometry(mesh) {
  const src = mesh.geometry;
  const geo = new THREE.BufferGeometry();
  geo.setIndex(src.index ? Array.from(src.index.array) : null);
  geo.setAttribute('position', floatAttr(src.attributes.position, 3));
  if (src.attributes.normal) geo.setAttribute('normal', floatAttr(src.attributes.normal, 3));
  if (src.attributes.uv) geo.setAttribute('uv', floatAttr(src.attributes.uv, 2));
  if (src.attributes.color) geo.setAttribute('color', floatAttr(src.attributes.color, src.attributes.color.itemSize));
  geo.applyMatrix4(mesh.matrixWorld);
  return geo;
}

/**
 * Pièces d'un modèle du kit : { parts: [{ geo, src (matériau du GLB) }], height }, posées sur y = 0, centrées
 * sur le tronc, à HEIGHT[key] m de haut.
 */
function kitModel(key) {
  if (cache.has(key)) return cache.get(key);
  const root = getModel(KIT)?.scene.getObjectByName(key);
  if (!root) return null;
  root.updateWorldMatrix(true, true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    parts.push({ geo: plainGeometry(o), src: o.material });
  });
  const box = new THREE.Box3();
  for (const p of parts) {
    p.geo.computeBoundingBox();
    box.union(p.geo.boundingBox);
  }
  const s = (HEIGHT[key] ?? 1) / (box.max.y - box.min.y);
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const m = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-cx, -box.min.y, -cz));
  for (const p of parts) p.geo.applyMatrix4(m);
  const out = { parts, height: HEIGHT[key] ?? 1 };
  cache.set(key, out);
  return out;
}

/** Texture du GLB, partagée d'une ferme à l'autre (le monde ne la libère pas). */
function shared(tex) {
  if (tex) tex.userData.shared = true;
  return tex;
}

/** Matière opaque (écorce, rocher, fleur) avec son relief en qualité haute. */
function solidMaterial(src, extra = {}) {
  return new THREE.MeshStandardMaterial({
    map: shared(src.map),
    normalMap: gfx.quality === 'high' ? shared(src.normalMap) : null,
    vertexColors: !!extra.vertexColors,
    roughness: 0.92,
    name: src.name,
    ...extra,
  });
}

/** Une instance par spot : matrice (position, lacet, échelle avec un peu d'étirement) et couleur. */
function placeInstances(im, spots, colorOf, { sink = 0.08 } = {}) {
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  spots.forEach((p, i) => {
    q.setFromAxisAngle(up, p.r);
    const sy = p.s * (0.9 + ((p.r * 13) % 0.2));
    m4.compose(pos.set(p.x, p.y - sink * p.s, p.z), q, scale.set(p.s, sy, p.s));
    im.setMatrixAt(i, m4);
    if (colorOf) im.setColorAt(i, colorOf(p, i, color));
  });
  im.castShadow = true;
  im.receiveShadow = true;
  return im;
}

/** Teinte d'un arbre : celle de la saison, chacun un peu plus jaune ou plus bleu, plus ou moins clair. */
function foliageTint(base, season, white, isFir) {
  const autumn = season === 'autumn' && !isFir; // (un sapin reste vert)
  return (p, i, color) => {
    const pick = autumn && (p.r * 17) % 1 < 0.6 ? AUTUMN[Math.floor(((p.r * 31) % 1) * AUTUMN.length)] : base;
    tintHSL(color.setHex(pick), (((p.r * 7.3) % 1) - 0.5) * (autumn ? 0.06 : 0.04), (((p.s * 9.1) % 1) - 0.5) * 0.12, ((Math.abs(p.x * 0.37 + p.z * 0.23) % 1) - 0.5) * 0.1);
    if (white) color.lerp(SNOW, 0.5);
    return color;
  };
}

/**
 * Forêt : type deciduous | maple | cherry | birch | pine (les feuillus prennent les chênes du kit). Les arbres proches
 * de la ferme sont entiers, les lointains allégés (au-delà de lodFrom m de l'origine : LOD_FROM à la ferme ; le fond
 * des scènes de soin les allège plus tôt, et tous en qualité basse). variants : combien de formes différentes (0 :
 * toutes).
 */
export function kitForest(type, spots, season, white, capped = white, { lodFrom = LOD_FROM, variants = 0 } = {}) {
  if (!spots.length) return new THREE.Group();
  const base = (FOLIAGE[type] ?? FOLIAGE.deciduous)[season];
  // (feuillus nus de l'hiver : une vraie ramure, bareTree.js ; les chênes du kit sans feuilles ne gardent que trois
  // grosses branches, des bâtons morts vus d'en haut)
  if (base === null || base === undefined) return bareForest(spots, capped, lodFrom);
  const grow = type === 'pine' ? firForest : leafyForest;
  return grow(spots, { tint: foliageTint(base, season, white, type === 'pine'), capped, lodFrom, variants });
}

/** Arbustes, teintés comme l'herbe du lieu. */
export function kitBushes(spots, color, season, white, capped = white) {
  const tint = (p, i, c) => {
    tintHSL(c.setHex(color), (((p.r * 7) % 0.06) - 0.03), (((p.r * 11) % 0.2) - 0.14), (((p.r * 13) % 0.14) - 0.04));
    return white ? c.lerp(SNOW, 0.5) : c;
  };
  return leafyShrubs(spots, { tint, capped });
}

/** Rochers (trois formes), teintés selon le lieu. */
export function kitRocks(spots, tint = 0x8c8a86, white = false, capped = white) {
  const g = new THREE.Group();
  const keys = ['stone_1', 'stone_2', 'stone_3'];
  const base = new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.45);
  keys.forEach((key, k) => {
    const mine = spots.filter((_, i) => i % keys.length === k);
    const model = kitModel(key);
    if (!model || !mine.length) return;
    for (const part of model.parts) {
      const mat = solidMaterial(part.src, { color: 0xffffff });
      if (capped) snowCap(mat, { threshold: 0.4 });
      const im = new THREE.InstancedMesh(part.geo, mat, mine.length);
      placeInstances(im, mine, (p, i, c) => c.copy(base).multiplyScalar(0.85 + ((p.r * 5) % 0.3)), { sink: 0.2 });
      g.add(im);
    }
  });
  return g;
}

/**
 * Fleurs, fougères et trèfles en bouquets (le kit) : spots { x, y, z, s, r }. Aucun en hiver ; en automne, seulement
 * les fougères.
 */
export function kitFlowers(spots, season) {
  const g = new THREE.Group();
  if (!spots.length || season === 'winter') return g;
  const keys = season === 'autumn' ? ['fern'] : ['flowers_a', 'flowers_b', 'fern', 'clover'];
  keys.forEach((key, k) => {
    const mine = spots.filter((_, i) => i % keys.length === k);
    const model = kitModel(key);
    if (!model || !mine.length) return;
    for (const part of model.parts) {
      const mat = new THREE.MeshStandardMaterial({
        map: shared(part.src.map), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8,
        vertexColors: !!part.geo.attributes.color, name: part.src.name,
      });
      addWind(mat, gfx.quality === 'high' ? 0.04 : 0, model.height, `kit-${key}-${part.src.name}`, true, { fade: [26, 48] });
      const im = new THREE.InstancedMesh(part.geo, mat, mine.length);
      placeInstances(im, mine, null, { sink: 0.02 });
      im.castShadow = false;
      g.add(im);
    }
  });
  return g;
}
