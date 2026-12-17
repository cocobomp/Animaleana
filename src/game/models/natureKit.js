// Arbres, buissons, fleurs et rochers du « Stylized Nature MegaKit » de Quaternius (CC0), dans public/models/nature.glb
// (tools/nature/pack.mjs) : un nœud par modèle, nommé par sa clé. Feuillages en cartes transparentes teintées par
// instance (saison, variations), assombris vers l'intérieur et le bas de la couronne (occlusion peinte dans les
// sommets) et éclairés comme une masse ronde (normales tournées vers l'extérieur). Arbres lointains : version allégée
// « <clé>_lod ». Même signature que forest()/rocks()/bushes() de nature.js, qui restent le repli sans le fichier.

import * as THREE from 'three';
import { gfx, keepFrameAlpha } from '../gfx.js';
import { getModel } from '../assets.js';
import { addWind, FOLIAGE, tintHSL } from './nature.js';
import { noise3 } from './shapes.js';
import { snowCap } from './snowCap.js';
import { bareForest } from './bareTree.js';

const KIT = 'nature';
const VARIANTS = {
  deciduous: ['oak_1', 'oak_2', 'oak_3', 'oak_4', 'oak_5'],
  pine: ['fir_1', 'fir_2', 'fir_3'],
};
// Les mêmes, des plus légers aux plus lourds (en version allégée : 1,1 à 2,7 mille triangles).
const LIGHTEST = {
  deciduous: ['oak_4', 'oak_5', 'oak_2', 'oak_3', 'oak_1'],
  pine: ['fir_3', 'fir_2', 'fir_1'],
};
// Hauteur (m) de chaque modèle à l'échelle 1 du spot (le spot varie de 0,8 à 1,5).
const HEIGHT = {
  oak_1: 7.5, oak_2: 7.8, oak_3: 9, oak_4: 9.2, oak_5: 7.2, fir_1: 8.5, fir_2: 9, fir_3: 9.5,
  shrub: 1.15, shrub_flowers: 1.1, flowers_a: 0.55, flowers_b: 0.6, fern: 0.5, clover: 0.32,
  stone_1: 1.1, stone_2: 0.9, stone_3: 1.2,
};
// Cartes de feuilles agrandies (couronnes plus fournies) par famille de modèles.
const FLUFF = { oak: 1.45, fir: 1.2, shrub: 1.15 };
// Au-delà de LOD_FROM m du centre de la ferme, les arbres prennent leur version allégée.
const LOD_FROM = 62;
// Couleurs d'automne en plus de celle du lieu (un arbre sur deux) : roux, doré, rouge, encore vert.
const AUTUMN = [0xd2742a, 0xe0a531, 0xb8432a, 0x9aa23e, 0xc95f26];
const SNOW = new THREE.Color(0xf2f5f8);
const LEAF = /^(Leaves|Leaf_)/;
// Feuillage au loin : les niveaux réduits de l'image des feuilles moyennent leur transparence, et le seuil (alphaTest)
// mange alors les cartes : une couronne lointaine fond jusqu'au tronc nu (un bâton vu d'en haut). L'alpha est
// remonté de cette part par niveau réduit : la couronne garde sa masse à toute distance.
const ALPHA_MIP_BOOST = 0.35;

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

/** Îlots d'une géométrie indexée (cartes de feuilles) : pour chaque sommet, le numéro de son îlot. */
function islands(geo) {
  const count = geo.attributes.position.count;
  const parent = new Int32Array(count).map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const idx = geo.index.array;
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(idx[t]);
    parent[find(idx[t + 1])] = a;
    parent[find(idx[t + 2])] = a;
  }
  return Array.from({ length: count }, (_, i) => find(i));
}

/** Agrandit chaque carte de feuilles autour de son centre (×k) : une couronne plus fournie, sans carte de plus. */
function fluffCards(geo, k) {
  if (!geo.index || k === 1) return;
  const id = islands(geo);
  const p = geo.attributes.position;
  const sum = new Map();
  for (let i = 0; i < p.count; i++) {
    const s = sum.get(id[i]) ?? [0, 0, 0, 0];
    s[0] += p.getX(i);
    s[1] += p.getY(i);
    s[2] += p.getZ(i);
    s[3] += 1;
    sum.set(id[i], s);
  }
  for (let i = 0; i < p.count; i++) {
    const [x, y, z, n] = sum.get(id[i]);
    p.setXYZ(i, x / n + (p.getX(i) - x / n) * k, y / n + (p.getY(i) - y / n) * k, z / n + (p.getZ(i) - z / n) * k);
  }
}

