// L'assise d'un vrai personnage (corps souple d'un seul maillage, avatarBody.js) : le dessous de son bassin et le haut de
// ses cuisses, lus sur sa peau et ses habits, pour le poser SUR la selle (riderFit.js). Sans ces mesures, il s'enfonçait de
// 3 à 6 cm dans le siège, et ses cuisses, trop basses pour passer les quartiers d'une selle western, partaient à
// l'horizontale.
import * as THREE from 'three';

/** Un point par carré de cette taille (m) : le plus bas. */
const CELL = 0.02;
/** Le bassin compte sous cette hauteur (m, repère du personnage : ses hanches sont à 0,82). */
const WAIST = 0.8;
/** Le haut de la cuisse : à moins de cette distance de la hanche (m). */
const THIGH_TOP = 0.13;

const _v = new THREE.Vector3();
const _p = new THREE.Vector3();

/** Nom de l'os qui porte le plus le sommet i. */
function mainBone(mesh, i) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  let best = 0;
  for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
  return mesh.skeleton.bones[skinIndex.getComponent(i, best)]?.name;
}

/** Garde le point p s'il est le plus bas de son carré. */
function keepLowest(cells, p) {
  const key = `${Math.round(p.x / CELL)},${Math.round(p.z / CELL)}`;
  const old = cells.get(key);
  if (!old || p.y < old.y) cells.set(key, p.clone());
}

/**
 * { low, pelvis, thighs } du vrai personnage a, dans sa pose du moment (matrices à jour) : la hauteur du dessous de son
 * bassin (repère du personnage), ses points (repère du torse) et ceux du haut de chaque cuisse (repère de la cuisse).
 * null pour un personnage dessiné.
 */
export function realSeat(a) {
  const level = a.body?.lod.levels[0]?.object;
  if (!level) return null;
  level.updateMatrixWorld(true); // (la peau suit : updateWorldMatrix seul laisse sa matrice de liaison d'avant)
  const toRoot = a.root.matrixWorld.clone().invert();
  const part = (group) => ({ cells: new Map(), inv: group.matrixWorld.clone().invert() });
  const parts = { pelvis: part(a.torso), thigh_l: part(a.legs[0]), thigh_r: part(a.legs[1]) };
  let low = Infinity;
  level.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const name = mainBone(mesh, i);
      const to = parts[name];
      if (!to) continue;
      mesh.getVertexPosition(i, _v).applyMatrix4(mesh.matrixWorld);
      _p.copy(_v).applyMatrix4(to.inv);
      if (name !== 'pelvis') {
        if (_p.length() < THIGH_TOP) keepLowest(to.cells, _p);
        continue;
      }
      const { y } = _v.applyMatrix4(toRoot);
      if (y > WAIST) continue;
      low = Math.min(low, y);
      keepLowest(to.cells, _p);
    }
  });
  if (!Number.isFinite(low)) return null;
  const points = (p) => [...p.cells.values()];
  return { low, pelvis: points(parts.pelvis), thighs: [points(parts.thigh_l), points(parts.thigh_r)] };
}
