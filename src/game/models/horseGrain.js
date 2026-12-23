// Grain du poil ras du cheval : une petite texture calculée une fois, qui se répète (des brins couchés le long de u, en
// touffes), lue par la matière de la robe (horseCoat.js). Réduite de loin par la carte graphique : jamais de scintillement,
// et bien moins chère qu'un bruit calculé à chaque pixel. R : clarté du brin ; G : pente en travers (relief).
import * as THREE from 'three';

const SIZE = 256;
/** Brins posés, passe par passe : touffes larges et pâles, puis brins fins : [nombre, demi-largeur, longueur, force] (points). */
const STROKES = [[260, 5, 80, 0.12], [1000, 2.2, 52, 0.19], [3400, 0.9, 30, 0.32]];
/** Répétitions de la texture par mètre : le long du poil et en travers ; sur la tête et les oreilles, poil plus ras (× head) et plus lisse. */
export const GRAIN_REPEAT = { along: 3.4, across: 5.2, head: 2.1, headK: 0.42 };

function random(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Un brin : clair ou sombre, effilé aux deux bouts, un peu courbe ; il se poursuit de l'autre côté de l'image. */
function layStroke(height, rnd, [, half, length, force]) {
  const len = length * (0.5 + rnd());
  const [u0, v0] = [rnd() * SIZE, rnd() * SIZE];
  const [slope, bend] = [(rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.0016];
  const light = (rnd() < 0.5 ? -1 : 1) * force * (0.4 + 0.6 * rnd());
  for (let i = 0; i < len; i++) {
    const v = v0 + slope * i + bend * i * i;
    const taper = Math.sin((Math.PI * i) / len);
    for (let j = Math.floor(v - half * 2); j <= v + half * 2; j++) {
      const k = Math.exp(-(((j - v) / half) ** 2)) * taper;
      height[(((j % SIZE) + SIZE) % SIZE) * SIZE + (Math.floor(u0 + i) % SIZE)] += light * k;
    }
  }
}

/** Points de la texture (deux octets chacun), centrés sur 128. */
export function grainPixels() {
  const rnd = random(4321);
  const height = new Float32Array(SIZE * SIZE);
  for (const pass of STROKES) for (let n = 0; n < pass[0]; n++) layStroke(height, rnd, pass);
  const mean = height.reduce((t, x) => t + x, 0) / height.length;
  const byte = (x) => Math.max(0, Math.min(255, Math.round(128 + 127 * x)));
  const data = new Uint8Array(SIZE * SIZE * 2);
  for (let v = 0; v < SIZE; v++) for (let u = 0; u < SIZE; u++) {
    const at = (j) => height[((j + SIZE) % SIZE) * SIZE + u];
    data[(v * SIZE + u) * 2] = byte(at(v) - mean);
    data[(v * SIZE + u) * 2 + 1] = byte((at(v + 1) - at(v - 1)) * 0.9);
  }
  return data;
}

let texture = null;

/** La texture, partagée par tous les chevaux. */
export function grainTexture() {
  if (texture) return texture;
  texture = new THREE.DataTexture(grainPixels(), SIZE, SIZE, THREE.RGFormat);
  Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  texture.userData.shared = true;
  return texture;
}

const f = (x) => Number(x).toFixed(4);

/**
 * hCoatGrain(P, N, tête, membre, oreille) : clarté et pente du poil (autour de 0) à la place P au repos. Le poil est
 * couché vers l'arrière sur le corps, vers le bas sur les membres, vers le bout du nez sur la tête, vers la pointe sur
 * l'oreille ; fondu là où il change de sens.
 */
export const GRAIN_GLSL = /* glsl */ `
uniform sampler2D hGrainMap;
vec2 hCoatGrain(vec3 P, vec3 N, float head, float leg, float ear) {
  vec3 f = ear > 0.5 ? vec3(0.0, 0.97, 0.24) : head > 0.5 ? vec3(0.0, -0.41, 0.91) : leg > 0.5 ? vec3(0.0, -0.997, -0.08) : vec3(0.0, -0.42, -0.91);
  float keep = smoothstep(0.04, 0.3, abs(head - 0.5)) * smoothstep(0.04, 0.3, abs(leg - 0.5));
  float fine = head > 0.5 ? ${f(GRAIN_REPEAT.head)} : 1.0;
  P *= fine;
  float s = dot(P, f) * ${f(GRAIN_REPEAT.along)};
  vec2 flat2 = texture2D(hGrainMap, vec2(s, P.x * ${f(GRAIN_REPEAT.across)})).rg;
  vec2 side = texture2D(hGrainMap, vec2(s, dot(P, vec3(0.0, -f.z, f.y)) * ${f(GRAIN_REPEAT.across)})).rg;
  return (mix(flat2, side, smoothstep(0.5, 0.75, abs(N.x))) * 2.0 - 1.0) * keep * (head > 0.5 ? ${f(GRAIN_REPEAT.headK)} : 1.0);
}`;
