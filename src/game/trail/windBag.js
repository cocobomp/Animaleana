// Le sac en plastique que le vent a accroché dans un buisson : il se gonfle et claque, plus fort quand un cheval en a peur.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { noise3 } from '../models/shapes.js';
import { tinted } from './tinted.js';

const SIZE = { wide: 0.21, tall: 0.23, deep: 0.13 };
const PLEATS = 9; // (les fronces, du ventre vers les anses)
const FILM = { white: [0x93a3ab, 0xf1f5f6], blue: [0x2a6596, 0x79bfe6] }; // (au creux d'un pli, sur la bosse ; bleu : on le voit sur la neige)
const HANDLE = { aside: 0.085, up: 0.235, radius: 0.066, band: 0.013 };
const FLAP = { calm: 0.35, scary: 1 };

const VERTEX = `#include <begin_vertex>
float loose = 0.25 + uv.y;
float gust = gTime * mix(3.1, 9.0, uFlap);
transformed += normal * (sin(position.y * 15.0 + gust) + sin(position.x * 19.0 - gust * 1.3)) * 0.015 * loose * uFlap;
transformed.x += sin(gust * 0.7 + position.y * 4.0) * 0.05 * loose * uFlap;`;

/** Le creux des plis du film au point (x, y, z) d'une boule : 1 sur une bosse, 0 au fond. */
function filmAt(x, y, z) {
  const pleat = Math.abs(Math.sin((Math.atan2(z, x) * PLEATS) / 2 + noise3(x * 2, y * 2, z * 2) * 1.6));
  const crease = Math.abs(noise3(x * 3.4 + 4, y * 3.4, z * 3.4) * 2 - 1);
  return Math.min(1, pleat * 1.5) * (0.35 + 0.65 * Math.min(1, crease * 2.4));
}

/** La poche : gonflée en bas, froncée en haut. film : ses deux teintes. */
function pouch(film) {
  const geo = new THREE.SphereGeometry(1, 38, 22);
  const { position, uv } = geo.attributes;
  const [low, high, c] = [new THREE.Color(film[0]), new THREE.Color(film[1]), new THREE.Color()];
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const bump = filmAt(x, y, z);
    const top = Math.max(0, y);
    const swell = 0.94 + (noise3(x * 1.5 + 7, y * 1.5, z * 1.5) - 0.5) * 0.55 - (1 - bump) * (0.09 + 0.13 * top);
    position.setXYZ(i, x * SIZE.wide * swell * (1 - 0.3 * top), y * SIZE.tall * swell, z * SIZE.deep * swell * (1 - 0.6 * top));
    uv.setXY(i, uv.getX(i), (y + 1) / 2);
    c.lerpColors(low, high, bump);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo.toNonIndexed();
}

/** Une anse : une bande de film repliée en boucle. */
function handle(side, film) {
  const geo = new THREE.TorusGeometry(HANDLE.radius, HANDLE.band, 5, 16).scale(0.8, 1.35, 0.55).rotateZ(-side * 0.35).rotateY(side * 0.5);
  geo.translate(side * HANDLE.aside, HANDLE.up, 0);
  const { uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1);
  return tinted(geo, film[1]);
}

/** Le sac posé en (x, y, z), tourné de turn ; isOnSnow : un sac bleu. setScary(vrai) : il claque plus fort. */
export function windBag({ x, y, z, turn, isOnSnow }) {
  const film = isOnSnow ? FILM.blue : FILM.white;
  const flap = { value: FLAP.calm };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, side: THREE.DoubleSide, emissive: 0x50575b, emissiveIntensity: 0.2 });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gTime: gfx.time, uFlap: flap });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float gTime;\nuniform float uFlap;').replace('#include <begin_vertex>', VERTEX);
  };
  material.customProgramCacheKey = () => 'wind-bag';
  const parts = [pouch(film), handle(-1, film), handle(1, film)];
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  parts.forEach((g) => g.dispose());
  mesh.position.set(x, y, z);
  mesh.rotation.set(0.25, turn, -0.3);
  mesh.castShadow = true;
  return { mesh, setScary: (isScary) => { flap.value = gfx.calm ? 0 : FLAP[isScary ? 'scary' : 'calm']; } };
}
