// Le rétroviseur intérieur montre vraiment ce qu'il y a derrière : ses animaux à bord, la lunette arrière, et la route qui
// s'éloigne. Une petite image de la même scène, refaite quelques fois par seconde, seulement quand on est au volant.

import * as THREE from 'three';

const SIZE = { w: 384, h: 96 };
const EVERY = 1 / 15; // (s)
// Il regarde derrière, un peu vers le bas ; ni les lointains ni ce qui le touche (m).
const VIEW = { fov: 19, near: 0.12, far: 420, down: 0.055, ahead: -0.03 };
const TINT = 0xdfe6ea; // (un miroir rend un peu moins de lumière, et la refroidit)

export class RearMirror {
  /** mirror : la glace (un plan tourné vers le conducteur). */
  constructor(renderer, mirror) {
    this.renderer = renderer;
    this.mirror = mirror;
    this.target = new THREE.WebGLRenderTarget(SIZE.w, SIZE.h);
    this.target.texture.colorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(VIEW.fov, SIZE.w / SIZE.h, VIEW.near, VIEW.far);
    this.painted = mirror.material;
    this.material = new THREE.MeshBasicMaterial({ map: this.target.texture, color: TINT });
    this.since = EVERY;
  }

  /** Une image de temps en temps ; la glace ne se voit pas elle-même. */
  update(dt, scene) {
    this.since += dt;
    if (this.since < EVERY) return;
    this.since = 0;
    const { mirror, camera, renderer } = this;
    mirror.material = this.material;
    camera.position.set(0, 0, VIEW.ahead);
    mirror.parent.localToWorld(camera.position.add(mirror.position));
    camera.quaternion.setFromEuler(new THREE.Euler(-VIEW.down, 0, 0));
    camera.updateMatrixWorld();
    const before = renderer.getRenderTarget();
    mirror.visible = false;
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(before);
      mirror.visible = true;
    }
  }

  dispose() {
    this.mirror.material = this.painted;
    this.target.dispose();
    this.material.dispose();
  }
}
