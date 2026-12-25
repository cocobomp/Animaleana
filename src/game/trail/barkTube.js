// Un tuyau d'écorce noueux qui s'affine : racine, radicelle, grosse branche. Sombre dessous, un peu de mousse dessus.
// (matière : rootBark.js)

import * as THREE from 'three';

import { noise3 } from '../models/noise3.js';

const TURN = Math.PI * 2;
const BARK = new THREE.Color(0x76665a);
const MOSS = new THREE.Color(0x56602f);
const UNDER = 0.42; // (part de lumière contre terre)
const MOSSY = 0.55;
const STEPS = 4; // (tronçons entre deux points)
const COLLAR = { part: 0.1, narrow: 0.45 }; // (une branche part du cœur du tronc : fine jusqu'à l'écorce)

export const barkCurve = (points) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));

/** Le bois en (x, y, z), sa face tournée vers le haut de up (-1 à 1). */
function toneAt(c, { x, y, z }, up) {
  const lit = UNDER + (1 - UNDER) * THREE.MathUtils.smoothstep(up, -0.75, 0.35);
  const moss = MOSSY * THREE.MathUtils.smoothstep(noise3(x * 1.7 + 3, y * 1.7, z * 1.7), 0.5, 0.72) * Math.max(0, up);
  return c.copy(BARK).lerp(MOSS, moss).multiplyScalar(lit * (0.86 + 0.28 * noise3(x * 6, y * 6, z * 6 + 5)));
}

/** Peint geo (normales et positions faites) ; uv : reste en mètres. */
export function barkPaint(geo) {
  const { position, normal } = geo.attributes;
  const colors = new Float32Array(position.count * 3);
  const [c, p] = [new THREE.Color(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i++) {
    toneAt(c, p.fromBufferAttribute(position, i), normal.getY(i));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Le tuyau le long de points [[x, y, z]], de thick à thin (rayons, m) ; isBranch : son début est caché dans un tronc. */
export function barkTube(points, { thick, thin, sides = 8, isBranch = false }) {
  const curve = barkCurve(points);
  const steps = Math.max(6, points.length * STEPS);
  const long = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, steps, 1, sides);
  const { position, uv } = geo.attributes;
  const v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const middle = curve.getPointAt(t);
    const knot = 0.13 * Math.sin(t * steps * 1.9 + points[0][0] * 5);
    const collar = isBranch ? THREE.MathUtils.lerp(COLLAR.narrow, 1, THREE.MathUtils.smoothstep(t, 0, COLLAR.part)) : 1;
    const radius = (thick + (thin - thick) * t) * collar;
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      const lump = 1 + 0.16 * Math.sin((j % sides) * 2.1 + t * 9) + knot;
      v.fromBufferAttribute(position, k).sub(middle).multiplyScalar(radius * lump).add(middle);
      position.setXYZ(k, v.x, v.y, v.z);
      uv.setXY(k, (j / sides) * TURN * thick, t * long);
    }
  }
  geo.computeVertexNormals();
  return barkPaint(geo).toNonIndexed();
}
