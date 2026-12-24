// 🛣️ La route par où l'on arrive au parking : elle suit le terrain, tourne dans les prés et passe derrière la colline. On
// n'en voit pas le bout.

import * as THREE from 'three';

import { ROAD_IN, roadBend } from './townPlaces.js';

const STEP = 1.6; // (m)
// Au loin, elle se décolle un peu plus du pré (sinon les deux clignotent l'un dans l'autre).
const AFAR = { from: 60, to: 120 }; // (m)
const { smoothstep } = THREE.MathUtils;

/** Une bande de la route, entre a et c (m, depuis son milieu), lift m au-dessus du terrain (lift + far au loin). */
export function roadBand(world, [a, c], { lift, far, across = 1 }) {
  const long = ROAD_IN.z1 - ROAD_IN.z0;
  const middle = (ROAD_IN.x0 + ROAD_IN.x1) / 2;
  const geo = new THREE.PlaneGeometry(1, 1, across, Math.ceil(long / STEP));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const s = ROAD_IN.z0 + (0.5 - pos.getY(i)) * long;
    const { shift, lean } = roadBend(s);
    const side = (a + (pos.getX(i) + 0.5) * (c - a)) / Math.hypot(1, lean);
    const [x, z] = [middle + shift + side, s - side * lean];
    pos.setXYZ(i, x, world.heightAt(x, z) + lift + far * smoothstep(s, AFAR.from, AFAR.to), z);
  }
  geo.computeVertexNormals();
  return geo;
}
