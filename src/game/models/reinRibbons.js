// Les rênes : des rubans croisés (visibles sous tous les angles) tendus à chaque image entre le mors et les mains
// (src/game/Player.js, updateReins). Quatre brins au plus : les deux rênes, et les deux bouts libres du western.

import * as THREE from 'three';

/** Points le long d'un brin, demi-largeur (m), brins. */
const N = 10;
const HALF = 0.009;
const STRANDS = 4;
/** Indices d'un brin : deux rubans de N − 1 carrés. */
const PER_STRAND = 2 * (N - 1) * 6;

/** Les points du brin qu'on tend. */
const _path = Array.from({ length: N }, () => new THREE.Vector3());

/** Le maillage des rênes, vide. */
export function reinMesh() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STRANDS * 2 * N * 2 * 3), 3));
  const idx = [];
  for (let ribbon = 0; ribbon < STRANDS * 2; ribbon++) {
    for (let i = 0; i < N - 1; i++) {
      const a = (ribbon * N + i) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.6, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.userData.handheld = true; // (se voit aussi dans un bâtiment : src/game/insideView.js)
  return mesh;
}

/** Un brin de from à to, par la courbe de Bézier de milieu mid (repère du monde) ; bend (facultatif) en déplace les points. */
export function layRein(mesh, strand, { from, mid, to, bend }) {
  const pos = mesh.geometry.attributes.position;
  _path.forEach((p, i) => {
    const t = i / (N - 1);
    p.copy(from).multiplyScalar((1 - t) * (1 - t)).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(to, t * t);
  });
  bend?.(_path);
  for (let i = 0; i < N; i++) {
    const p = _path[i];
    const o = (strand * 2 * N + i) * 2;
    pos.setXYZ(o, p.x, p.y + HALF, p.z);
    pos.setXYZ(o + 1, p.x, p.y - HALF, p.z);
    pos.setXYZ(o + N * 2, p.x + HALF, p.y, p.z);
    pos.setXYZ(o + N * 2 + 1, p.x - HALF, p.y, p.z);
  }
}

/** Fini : strands brins dessinés, dans la couleur du cuir. */
export function showReins(mesh, strands, color = 0x2a1a10) {
  mesh.visible = true;
  mesh.material.color.setHex(color);
  mesh.geometry.setDrawRange(0, strands * PER_STRAND);
  mesh.geometry.attributes.position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}
