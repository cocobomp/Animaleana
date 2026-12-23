// Le fantôme de son meilleur passage : la silhouette bleue de son cheval et de sa cavalière refait ce passage sur le
// sable, à la même allure. Elle emprunte leur peau et leurs os du moment (trois dessins au plus, aucune géométrie en
// plus) ; tout près d'eux elle s'efface, pour ne pas gêner.
import * as THREE from 'three';

import { ghostAt } from '../../sim/barrelRace.js';

const NEAR = [1.3, 3.2]; // (m : effacé tout près, entier au-delà)
const FADE = 0.45; // (s)
const RIDER_PARTS = 2; // (ses plus grandes pièces suffisent à la silhouette)
const _at = new THREE.Vector3();

const VERTEX = `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vSide;
  varying vec3 vEye;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
    vSide = transformedNormal;
    vEye = -mvPosition.xyz;
  }`;
const FRAGMENT = `
  uniform float uAlpha;
  varying vec3 vSide;
  varying vec3 vEye;
  void main() {
    float rim = 1.0 - abs(dot(normalize(vSide), normalize(vEye)));
    vec3 color = mix(vec3(0.05, 0.36, 0.95), vec3(0.55, 0.9, 1.0), rim * rim);
    gl_FragColor = vec4(color, (0.4 + 0.55 * rim * rim) * uAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Les plus grandes peaux de ce modèle (count au plus). */
function skinsOf(root, count) {
  const skins = [];
  root?.traverse((o) => { if (o.isSkinnedMesh && o.visible) skins.push(o); });
  return skins.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count).slice(0, count);
}

export class GhostRider {
  /** track : la trace gardée (barrelRace.js) ; toWorld : du repère de l'arène au monde. */
  constructor(game, track, toWorld) {
    Object.assign(this, { game, track, toWorld });
    this.move = new THREE.Matrix4(); // (du vrai cheval au fantôme)
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, uniforms: { uAlpha: { value: 0 } },
    });
    const { mount, avatar } = game.player;
    const coat = mount?.model.coatMesh;
    const skins = coat?.isSkinnedMesh ? [coat, ...skinsOf(avatar?.root, RIDER_PARTS)] : [];
    this.twins = skins.map((skin) => this.twinOf(skin));
    game.scene.add(...this.twins);
  }

  /** La même peau, les mêmes os, ailleurs : sa place est refaite au moment du dessin, quand le cheval a fini de bouger. */
  twinOf(skin) {
    const twin = new THREE.SkinnedMesh(skin.geometry, this.material);
    twin.bind(skin.skeleton, skin.bindMatrix);
    twin.bindMode = THREE.DetachedBindMode;
    twin.matrixAutoUpdate = false;
    twin.matrixWorldAutoUpdate = false;
    twin.frustumCulled = false;
    twin.visible = false;
    twin.raycast = () => {};
    twin.onBeforeRender = () => {
      this.follow();
      twin.matrixWorld.multiplyMatrices(this.move, skin.bindMatrix);
    };
    return twin;
  }

  follow() {
    const { position, rotation } = this.game.player.mount?.root ?? this.game.player.root;
    this.move.makeRotationY(this.place.heading - rotation.y);
    _at.set(position.x, 0, position.z).applyMatrix4(this.move);
    this.move.setPosition(this.place.x - _at.x, 0, this.place.z - _at.z);
  }

  /** Le fantôme à t secondes de course. */
  at(t) {
    const p = ghostAt(this.track, t);
    for (const twin of this.twins) twin.visible = !!p;
    if (!p) return;
    const { x, z } = this.toWorld(p);
    this.place = { x, z, heading: p.heading };
    const { position } = this.game.player.root;
    this.material.uniforms.uAlpha.value = THREE.MathUtils.smoothstep(Math.hypot(x - position.x, z - position.z), ...NEAR);
  }

  /** L'arrivée passée, il s'évapore. */
  fade(dt) {
    const { uAlpha } = this.material.uniforms;
    uAlpha.value = Math.max(0, uAlpha.value - dt / FADE);
  }

  /** (La peau et les os restent au cheval et à la cavalière.) */
  dispose() {
    this.game.scene.remove(...this.twins);
    this.material.dispose();
  }
}
