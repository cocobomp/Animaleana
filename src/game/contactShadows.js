// Ombres de contact : une tache douce et sombre au pied des arbres, des arbustes et des rochers, couchée sur le sol.
// Elle ancre les choses dans l'herbe, même sans soleil ou sans ombres portées (téléphone). Un seul appel de dessin.

import * as THREE from 'three';

import { fadeInMist } from './groundMist.js';

const SIZE = 64;
/** Force des taches sur un sol sans neige. */
export const CONTACT_OPACITY = 0.5;
const LIFT = 0.012; // (m : plus haute, elle passait en bande grise devant les pattes d'une bête près d'un arbre)
const STEP = 0.6;

let texture = null;

function blobTexture() {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  texture = new THREE.CanvasTexture(canvas);
  texture.userData.shared = true;
  return texture;
}

/** Les taches : spots { x, z, radius } ; heightAt(x, z) : le sol ; lift (m) : juste au-dessus. */
export function contactShadows(spots, heightAt, lift = LIFT) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0d120a, map: blobTexture(), transparent: true, opacity: CONTACT_OPACITY, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  fadeInMist(mat);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, spots.length);
  const m4 = new THREE.Matrix4();
  const tilt = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  spots.forEach(({ x, z, radius }, i) => {
    normal.set(heightAt(x - STEP, z) - heightAt(x + STEP, z), STEP * 2, heightAt(x, z - STEP) - heightAt(x, z + STEP)).normalize();
    tilt.setFromUnitVectors(up, normal);
    m4.compose(new THREE.Vector3(x, heightAt(x, z) + lift, z), tilt, new THREE.Vector3(radius, 1, radius));
    mesh.setMatrixAt(i, m4);
  });
  mesh.userData.noOccluder = true;
  mesh.renderOrder = 1;
  return mesh;
}