/**
 * Feuillage : cartes agrandies (fluff), normales tournées vers l'extérieur de la couronne (masse ronde, pas de cartes
 * plates) et ombre peinte (plus sombre au cœur et en bas, avec des taches).
 */
function shapeFoliage(geo, fluff = 1) {
  fluffCards(geo, fluff);
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.z) / 2 || 1;
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) - c.x, (p.getY(i) - c.y) * 0.8 + radius * 0.25, p.getZ(i) - c.z);
    const out = Math.min(1, v.length() / radius);
    v.normalize();
    if (n) {
      w.set(n.getX(i), n.getY(i), n.getZ(i)).multiplyScalar(0.3).addScaledVector(v, 0.7).normalize();
      n.setXYZ(i, w.x, w.y, w.z);
    }
    const up = Math.min(1, Math.max(0, (p.getY(i) - box.min.y) / (size.y || 1)));
    const mottle = 1 + (noise3(p.getX(i) * 0.7 + 5, p.getY(i) * 0.7, p.getZ(i) * 0.7) - 0.5) * 0.3;
    const ao = (0.42 + 0.58 * (0.5 * out * out + 0.5 * up)) * mottle;
    col.set([ao, ao, ao], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/**
 * Pièces d'un modèle du kit : { parts: [{ geo, src (matériau du GLB), leaf }], height }, posées sur y = 0, centrées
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
    const leaf = LEAF.test(o.material.name) || o.material.name === 'Flowers' || o.material.name === 'Leaves';
    parts.push({ geo: plainGeometry(o), src: o.material, leaf });
  });
  const box = new THREE.Box3();
  for (const p of parts) {
    p.geo.computeBoundingBox();
    box.union(p.geo.boundingBox);
  }
  const s = (HEIGHT[key.replace(/_lod$/, '')] ?? 1) / (box.max.y - box.min.y);
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const m = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-cx, -box.min.y, -cz));
  for (const p of parts) {
    p.geo.applyMatrix4(m);
    if (p.leaf && LEAF.test(p.src.name)) shapeFoliage(p.geo, FLUFF[key.replace(/_lod$/, '').replace(/_\d+$/, '')] ?? 1);
  }
  const out = { parts, height: HEIGHT[key.replace(/_lod$/, '')] ?? 1 };
  cache.set(key, out);
  return out;
}

/** Texture du GLB, partagée d'une ferme à l'autre (le monde ne la libère pas). */
function shared(tex) {
  if (tex) tex.userData.shared = true;
  return tex;
}

/** Matière d'un feuillage (cartes transparentes) : même éclairage des deux côtés, vent en qualité haute. */
function foliageMaterial(src, key, { wind = 0.1, h = 6 } = {}) {
  const high = gfx.quality === 'high';
  const m = new THREE.MeshStandardMaterial({
    map: shared(src.map), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, name: src.name,
  });
  if (gfx.msaa) {
    m.alphaToCoverage = true; // (bords des feuilles adoucis par l'anticrénelage)
    keepFrameAlpha(m);
  }
  addWind(m, high ? wind : 0, h, `kit-${key}`, true);
  keepCrownAtDistance(m);
  return m;
}

/** Remonte l'alpha du feuillage selon le niveau réduit lu (ALPHA_MIP_BOOST), après le vent et l'éclairage des cartes. */
function keepCrownAtDistance(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
{
  vec2 mipUv = vMapUv * vec2(textureSize(map, 0));
  vec2 mdx = dFdx(mipUv);
  vec2 mdy = dFdy(mipUv);
  float mip = max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy))));
  diffuseColor.a *= 1.0 + mip * ${ALPHA_MIP_BOOST.toFixed(2)};
}
#endif
#include <alphatest_fragment>`);
  };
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
function foliageTint(base, season, white) {
  const autumn = season === 'autumn';
  return (p, i, color) => {
    const pick = autumn && (p.r * 17) % 1 < 0.6 ? AUTUMN[Math.floor(((p.r * 31) % 1) * AUTUMN.length)] : base;
    tintHSL(color.setHex(pick), (((p.r * 7.3) % 1) - 0.5) * (autumn ? 0.06 : 0.04), (((p.s * 9.1) % 1) - 0.5) * 0.12, ((Math.abs(p.x * 0.37 + p.z * 0.23) % 1) - 0.5) * 0.1);
    if (white) color.lerp(SNOW, 0.5);
    return color;
  };
}

