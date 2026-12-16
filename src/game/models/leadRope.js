// La longe en 3D : un tube fin (corde tressée) de la main à l'anneau du licol, qui pend quand elle est lâche
// (forme : ropePoints de src/sim/leading.js). Les sommets sont recalculés à chaque image dans un tampon fixe.
import * as THREE from 'three';

import { ropePoints, LEAD } from '../../sim/leading.js';

const POINTS = 14; // points le long de la corde
const SIDES = 6; // côtés du tube
const RADIUS = 0.011; // (m) une longe de 2 cm de diamètre
const SNAP = 0.12; // (m) petit bout de corde qui dépasse sous la main

const _t = new THREE.Vector3();
const _n = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(1, 0, 0);

function tubeIndex() {
  const idx = [];
  for (let i = 0; i < POINTS - 1; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * SIDES + j;
      const b = i * SIDES + ((j + 1) % SIDES);
      idx.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
  }
  return idx;
}

/** Une longe de la couleur donnée ; rope.update(hand, ring) la met en place (Vector3 du monde). */
export function createLeadRope(color = 0xc0392b) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POINTS * SIDES * 3), 3));
  geo.setIndex(tubeIndex());
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.name = 'leadRope';
  mesh.update = (hand, ring) => updateRope(mesh, hand, ring);
  mesh.dispose = () => {
    geo.dispose();
    mat.dispose();
  };
  return mesh;
}

function updateRope(mesh, hand, ring) {
  const pts = ropePoints(hand, ring, LEAD.ropeLen + SNAP, POINTS);
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < POINTS; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(POINTS - 1, i + 1)];
    _t.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    _n.crossVectors(_t, Math.abs(_t.y) > 0.95 ? SIDE : UP).normalize();
    _b.crossVectors(_t, _n);
    for (let j = 0; j < SIDES; j++) {
      const ang = (j / SIDES) * Math.PI * 2;
      _p.set(pts[i].x, pts[i].y, pts[i].z)
        .addScaledVector(_n, Math.cos(ang) * RADIUS)
        .addScaledVector(_b, Math.sin(ang) * RADIUS);
      pos.setXYZ(i * SIDES + j, _p.x, _p.y, _p.z);
    }
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
}
