// Le sac en plastique que le vent a accroché dans un buisson : il se gonfle et claque, plus fort quand un cheval en a peur.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { noise3 } from '../models/shapes.js';

const SIZE = { wide: 0.3, tall: 0.36, deep: 0.17 };
const FLAP = { calm: 0.35, scary: 1 };

const VERTEX = `#include <begin_vertex>
float loose = 0.25 + uv.y;
float gust = gTime * mix(3.1, 9.0, uFlap);
transformed += normal * (sin(position.y * 15.0 + gust) + sin(position.x * 19.0 - gust * 1.3)) * 0.02 * loose * uFlap;
transformed.x += sin(gust * 0.7 + position.y * 4.0) * 0.05 * loose * uFlap;`;

/** Une poche chiffonnée, ses deux anses en haut. */
function bagGeometry() {
  const geo = new THREE.SphereGeometry(1, 20, 16);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const mouth = Math.max(0, y - 0.35);
    const crumple = 0.88 + (noise3(x * 3.1 + 2, y * 3.1, z * 3.1) - 0.5) * 0.5 + (noise3(x * 8, y * 8 + 5, z * 8) - 0.5) * 0.16;
    const ears = Math.abs(Math.abs(x) - 0.45) < 0.24 ? mouth * 0.75 : -mouth * 0.35;
    position.setXYZ(i, x * SIZE.wide * crumple * (1 - mouth * 0.25), (y + ears) * SIZE.tall * (0.94 + crumple * 0.08), z * SIZE.deep * crumple * (1 - mouth * 0.7));
    uv.setXY(i, uv.getX(i), (y + 1) / 2);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Le sac posé en (x, y, z) ; setScary(vrai) : il claque plus fort. */
export function windBag({ x, y, z, turn }) {
  const flap = { value: FLAP.calm };
  const material = new THREE.MeshStandardMaterial({ color: 0xe9edf0, roughness: 0.32, side: THREE.DoubleSide, emissive: 0x5b6063, emissiveIntensity: 0.25 });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gTime: gfx.time, uFlap: flap });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float gTime;\nuniform float uFlap;').replace('#include <begin_vertex>', VERTEX);
  };
  material.defines = { USE_UV: '' };
  material.customProgramCacheKey = () => 'wind-bag';
  const mesh = new THREE.Mesh(bagGeometry(), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(0.25, turn, -0.3);
  mesh.castShadow = true;
  return { mesh, setScary: (isScary) => { flap.value = gfx.calm ? 0 : FLAP[isScary ? 'scary' : 'calm']; } };
}
