// Le rétroviseur intérieur montre vraiment ce qu'il y a derrière : ses animaux à bord, la lunette arrière, et la route qui
// s'éloigne. Une petite image de la même scène, refaite quelques fois par seconde, seulement tant que la glace est à l'écran
// (sur un téléphone tenu debout, elle est souvent au-dessus).

import * as THREE from 'three';

import { screenTarget } from '../screenTarget.js';

const SIZE = { w: 384, h: 96 };
const EVERY = 1 / 15; // (s)
// Il regarde derrière, un peu vers le bas ; ni les lointains ni ce qui le touche (m).
const VIEW = { fov: 19, near: 0.12, far: 420, down: 0.055, ahead: -0.03 };
const TINT = 0xeef3f6; // (un miroir rend un peu moins de lumière, et la refroidit)

// (l'image du miroir est déjà en couleurs d'écran : la courbe n'y repasse pas)
const GLASS = {
  vertexShader: `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: `uniform sampler2D tRoad;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(sRGBTransferEOTF(texture2D(tRoad, vUv)).rgb * uTint, 1.0);
  #include <colorspace_fragment>
}`,
};

export class RearMirror {
  /** mirror : la glace (un plan tourné vers le conducteur). */
  constructor(renderer, mirror) {
    this.renderer = renderer;
    this.mirror = mirror;
    this.target = screenTarget(SIZE.w, SIZE.h);
    this.camera = new THREE.PerspectiveCamera(VIEW.fov, SIZE.w / SIZE.h, VIEW.near, VIEW.far);
    this.painted = mirror.material;
    this.material = new THREE.ShaderMaterial({ ...GLASS, toneMapped: false, uniforms: { tRoad: { value: this.target.texture }, uTint: { value: new THREE.Color(TINT) } } });
    this.since = EVERY;
    this.isSeen = false; // (la glace était dans la dernière image)
    mirror.onBeforeRender = () => { this.isSeen = true; };
  }

  /** Une image de temps en temps ; la glace ne se voit pas elle-même. */
  update(dt, scene) {
    this.since += dt;
    if (!this.isSeen || this.since < EVERY) return;
    this.since = 0;
    this.isSeen = false;
    const { mirror, camera } = this;
    mirror.material = this.material;
    camera.position.set(0, 0, VIEW.ahead);
    mirror.parent.localToWorld(camera.position.add(mirror.position));
    camera.quaternion.setFromEuler(new THREE.Euler(-VIEW.down, 0, 0));
    camera.updateMatrixWorld();
    this.draw(scene);
  }

  draw(scene) {
    const { mirror, camera, renderer } = this;
    const before = renderer.getRenderTarget();
    const { autoUpdate } = renderer.shadowMap;
    mirror.visible = false;
    renderer.shadowMap.autoUpdate = false; // (les ombres de l'image d'avant)
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(before);
      renderer.shadowMap.autoUpdate = autoUpdate;
      mirror.visible = true;
    }
  }

  dispose() {
    this.mirror.material = this.painted;
    this.mirror.onBeforeRender = () => {};
    this.target.dispose();
    this.material.dispose();
  }
}
