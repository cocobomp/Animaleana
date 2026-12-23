// Vrais objets de la cour (Poly Haven, CC0) : tonneau, seau, pot en terre cuite, jardinière, arrosoir, coffre, pierre,
// bottes, bêche, pneu, banc, table et plantes. Un seul fichier (public/models/cour.glb, fait par tools/decor/objets.mjs)
// et un seul atlas : posés dans un MeshBatch, ils ne font que deux appels de dessin (objets, plantes).

import * as THREE from 'three';

import { getModel, hasModel } from '../assets.js';
import { gfx } from '../gfx.js';

const MODEL = 'cour';
const PLANTS = new Set(['sorrel', 'fern', 'gazania']);
// Pente à partir de laquelle la neige tient sur les objets et sur les plantes (snowCap.js).
const SNOW = { solid: 0.62, plant: 0.8 };
// Feuilles et pétales éclaircis : la photo, prise à l'ombre, paraît éteinte au soleil de la cour.
const PLANT_GAIN = 1.6;
const shapes = new Map(); // clé -> géométrie à plat (jamais donnée : on en pose des copies)

/** Vrai si les vrais objets sont chargés (sinon : les formes simples). */
export const hasYardKit = () => hasModel(MODEL);

/** Géométrie d'un objet, en flottants (le fichier est quantifié), dans le repère de l'objet posé sur y = 0. */
function shapeOf(key) {
  if (shapes.has(key)) return shapes.get(key);
  const mesh = getModel(MODEL)?.scene.getObjectByName(key);
  if (!mesh) return null;
  const geo = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const a = mesh.geometry.attributes[name];
    const data = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) {
      data[i * size] = a.getX(i);
      data[i * size + 1] = a.getY(i);
      if (size > 2) data[i * size + 2] = a.getZ(i);
    }
    geo.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  geo.setIndex([...mesh.geometry.index.array]);
  mesh.updateWorldMatrix(true, false);
  // (la quantification met une échelle sur le nœud : une texture reste à sa place, seules les positions changent)
  geo.applyMatrix4(mesh.matrixWorld);
  const flat = geo.toNonIndexed();
  geo.dispose();
  shapes.set(key, flat);
  return flat;
}

/** Une matière de l'atlas : relief, rugosité et métal en qualité haute seulement. */
function atlasMaterial(isPlant) {
  const source = [];
  getModel(MODEL).scene.traverse((o) => { if (o.isMesh) source.push(o.material); });
  const { map, normalMap, roughnessMap } = source[0];
  for (const tex of [map, normalMap, roughnessMap]) tex.userData.shared = true;
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
  if (gfx.quality === 'high') Object.assign(m, { normalMap, roughnessMap, metalnessMap: roughnessMap, roughness: 1, metalness: 0.8 });
  if (isPlant) Object.assign(m, { alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0 });
  if (isPlant) m.color.setScalar(PLANT_GAIN);
  m.userData.snow = isPlant ? SNOW.plant : SNOW.solid;
  // (téléphone : ces petites plantes ne portent pas d'ombre)
  if (isPlant && gfx.quality !== 'high') m.userData.isShadeless = true;
  if (isPlant) m.userData.plant = 'tuft'; // (fanées l'hiver : winterPlants.js)
  return m;
}

/**
 * Pose des objets dans le lot b. Rend put(clé, [x, y, z], lacet, échelle), avec échelle un nombre ou [x, y, z] et lacet
 * un nombre ou [x, y, z] ; null sans les vrais modèles. mats : les matières déjà faites, à partager entre plusieurs lots.
 */
export function yardKit(b, mats = {}) {
  if (!hasYardKit()) return null;
  return (key, at, rot = 0, scale = 1) => {
    const kind = PLANTS.has(key) ? 'plant' : 'solid';
    mats[kind] ??= atlasMaterial(kind === 'plant');
    b.add(shapeOf(key).clone(), mats[kind], at, Array.isArray(rot) ? rot : [0, rot, 0], Array.isArray(scale) ? scale : [scale, scale, scale]);
  };
}
