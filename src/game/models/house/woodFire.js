// Le feu derrière la vitre du poêle : des flammes qui montent et vacillent, des braises en bas. Il vit tout seul (le
// temps avance quand on le dessine), et ne coûte qu'un petit rectangle.

import * as THREE from 'three';

const VERTEX = `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform float uTime;
varying vec2 vAt;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
void main() {
  vec2 p = vAt;
  float sway = (noise(vec2(p.x * 3.0, p.y * 2.0 - uTime * 1.3)) - 0.5) * 0.24 * p.y;
  float tongues = noise(vec2((p.x + sway) * 7.0, p.y * 2.6 - uTime * 2.1)) * 0.62 + noise(vec2((p.x + sway) * 15.0, p.y * 5.0 - uTime * 3.4)) * 0.38;
  float bed = 1.0 - pow(abs(p.x - 0.5) * 2.0, 2.4);
  float heat = clamp(bed * (tongues * 1.55 - p.y * 1.25 + 0.1), 0.0, 1.0);
  vec3 color = mix(vec3(0.02, 0.008, 0.004), vec3(0.75, 0.13, 0.01), smoothstep(0.02, 0.3, heat));
  color = mix(color, vec3(1.0, 0.46, 0.06), smoothstep(0.25, 0.55, heat));
  color = mix(color, vec3(1.0, 0.82, 0.42), smoothstep(0.55, 0.95, heat));
  float log = smoothstep(0.2, 0.15, p.y + 0.02 * sin(p.x * 23.0)) * smoothstep(0.05, 0.12, p.x) * smoothstep(0.95, 0.88, p.x);
  float ember = noise(vec2(p.x * 26.0, p.y * 30.0 + uTime * 0.12));
  color = mix(color, mix(vec3(0.03, 0.012, 0.008), vec3(0.9, 0.2, 0.02), smoothstep(0.55, 0.9, ember)), log * 0.85);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const LOOP = 1000; // (s) : le temps repart de zéro avant que les petits téléphones n'y perdent en précision

export function woodFire(w, h) {
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uTime: { value: 0 } } });
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  fire.onBeforeRender = () => {
    material.uniforms.uTime.value = (performance.now() / 1000) % LOOP;
  };
  return fire;
}
