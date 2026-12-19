// Contour arrondi d'un personnage réaliste, vu de près : crâne, épaules, manches et doigts se lisaient en facettes.
// Le maillage du GLB est divisé une fois par personnage là où il tourne (même méthode que le pelage du cheval :
// horseFine.js), sans rien de plus à télécharger. Les mèches sur cartes transparentes restent telles quelles.
import * as THREE from 'three';

import { splitOnce, weldedNormals } from './horseFine.js';

/** Arête divisée, passe par passe, si ses normales s'écartent de plus de angle (rad) et si elle dépasse minLen (m). */
const PASSES = [{ angle: 0.2, minLen: 0.008 }, { angle: 0.26, minLen: 0.014 }];
const fine = new WeakMap(); // géométrie du GLB → géométrie fine

/** Valeurs réelles d'un attribut (quantifié ou non). */
function values(attr) {
  const out = new Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
  return out;
}

/** Géométrie fine du maillage (au repos) mesh, dans le même repère ; gardée en mémoire, partagée. */
export function fineGeometry(mesh) {
  const src = mesh.geometry;
  if (!src.index || mesh.material.name.startsWith('hair')) return src;
  if (fine.has(src)) return fine.get(src);
  const { position, normal, uv, skinIndex, skinWeight } = src.attributes;
  const toMetres = new THREE.Vector3().setFromMatrixScale(
    new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse).multiply(mesh.skeleton.bones[0].matrixWorld)
      .multiply(mesh.skeleton.boneInverses[0]).multiply(mesh.bindMatrix),
  ).x;
  const pos = values(position);
  const nrm = values(normal);
  const M = {
    pos,
    smooth: weldedNormals(pos, nrm, position.count),
    part: new Array(position.count).fill(0),
    si: values(skinIndex),
    sw: values(skinWeight),
    attrs: [{ name: 'uv', size: 2, data: values(uv) }],
  };
  let index = Array.from(src.index.array);
  for (const { angle, minLen } of PASSES) index = splitOnce(M, index, { angle, minLen: minLen / toMetres });
  const smooth = Float32Array.from(M.smooth);
  smooth.set(nrm); // (les normales d'origine, telles quelles)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(M.pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(smooth, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(M.attrs[0].data), 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(M.si), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(M.sw), 4));
  geo.setIndex(index);
  geo.userData.shared = true;
  fine.set(src, geo);
  return geo;
}
