// 🌧️ La pluie des scènes de soin : de fins traits brillants, de la même finesse de près comme de loin (des lignes d'un
// pixel se voyaient à peine et s'effilochaient dans le flou du fond). Les gouttes tombent dans leur shader.

import * as THREE from 'three';

const FALL = { rain: { speed: 8, lean: 0.06 }, storm: { speed: 11, lean: 0.2 } }; // m/s ; penchée par le vent (m par m)
const DROP = { long: 0.36, thin: 0.0011 }; // m ; demi-largeur (part de la distance : environ un pixel et demi)
const NIGHT = 0x8090a8;
const DAY = 0xe6eef6;
const ORDER = 7;

const VERTEX = `
attribute vec4 aDrop; // sa place dans la zone (m), et sa hâte (0,8 à 1,2)
uniform float time;
uniform float speed;
uniform float lean;
uniform float top;
varying vec2 vAt;
varying float vFade;
void main() {
  vAt = position.xy;
  float low = mod(aDrop.y - time * speed * aDrop.w, top);
  vec3 fall = normalize(vec3(-lean, -1.0, 0.0));
  vec3 middle = vec3(aDrop.x - lean * (low - top * 0.5), low, aDrop.z);
  vec3 toEye = cameraPosition - middle;
  float far = length(toEye);
  vec3 side = normalize(cross(fall, toEye));
  vec3 at = middle - fall * position.y * ${(DROP.long / 2).toFixed(3)} + side * position.x * ${DROP.thin.toFixed(4)} * far;
  // (rien juste devant nos yeux : une seule goutte y barrerait toute l'image)
  vFade = smoothstep(1.6, 3.2, far);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;

const FRAGMENT = `
uniform vec3 color;
uniform float strength;
varying vec2 vAt;
varying float vFade;
void main() {
  // (la tête brille, la traîne s'efface)
  float along = smoothstep(1.0, -0.7, vAt.y) * smoothstep(-1.0, -0.86, vAt.y);
  gl_FragColor = vec4(color, along * (1.0 - vAt.x * vAt.x) * vFade * strength);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Les places de départ de count gouttes dans la zone box ({ x, spanX, z0, z1, top }, m). */
function dropPlaces(count, box, rng) {
  const places = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    places.set([box.x + (rng() - 0.5) * box.spanX, rng() * box.top, box.z0 + rng() * (box.z1 - box.z0), 0.8 + rng() * 0.4], i * 4);
  }
  return new THREE.InstancedBufferAttribute(places, 4);
}

/** La pluie sur la zone box : un objet dont userData.step(dt) fait tomber les gouttes. */
export function buildRain(keep, { box, count, rng, isStorm, isNight }) {
  const plane = new THREE.PlaneGeometry(2, 2);
  const geometry = keep(new THREE.InstancedBufferGeometry());
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('aDrop', dropPlaces(count, box, rng));
  geometry.instanceCount = count;
  const { speed, lean } = isStorm ? FALL.storm : FALL.rain;
  const time = { value: 0 };
  const material = keep(new THREE.ShaderMaterial({
    name: 'Pluie des soins',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      time, speed: { value: speed }, lean: { value: lean }, top: { value: box.top },
      color: { value: new THREE.Color(isNight ? NIGHT : DAY) }, strength: { value: isNight ? 0.4 : 0.55 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const rain = new THREE.Mesh(geometry, material);
  Object.assign(rain, { frustumCulled: false, renderOrder: ORDER });
  rain.userData.step = (dt) => { time.value += dt; };
  return rain;
}
