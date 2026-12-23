// Meubles des bâtiments où l'on entre : de vrais modèles (Poly Haven, CC0 ; public/models/interieurs.glb, fait par
// tools/interieurs/pack.mjs) et des sols photographiés (ambientCG, CC0 ; public/textures/int-*.webp). Rien n'est chargé
// au démarrage : Interiors.js demande le tout quand on s'approche d'une porte (requestFurniture). En attendant, chaque
// meuble est une forme simple de la même taille, remplacée par le vrai modèle dès qu'il arrive.
// Les meubles d'une pièce sont fusionnés par matière : un appel de dessin par matière, quel que soit leur nombre.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { loadTexture, sharedTexture, textureCopy } from '../textureAssets.js';

const FILE = 'interieurs.glb';
const GLASS_OPACITY = 0.25;

/** Taille réelle de chaque meuble (m) : [largeur x, hauteur y, profondeur z]. Le modèle est mis à cette hauteur. */
export const FURNITURE = {
  shelves_steel: [1.1, 2.14, 0.5],
  shelves_display: [0.38, 1.56, 1.08],
  register: [0.6, 0.62, 0.62],
  box: [0.38, 0.34, 0.52],
  basket: [0.35, 0.2, 0.26],
  plant: [0.17, 0.27, 0.18],
  crate_plastic: [0.5, 0.25, 0.4],
  desk: [2.0, 0.79, 0.95],
  medkit: [0.52, 0.1, 0.35],
  bench: [1.17, 0.89, 0.49],
  chair_school: [0.56, 1.0, 0.68],
  crate: [0.52, 0.46, 1.16],
  bucket: [0.36, 0.55, 0.34],
  cabinet: [1.19, 1.18, 0.61],
  pillows: [0.93, 0.45, 0.45],
  shelves_painted: [0.52, 1.12, 0.37],
  bowl: [0.13, 0.07, 0.12],
  sofa: [1.57, 0.8, 0.66],
  armchair: [0.84, 1.06, 0.77],
  coffee_table: [1.3, 0.49, 1.3],
  chair: [0.63, 1.26, 0.66],
  table: [2.4, 0.96, 1.14],
  bookshelf: [1.38, 2.06, 0.58],
  nightstand: [0.56, 0.7, 0.42],
  wardrobe: [1.0, 2.57, 0.72],
  broom: [0.5, 1.45, 0.12],
  lantern: [0.22, 0.53, 0.23],
};

// Couleur des formes d'attente (avant l'arrivée des modèles).
const STAND_IN = {
  shelves_steel: 0x8a8f94, desk: 0x9aa0a6, register: 0x3a3a3e, medkit: 0x2f7d4f,
  sofa: 0x6f8496, armchair: 0xb9b2a6, pillows: 0xc0623a, basket: 0xb08850, plant: 0x4f7f3a, crate_plastic: 0x3f6fa8,
  chair_school: 0x2f4f7a, box: 0xc49a6a,
};
const WOOD = 0x8a6240;

/** Sols et lambris photographiés : nom -> fichier, couleur moyenne (pour la forme d'attente), rugosité. */
const SURFACES = {
  parquet: { file: 'int-parquet.webp', color: 0xb07a48, roughness: 0.55 },
  planches: { file: 'int-planches.webp', color: 0x7a5434, roughness: 0.8 },
  carrelage: { file: 'int-carrelage.webp', color: 0xe8e8e4, roughness: 0.35 },
  dalles: { file: 'int-dalles.webp', color: 0xc8c6c0, roughness: 0.7 },
  lambris: { file: 'int-lambris.webp', color: 0xd8c8a8, roughness: 0.8 },
};

let gltf = null;
let pending = null;
const layouts = new Set(); // pièces meublées à refaire quand les modèles arrivent
const surfaces = new Set(); // matières de sol à habiller de leur photo

/** Vrai quand les vrais meubles sont arrivés. */
export const furnitureReady = () => !!gltf;

/**
 * Charge les meubles et les sols (une seule fois). Les pièces déjà meublées passent aux vrais modèles à l'arrivée.
 * Sans navigateur (tests) ou si le fichier manque : les formes d'attente restent.
 */
export function requestFurniture() {
  if (pending) return pending;
  if (typeof window === 'undefined') return (pending = Promise.resolve(null));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const base = `${import.meta.env?.BASE_URL ?? './'}models/`;
  const url = window.__ANIMADICHELLE_MODELS__?.[FILE] ?? base + FILE;
  const models = loader.loadAsync(url).then((g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (m.map) m.map.userData.shared = true;
        // Vitres (caisse, lanterne, cadres) : une simple vitre transparente. La transmission de three.js redessine
        // toute la scène une deuxième fois dès qu'une seule est à l'écran.
        if (m.transmission > 0) {
          m.transmission = 0;
          m.transparent = true;
          m.opacity = GLASS_OPACITY;
          m.depthWrite = false;
        }
      }
    });
    gltf = g;
  }).catch((err) => console.warn('Meubles des intérieurs indisponibles, on garde les formes simples.', err?.message ?? err));
  const photos = Promise.all(Object.values(SURFACES).map((s) => loadTexture(s.file, { srgb: true })));
  pending = Promise.all([models, photos]).then(() => {
    for (const m of surfaces) dressSurface(m);
    for (const l of layouts) {
      if (l.group.parent) l.build();
      else layouts.delete(l);
    }
    return gltf;
  });
  return pending;
}