/** Maillages instanciés d'un modèle pour une liste de spots. */
function instancesOf(key, spots, { tint, capped, wind, kind, shadow = true }) {
  const model = kitModel(key);
  const g = new THREE.Group();
  if (!model || !spots.length) return g;
  for (const part of model.parts) {
    let mat;
    if (part.leaf && LEAF.test(part.src.name)) mat = foliageMaterial(part.src, kind, { wind, h: model.height });
    else mat = solidMaterial(part.src, { vertexColors: !!part.geo.attributes.color, side: part.leaf ? THREE.DoubleSide : THREE.FrontSide, alphaTest: part.leaf ? 0.5 : 0 });
    if (capped) snowCap(mat, { threshold: part.leaf ? 0.35 : 0.45 });
    const im = new THREE.InstancedMesh(part.geo, mat, spots.length);
    placeInstances(im, spots, part.leaf && LEAF.test(part.src.name) ? tint : null);
    im.castShadow = shadow;
    g.add(im);
  }
  return g;
}

/**
 * Forêt : type deciduous | maple | cherry | birch | pine (les feuillus prennent les chênes du kit). Les arbres proches
 * de la ferme sont entiers, les lointains allégés (au-delà de lodFrom m de l'origine : LOD_FROM à la ferme ; le fond
 * des scènes de soin les allège plus tôt, et tous en qualité basse). variants : combien de modèles différents (les
 * plus légers d'abord quand on en prend moins : moins de shaders à préparer sur un téléphone).
 */
export function kitForest(type, spots, season, white, capped = white, { lodFrom = LOD_FROM, variants = 0 } = {}) {
  const g = new THREE.Group();
  if (!spots.length) return g;
  const all = VARIANTS[type === 'pine' ? 'pine' : 'deciduous'];
  const keys = variants > 0 ? (LIGHTEST[type === 'pine' ? 'pine' : 'deciduous'] ?? all).slice(0, variants) : all;
  const base = (FOLIAGE[type] ?? FOLIAGE.deciduous)[season];
  // (feuillus nus de l'hiver : une vraie ramure, bareTree.js ; les chênes du kit sans feuilles ne gardent que trois
  // grosses branches, des bâtons morts vus d'en haut)
  if (base === null || base === undefined) return bareForest(spots, capped, lodFrom);
  const tint = foliageTint(base, season, white);
  keys.forEach((key, k) => {
    const mine = spots.filter((_, i) => i % keys.length === k);
    const near = mine.filter((p) => Math.hypot(p.x, p.z) < lodFrom);
    const far = mine.filter((p) => Math.hypot(p.x, p.z) >= lodFrom);
    g.add(instancesOf(key, near, { tint, capped, wind: 0.1, kind: key }));
    // (les arbres lointains sont hors de la zone des ombres, qui suit le joueur : ils n'en projettent pas)
    g.add(instancesOf(`${key}_lod`, far, { tint, capped, wind: 0.1, kind: `${key}_lod`, shadow: false }));
  });
  return g;
}

/** Buissons (un sur trois en fleurs au printemps et en été), teintés comme l'herbe du lieu. */
export function kitBushes(spots, color, season, white, capped = white) {
  const g = new THREE.Group();
  if (!spots.length) return g;
  const flowering = season === 'spring' || season === 'summer';
  const plain = flowering ? spots.filter((_, i) => i % 3) : spots;
  const blooms = flowering ? spots.filter((_, i) => !(i % 3)) : [];
  const tint = (p, i, c) => {
    tintHSL(c.setHex(color), (((p.r * 7) % 0.06) - 0.03), (((p.r * 11) % 0.2) - 0.1), (((p.r * 13) % 0.14) - 0.04));
    if (white) c.lerp(SNOW, 0.5);
    return c;
  };
  g.add(instancesOf('shrub', plain, { tint, capped, wind: 0.03, kind: 'shrub' }));
  g.add(instancesOf('shrub_flowers', blooms, { tint, capped, wind: 0.03, kind: 'shrub_flowers' }));
  return g;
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
