// Le fantôme de son meilleur passage : un ruban de poussière dorée qui file sur le sable, exactement là où le cheval
// était à ce moment-là. On le suit, on le double.
import * as THREE from 'three';

import { ghostAt } from '../../sim/barrelRace.js';

const TAIL = 16; // (points de la traîne)
const TAIL_STEP = 0.055; // (s entre deux points)
const HEIGHT = 0.55;

const VERTEX = `
  attribute float aAge;
  varying float vAge;
  uniform float uScale;
  void main() {
    vAge = aAge;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(uScale * (0.62 - 0.42 * aAge) / max(0.5, -mv.z), 120.0);
  }`;
const FRAGMENT = `
  varying float vAge;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float soft = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(vec3(1.0, 0.8, 0.42), soft * soft * (1.0 - vAge) * 0.75);
    if (gl_FragColor.a < 0.01) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class GhostRider {
  constructor(parent, track) {
    this.track = track;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TAIL * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAge', new THREE.BufferAttribute(Float32Array.from({ length: TAIL }, (_, i) => i / TAIL), 1));
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, uniforms: { uScale: { value: 900 } },
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
    parent.add(this.points);
  }

  /** Le fantôme à t secondes de course. */
  at(t) {
    const { position } = this.points.geometry.attributes;
    this.points.visible = !!ghostAt(this.track, t);
    if (!this.points.visible) return;
    for (let i = 0; i < TAIL; i++) {
      const p = ghostAt(this.track, Math.max(0, t - i * TAIL_STEP));
      if (p) position.setXYZ(i, p.x, HEIGHT + 0.08 * Math.sin(t * 9 - i * 0.7), p.z);
    }
    position.needsUpdate = true;
  }
}
