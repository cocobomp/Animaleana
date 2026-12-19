// Les objets de la vallée qui vont et viennent (src/game/Valley.js) : une page du carnet, les portes d'une course.

import * as THREE from 'three';

const GATE_HALF = 3.2; // m : demi-largeur entre les fanions
const COLORS = { start: 0x2f6b4f, gate: 0xd98a3d, finish: 0xf2eee6 };

export function buildPage() {
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), new THREE.MeshStandardMaterial({ color: 0xf4ecd8, emissive: 0xf4d79a, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf4d79a, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.position.y = 0.08;
  g.add(sheet, ring);
  g.userData.sheet = sheet;
  return g;
}

/** Deux fanions par porte, tournés en travers du chemin ; vert au départ, blanc à l'arrivée. */
export function buildGates(race, world) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.8 });
  const cloth = Object.fromEntries(Object.entries(COLORS).map(([k, color]) => [k, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.9 })]));
  const post = new THREE.CylinderGeometry(0.05, 0.06, 2.6, 8);
  const flag = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.95, -0.3), new THREE.Vector2(0, -0.6)]));
  const { points } = race;
  const last = points.length - 1;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(last, i + 1)];
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    let kind = 'gate';
    if (i === 0) kind = 'start';
    if (i === last) kind = 'finish';
    for (const s of [-1, 1]) {
      const x = p.x + Math.cos(heading) * s * GATE_HALF;
      const z = p.z - Math.sin(heading) * s * GATE_HALF;
      const pole = new THREE.Group();
      const stick = new THREE.Mesh(post, wood);
      stick.position.y = 1.2;
      stick.castShadow = true;
      const pennant = new THREE.Mesh(flag, cloth[kind]);
      pennant.position.y = 2.45;
      pole.add(stick, pennant);
      pole.position.set(x, world.heightAt(x, z), z);
      pole.rotation.y = heading + (s > 0 ? 0 : Math.PI);
      g.add(pole);
    }
  });
  return g;
}

export function disposeProp(root) {
  root?.removeFromParent();
  root?.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
}
