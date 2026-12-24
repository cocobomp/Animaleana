// 🌧️ Les flaques des scènes de soin, quand il pleut dehors : un contour irrégulier, la terre détrempée autour, le ciel du
// moment qui s'y reflète de biais, le fond sombre vu de haut, et les ronds des gouttes. Posées par ambience.js.

import * as THREE from 'three';

const HALF = { min: 0.2, more: 0.26, long: 1.7 }; // m : demi-largeur la plus petite, ce que le hasard ajoute, allongement
const OVER_GROUND = 0.008; // m
const APART = 0.0005; // m : deux flaques qui se touchent ne scintillent pas
const ORDER = 2; // après la neige et les ombres posées au sol

const VERTEX = `
varying vec2 vAt;
varying vec3 vWorld;
varying float vSeed;
void main() {
  vAt = position.xy;
  vSeed = modelMatrix[3].x * 3.7 + modelMatrix[3].z * 5.3;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = `
uniform float time;
uniform vec3 skyTop;
uniform vec3 skyLow;
varying vec2 vAt;
varying vec3 vWorld;
varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Les ronds d'une goutte par case, qui s'élargissent et s'effacent : la pente de l'eau (x, z).
vec2 ripples(vec2 p, float pace) {
  vec2 cell = floor(p);
  float age = fract(time * pace + hash(cell + vSeed));
  float turn = floor(time * pace + hash(cell + vSeed));
  vec2 from = fract(p) - 0.35 - 0.3 * vec2(hash(cell + turn), hash(cell + turn + 7.0));
  float far = length(from);
  float wave = sin((far - age * 0.36) * 75.0) * smoothstep(0.07, 0.0, abs(far - age * 0.36)) * (1.0 - age);
  return from / max(far, 0.001) * wave;
}
void main() {
  float shape = length(vAt) + (noise(vAt * 2.1 + vSeed) - 0.5) * 0.7 + (noise(vAt * 6.5 - vSeed) - 0.5) * 0.2;
  float water = smoothstep(0.72, 0.64, shape);
  float soaked = smoothstep(0.98, 0.66, shape);
  if (soaked <= 0.0) discard;
  vec2 slope = (ripples(vWorld.xz * 5.0, 1.3) + ripples(vWorld.xz * 7.3 + 3.7, 1.7)) * 0.22;
  vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 view = normalize(vWorld - cameraPosition);
  float graze = pow(1.0 - max(dot(-view, normal), 0.0), 3.0);
  // (de loin, l'eau renvoie la ligne des arbres ; de plus près, le ciel)
  vec3 back = reflect(view, normal);
  float trees = 0.2 + 0.16 * noise(vec2(back.x / max(-back.z, 0.2) * 9.0 + vSeed, 1.0));
  vec3 mirrored = mix(vec3(0.045, 0.06, 0.04), mix(skyLow, skyTop, smoothstep(0.1, 0.8, back.y)) * 0.85, smoothstep(trees - 0.05, trees + 0.05, back.y));
  vec3 bottom = vec3(0.05, 0.043, 0.032);
  vec3 color = mix(vec3(0.028, 0.026, 0.018), mix(bottom, mirrored, clamp(0.16 + graze * 0.9, 0.0, 0.85)), water);
  gl_FragColor = vec4(color, max(water * 0.94, soaked * 0.5));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Les flaques, au plus une par place libre du sol. spots : ces places ([x, y, z]) ; count : combien ; rng ; size : la
 * taille de l'animal (m) ; skyTop, skyLow : le ciel qui s'y reflète. Renvoie un groupe, dont userData.step(dt) fait
 * vivre les ronds dans l'eau.
 */
export function buildPuddles(keep, { spots, count, rng, size, skyTop, skyLow }) {
  const group = new THREE.Group();
  const time = { value: 0 };
  group.userData.step = (dt) => { time.value += dt; };
  if (!spots.length) return group;
  const plane = keep(new THREE.PlaneGeometry(2, 2));
  const material = keep(new THREE.ShaderMaterial({
    name: 'Flaque',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { time, skyTop: { value: skyTop }, skyLow: { value: skyLow } },
    transparent: true,
    depthWrite: false,
  }));
  for (let i = 0; i < Math.min(count, spots.length); i++) {
    const [x, y = 0, z] = spots[Math.floor(rng() * spots.length)];
    const half = HALF.min + rng() * HALF.more * Math.max(0.6, size);
    const puddle = new THREE.Mesh(plane, material);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(x + (rng() - 0.5) * 0.3, y + OVER_GROUND + i * APART, z + 0.15);
    puddle.scale.set(half * HALF.long, half, 1);
    puddle.renderOrder = ORDER;
    group.add(puddle);
  }
  return group;
}
