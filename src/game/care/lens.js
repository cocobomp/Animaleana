// Profondeur de champ des scènes de soin : l'animal et ce qu'on touche sont nets, le décor derrière lui s'adoucit, de
// plus en plus avec la distance. La scène est peinte dans une cible (couleurs linéaires, anticrénelage, profondeur),
// puis posée à l'écran avec un flou dont la taille dépend de la profondeur de chaque point ; un point net ne déborde
// jamais sur le flou d'à côté (pas de halo autour du poil). Sans WebGL 2 ou en cas d'échec : la scène se peint
// directement, nette partout.

import * as THREE from 'three';

import { hasCompactColor } from './sharpness.js';

const SAMPLES = 4; // (2 sur téléphone laissait des marches le long de l'animal, vu de tout près)
const TAPS = { high: 28, low: 16 };
const MAX_BLUR = 0.0125; // rayon du flou le plus fort, en part de la hauteur de l'image
const GOLDEN = 2.39996;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragment = (taps) => `
#include <common>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uPixel;
uniform float uNear, uFar, uFocus, uRange, uBlur;
varying vec2 vUv;
float distanceAt(vec2 uv) {
  float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}
float blurOf(float d) {
  float t = clamp((d - uFocus) / uRange, 0.0, 1.0);
  return uBlur * t * (2.0 - t);
}
void main() {
  // Au bord de l'animal, le point garde sa couleur anticrénelée : flouté avec le seul décor, le contour faisait des marches.
  float own = blurOf(distanceAt(vUv));
  own = min(own, blurOf(distanceAt(vUv + vec2(uPixel.x, 0.0))));
  own = min(own, blurOf(distanceAt(vUv - vec2(uPixel.x, 0.0))));
  own = min(own, blurOf(distanceAt(vUv + vec2(0.0, uPixel.y))));
  own = min(own, blurOf(distanceAt(vUv - vec2(0.0, uPixel.y))));
  vec3 sum = texture2D(tColor, vUv).rgb;
  float total = 1.0;
  if (own > 0.6) {
    float turn = 6.2831 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
    for (int i = 0; i < ${taps}; i++) {
      float r = sqrt((float(i) + 0.5) / ${taps}.0) * own;
      float a = float(i) * ${GOLDEN} + turn * 0.25;
      vec2 at = vUv + vec2(cos(a), sin(a)) * r * uPixel;
      float w = smoothstep(0.2, 0.7, blurOf(distanceAt(at)) / own);
      sum += min(texture2D(tColor, at).rgb, vec3(4.0)) * w;
      total += w;
    }
  }
  gl_FragColor = vec4(sum / total, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class CareLens {
  constructor(renderer, high) {
    this.renderer = renderer;
    this.isSupported = renderer.capabilities.isWebGL2 !== false && ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((x) => renderer.extensions.has(x));
    if (!this.isSupported) return;
    // (téléphone : des couleurs deux fois plus légères, pour une image plus fine à mémoire égale — sharpness.js)
    const color = !high && hasCompactColor(renderer) ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : { type: THREE.HalfFloatType };
    this.target = new THREE.WebGLRenderTarget(4, 4, { ...color, samples: SAMPLES, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: fragment(high ? TAPS.high : TAPS.low), depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, uPixel: { value: new THREE.Vector2() },
        uNear: { value: 0.05 }, uFar: { value: 60 }, uFocus: { value: 3 }, uRange: { value: 3 }, uBlur: { value: 0 },
      },
    });
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.size = new THREE.Vector2();
  }

  /** Peint la scène : nette jusqu'à focus (m de la caméra), au plus floue à focus + range. */
  render(scene, camera, { focus, range }) {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    const u = this.material.uniforms;
    u.uPixel.value.set(1 / this.size.x, 1 / this.size.y);
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uFocus.value = focus;
    u.uRange.value = range;
    u.uBlur.value = MAX_BLUR * this.size.y;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    const { autoUpdate, needsUpdate } = r.shadowMap;
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = false;
    r.render(this.scene, this.camera);
    Object.assign(r.shadowMap, { autoUpdate, needsUpdate });
  }

  dispose() {
    this.target?.depthTexture.dispose();
    this.target?.dispose();
    this.material?.dispose();
    this.quad?.geometry.dispose();
  }
}
