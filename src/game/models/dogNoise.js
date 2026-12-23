// Bruit à valeurs de la robe des chiens (dogCoat.js, dogPigment.js), lu dans une petite texture au lieu d'être calculé :
// un bruit demandait huit hachages par pixel, la robe en lit une dizaine, et chaque couche de poil recommence — presque
// tout le coût du chien dans les soins sur téléphone. Une seule texture de 128 Ko pour tous les chiens.

import * as THREE from 'three';

/** Côté de la texture (texels, puissance de 2 : elle se répète). */
export const NOISE_SIZE = 256;
/** Décalage, dans la texture, d'une tranche z du bruit à la suivante (premiers avec le côté : tranches sans lien). */
const SLICE = [37, 239];

/** Deux canaux : une valeur au hasard, et celle de la tranche z suivante (rg[1] de (x, y) = rg[0] de (x, y) + SLICE). */
export function noiseData(size = NOISE_SIZE) {
  const values = new Uint8Array(size * size);
  let seed = 7;
  for (let i = 0; i < values.length; i++) {
    seed = (seed * 16807) % 2147483647;
    values[i] = (seed >> 8) & 255;
  }
  const data = new Uint8Array(size * size * 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      data[i * 2] = values[i];
      data[i * 2 + 1] = values[((y + SLICE[1]) % size) * size + ((x + SLICE[0]) % size)];
    }
  }
  return data;
}

let texture = null;

/** La texture, faite à la première robe et partagée par tous les chiens (jamais libérée : 128 Ko). */
export function noiseTexture() {
  if (texture) return texture;
  texture = new THREE.DataTexture(noiseData(), NOISE_SIZE, NOISE_SIZE, THREE.RGFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.name = 'dog_noise';
  texture.needsUpdate = true;
  return texture;
}

/**
 * float cmpNoise(vec3) : 0 à 1, une valeur par case entière, fondues en douceur entre elles (uniforme cNoise).
 * float cmpMark(vec3) : le même, calculé (cmpHash de dogCoat.js), pour les marques seulement — plaques, merle, bringé,
 * mouchetures. La place des taches en dépend : avec un autre tirage, un chien déjà adopté changerait de robe.
 */
export const NOISE_F = /* glsl */ `
uniform sampler2D cNoise;
float cmpNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 rg = textureLod(cNoise, (i.xy + vec2(${SLICE[0]}.0, ${SLICE[1]}.0) * i.z + f.xy + 0.5) / ${NOISE_SIZE}.0, 0.0).rg;
  return mix(rg.x, rg.y, f.z);
}
float cmpMark(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cmpHash(i), cmpHash(i + vec3(1.0, 0.0, 0.0)), f.x),
                 mix(cmpHash(i + vec3(0.0, 1.0, 0.0)), cmpHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(cmpHash(i + vec3(0.0, 0.0, 1.0)), cmpHash(i + vec3(1.0, 0.0, 1.0)), f.x),
                 mix(cmpHash(i + vec3(0.0, 1.0, 1.0)), cmpHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`;
