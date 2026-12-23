// Guirlandes d'ampoules au-dessus de l'arène western : éteintes le jour (verre clair), dorées le soir, avec un halo. Une
// seule forme répétée ; aucune vraie lumière (elle recompilerait toutes les matières de la ferme).
import * as THREE from 'three';

import { MeshBatch } from '../models/shapes.js';
import { plain, rod } from '../models/propKit.js';

const GAP = 0.95; // (m entre deux ampoules)
const SAG = 0.55;
const BULB = 0.055;
const WARM = 0xffc46b;
const HALO = 0.75;
const FULL_SPAN = 11; // (m : en dessous, la guirlande pend moins)
const POOL = { depth: 9, over: 3, y: 0.035, opacity: 0.5, inward: 3 }; // (la lueur dorée sur le sable, vers l'intérieur)

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad?.addColorStop(0, 'rgba(255, 214, 140, 0.95)');
  grad?.addColorStop(0.25, 'rgba(255, 190, 105, 0.4)');
  grad?.addColorStop(1, 'rgba(255, 170, 80, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** La lueur au sol sous chaque guirlande : des taches douces, sans vraie lumière. */
function lightPools(spans, map) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  });
  const pools = new THREE.InstancedMesh(geo, mat, spans.length);
  const at = new THREE.Object3D();
  spans.forEach(([a, b], i) => {
    const [x, z] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
    const k = 1 - POOL.inward / Math.hypot(x, z);
    at.position.set(x * k, POOL.y, z * k);
    at.rotation.y = -Math.atan2(b[2] - a[2], b[0] - a[0]);
    at.scale.set(Math.hypot(b[0] - a[0], b[2] - a[2]) + POOL.over * 2, 1, POOL.depth);
    at.updateMatrix();
    pools.setMatrixAt(i, at.matrix);
  });
  return pools;
}

/** spans : [[a, b], …], des points [x, y, z]. Renvoie { group, set(k) } ; k : 0 (jour) à 1 (nuit). */
export function stringLights(spans) {
  const group = new THREE.Group();
  const batch = new MeshBatch();
  const cord = plain(0x33302b, 0.9);
  const bulbs = [];
  for (const [a, b] of spans) {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(3, Math.round(length / GAP));
    const sag = SAG * Math.min(1, length / FULL_SPAN);
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < 14; i++) rod(batch, cord, at(i / 14), at((i + 1) / 14), 0.009, 3);
    for (let i = 1; i < n; i++) bulbs.push(at(i / n));
  }
  batch.build(group, { shadow: false, receive: false });
  const glass = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: 0.25, emissive: WARM, emissiveIntensity: 0 });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(BULB, 8, 6), glass, bulbs.length);
  const m4 = new THREE.Matrix4();
  bulbs.forEach(([x, y, z], i) => mesh.setMatrixAt(i, m4.makeTranslation(x, y - BULB, z)));
  group.add(mesh);
  const glowMap = haloTexture();
  const halo = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bulbs.flatMap(([x, y, z]) => [x, y - BULB, z]), 3)),
    new THREE.PointsMaterial({ map: glowMap, size: HALO, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  const pools = lightPools(spans, glowMap);
  halo.visible = pools.visible = false;
  group.add(halo, pools);
  const set = (k) => {
    glass.emissiveIntensity = k * 2.4;
    halo.visible = pools.visible = k > 0.02;
    halo.material.opacity = k * 0.8;
    pools.material.opacity = k * POOL.opacity;
  };
  return { group, set };
}