/** Les vrais meubles sont-ils arrivés ? */
export const isFurnitureHere = () => !!gltf;

/** Copie à plat (positions, normales, UV en flottants) d'une géométrie du GLB, transformée par matrix. */
function flatGeometry(src, matrix) {
  const g = new THREE.BufferGeometry();
  const copy = (name, size) => {
    const a = src.attributes[name];
    if (!a) return;
    const f = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) {
      f[i * size] = a.getX(i);
      f[i * size + 1] = a.getY(i);
      if (size > 2) f[i * size + 2] = a.getZ(i);
    }
    g.setAttribute(name, new THREE.BufferAttribute(f, size));
  };
  copy('position', 3);
  copy('normal', 3);
  copy('uv', 2);
  if (src.index) g.setIndex([...src.index.array]);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.applyMatrix4(matrix);
  return g.index ? g.toNonIndexed() : g;
}

/** Repère d'un meuble du GLB : centré en x et z, posé sur y = 0, à sa taille réelle (FURNITURE). */
function normalize(node, key) {
  node.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(node);
  const s = FURNITURE[key][1] / Math.max(1e-3, box.max.y - box.min.y);
  return new THREE.Matrix4().makeScale(s, s, s)
    .multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
}

const standInMats = new Map();
function standInMat(color) {
  if (!standInMats.has(color)) standInMats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  return standInMats.get(color);
}

/** Géométries d'un meuble par matière, dans le repère de la pièce (place : at, rot, scale). */
function pieceParts(p, out) {
  const at = new THREE.Matrix4().compose(
    new THREE.Vector3(...p.at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(p.tilt ?? 0, p.rot ?? 0, 0)),
    Array.isArray(p.scale) ? new THREE.Vector3(...p.scale) : new THREE.Vector3().setScalar(p.scale ?? 1),
  );
  const node = gltf?.scene.getObjectByName(p.key);
  const push = (mat, geo) => {
    if (!out.has(mat)) out.set(mat, []);
    out.get(mat).push(geo);
  };
  if (!node) {
    const [w, h, d] = FURNITURE[p.key];
    const geo = new THREE.BoxGeometry(w * 0.92, h, d * 0.92).translate(0, h / 2, 0);
    push(standInMat(STAND_IN[p.key] ?? WOOD), flatGeometry(geo, at));
    geo.dispose();
    return;
  }
  const local = new THREE.Matrix4().multiplyMatrices(at, normalize(node, p.key));
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const m = new THREE.Matrix4().multiplyMatrices(local, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    push(o.material, flatGeometry(o.geometry, m));
  });
}

/**
 * Meuble une pièce : list = [{ key, at: [x, y, z], rot, scale (nombre ou [x, y, z]), tilt }] dans le repère de group. Les meubles sont
 * fusionnés par matière dans group ; ils passent aux vrais modèles quand ceux-ci arrivent.
 */
export function furnish(group, list) {
  const made = []; // (seulement les maillages faits ici : le groupe peut contenir autre chose)
  const layout = {
    group,
    build() {
      for (const c of made.splice(0)) {
        group.remove(c);
        c.geometry.dispose();
      }
      const parts = new Map();
      for (const p of list) pieceParts(p, parts);
      for (const [material, geos] of parts) {
        const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], material);
        if (geos.length > 1) geos.forEach((g) => g.dispose());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.noOccluder = true;
        group.add(mesh);
        made.push(mesh);
      }
    },
  };
  layout.build();
  if (!gltf) layouts.add(layout);
  return group;
}

/** Habille une matière de sol de sa photo (si elle est chargée). */
function dressSurface(m) {
  const s = SURFACES[m.userData.surface];
  const tex = textureCopy(s.file);
  if (!tex) return;
  tex.repeat.set(...m.userData.repeat);
  if (m.userData.turn) tex.rotation = Math.PI / 2;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  m.map?.dispose();
  m.map = tex;
  m.color.setHex(m.userData.tint ?? 0xffffff);
  m.needsUpdate = true;
  surfaces.delete(m);
}

/**
 * Matière d'un sol ou d'un lambris photographié (name : parquet, planches, carrelage, dalles, lambris), répété
 * repX × repY fois ; couleur unie tant que la photo n'est pas arrivée. turn : la photo tourne d'un quart. tint : teinte multipliée à la photo.
 */
export function surfaceMaterial(name, repX, repY, { tint = 0xffffff, roughness, turn = false } = {}) {
  const s = SURFACES[name];
  const m = new THREE.MeshStandardMaterial({ color: s.color, roughness: roughness ?? s.roughness });
  m.userData = { surface: name, repeat: [repX, repY], tint, turn };
  surfaces.add(m);
  if (sharedTexture(s.file)) dressSurface(m);
  return m;
}
