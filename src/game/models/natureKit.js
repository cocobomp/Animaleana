// Rochers du « Stylized Nature MegaKit » de Quaternius (CC0), dans public/models/nature.glb (tools/nature/pack.mjs) : un
// nœud par modèle, nommé par sa clé. Les arbres, les arbustes et les fleurs viennent de grove.js (ceux du kit étaient de
// dessin animé : grosses feuilles, troncs épais). Même signature que forest()/rocks()/bushes() de nature.js, qui restent
// le repli sans le fichier.

import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { getModel } from '../assets.js';
import { woodsOf } from './essences.js';
import { rockFace } from './rockFace.js';
import { snowCap } from './snowCap.js';
import { stillWoods } from './stillWoods.js';

const KIT = 'nature';
// Hauteur (m) de chaque modèle à l'échelle 1 du spot (le spot varie de 0,8 à 1,5).
const HEIGHT = { stone_1: 1.1, stone_2: 0.9, stone_3: 1.2 };
// Au-delà de LOD_FROM m du centre de la ferme, les arbres prennent leur version allégée.
const LOD_FROM = 62;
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

/**
 * Un bois immobile (fond d'une scène de soin, bord de route) : type est un bois d'essences.js (la clé trees d'un lieu, ou
 * deciduous, pine, cherry). Les arbres sont entiers en deçà de lodFrom m de l'origine, simples au-delà ; variants :
 * combien de formes différentes au plus. (La ferme et les lieux où l'on se promène : grove.js.)
 */
export function kitForest(type, spots, season, white, capped = white, { lodFrom = LOD_FROM, variants = 0, mix = woodsOf(type).mix } = {}) {
  if (!spots.length) return new THREE.Group();
  return stillWoods(type, spots, season, { capped: capped || white, lodFrom, variants, mix });
}

/** Des buissons immobiles (haies des scènes de soin et des routes), aux feuilles de la couleur color. */
export function kitBushes(spots, color, season, white, capped = white) {
  if (!spots.length) return new THREE.Group();
  return stillWoods('deciduous', spots, season, { capped: capped || white, lodFrom: Infinity, mix: woodsOf('deciduous').shrubs, color });
}

/** La haie taillée d'un jardin : du houx dressé seulement (noisetiers et ronces s'étalent, et passaient devant la caméra). */
export function kitHedge(spots, color, season) {
  if (!spots.length) return new THREE.Group();
  return stillWoods('deciduous', spots, season, { capped: true, lodFrom: Infinity, mix: { holly: 1 }, color });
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
      const mat = rockFace(solidMaterial(part.src, { color: 0xffffff }));
      if (capped) snowCap(mat, { threshold: 0.4 });
      const im = new THREE.InstancedMesh(part.geo, mat, mine.length);
      placeInstances(im, mine, (p, i, c) => c.copy(base).multiplyScalar(0.85 + ((p.r * 5) % 0.3)), { sink: 0.2 });
      g.add(im);
    }
  });
  return g;
}
