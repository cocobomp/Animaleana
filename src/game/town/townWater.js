// 🏘️ L'eau de la fontaine : la surface qui ondule et les quatre filets qui tombent des goulots. Deux appels de dessin ;
// rien ne bouge avec « réduire les animations » que l'eau elle-même, lentement.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { stillWater } from '../stillWater.js';
import { FOUNTAIN } from './townProps.js';

const JET = { r: 0.022, steps: 9, push: 0.55, fall: 9.8 };
const FLOW = 1.5; // (vitesse des filets, en longueurs d'image par seconde)
const WATER_R = (FOUNTAIN.r - 0.2) * Math.cos(Math.PI / 8); // (m : du milieu à un des huit bords)
// L'eau du bassin : des pierres claires au fond, où dansent des lignes de lumière au soleil.
const BASIN = {
  color: 0x35575c, half: [WATER_R, WATER_R], round: WATER_R, depth: 0.42, floor: 0x8f8a7b, wall: 0x8d8676,
  ripple: [0.9, 0.09], lines: [0.8, 3], photo: 'fontaine',
};

/** Un filet d'eau : une parabole du goulot à la surface, qui s'effile puis s'élargit. */
function jet(angle) {
  const from = { r: 0.86, y: FOUNTAIN.spout - 0.08 };
  const time = Math.sqrt((2 * (from.y - FOUNTAIN.water)) / JET.fall);
  const pts = Array.from({ length: JET.steps + 1 }, (_, i) => {
    const t = (i / JET.steps) * time;
    const r = from.r + JET.push * t;
    return new THREE.Vector3(Math.cos(angle) * r, from.y - (JET.fall / 2) * t * t, Math.sin(angle) * r);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), JET.steps, JET.r, 6, false);
}

/** Des traits clairs qui descendent (texture des filets). */
function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(214,232,240,0.42)';
  x.fillRect(0, 0, 16, 64);
  for (let i = 0; i < 22; i++) {
    x.fillStyle = `rgba(255,255,255,${0.35 + ((i * 7) % 5) * 0.12})`;
    x.fillRect((i * 5) % 16, (i * 23) % 64, 2, 7 + ((i * 3) % 9));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** L'eau, au repère de la fontaine : { group, update(dt) }. */
export function fountainWater({ isFrozen }) {
  const group = new THREE.Group();
  const surface = new THREE.Mesh(
    new THREE.CircleGeometry(FOUNTAIN.r - 0.2, 8).rotateX(-Math.PI / 2).rotateY(Math.PI / 8),
    isFrozen ? new THREE.MeshStandardMaterial({ color: 0xc9d8de, roughness: 0.35 }) : stillWater(BASIN),
  );
  surface.position.y = FOUNTAIN.water;
  surface.receiveShadow = true;
  group.add(surface);
  if (isFrozen) return { group, update: () => {} };
  const map = streakTexture();
  const jets = new THREE.Mesh(
    mergeGeometries([0, 1, 2, 3].map((i) => jet((i / 4) * Math.PI * 2 + Math.PI / 4))),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.15, depthWrite: false, envMapIntensity: 1.3 }),
  );
  group.add(jets);
  return {
    group,
    update: (dt) => {
      map.offset.x -= dt * FLOW;
    },
  };
}
