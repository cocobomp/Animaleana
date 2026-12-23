// La vraie silhouette de l'animal, pour le cadrer au plus grand (stage.js frameBody) : quelques points de sa peau par
// os (les plus loin dans chaque direction), relus dans la pose du moment. Les repères du modèle (nez, garrot, croupe…)
// ne disent ni la laine, ni le poil, ni la largeur du corps vu de trois quarts : cadré sur eux, il fallait une grande
// marge, et l'animal restait petit.

import * as THREE from 'three';

const TILT = 0.7;
const TURNS = 8;
/** Directions où l'on cherche les bords de chaque os : tout autour, à plat, vers le haut et vers le bas. */
const DIRECTIONS = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)];
for (const y of [-TILT, 0, TILT]) {
  for (let i = 0; i < TURNS; i++) {
    const a = (i / TURNS) * Math.PI * 2;
    DIRECTIONS.push(new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize());
  }
}
const _p = new THREE.Vector3();

/** Les sommets du bord de chaque os : { mesh, vertex, bone }, choisis une fois sur la copie figée (PickProxy). */
export function sampleSkin(proxy) {
  proxy.bake();
  const byBone = new Map();
  let k = 0;
  for (const { m, list } of proxy.parts) {
    for (const vertex of list) {
      const bone = proxy.bones[k];
      let best = byBone.get(bone);
      if (!best) byBone.set(bone, (best = DIRECTIONS.map(() => ({ score: -Infinity, mesh: m, vertex }))));
      _p.fromArray(proxy.pos, k * 3);
      DIRECTIONS.forEach((d, i) => {
        const score = _p.dot(d);
        if (score > best[i].score) best[i] = { score, mesh: m, vertex };
      });
      k++;
    }
  }
  const out = [];
  for (const [bone, best] of byBone) {
    const name = proxy.skeleton?.bones[bone]?.name ?? '';
    const seen = new Set();
    for (const { mesh, vertex } of best) {
      if (seen.has(vertex)) continue;
      seen.add(vertex);
      out.push({ mesh, vertex, bone: name });
    }
  }
  return out;
}

/** Ces points dans la pose du moment (repère monde). */
export function readSkin(samples) {
  return samples.map(({ mesh, vertex }) => {
    const p = new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, vertex);
    if (mesh.isSkinnedMesh) mesh.applyBoneTransform(vertex, p);
    return p.applyMatrix4(mesh.matrixWorld);
  });
}

/** En portrait, la caméra tourne vers sa tête (turn : tangente de l'angle depuis le profil), à la même hauteur. */
export function turnedDir(dir, turn) {
  const level = Math.hypot(dir[0], dir[2]) || 1;
  const angle = Math.atan(turn);
  return [Math.sin(angle), dir[1] / level, Math.cos(angle)];
}
