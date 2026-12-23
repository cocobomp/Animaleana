// Ombres allongées des animaux et des personnages en qualité basse (téléphone) : la carte d'ombre du téléphone ne garde
// que le décor (farmShadows.js) ; ce qui bouge projette une silhouette douce, couchée au sol à l'opposé du soleil, d'autant
// plus longue qu'il est bas. Un seul appel de dessin pour tous. Dans l'ombre d'un bâtiment, elle disparaît (la matière
// lit la carte d'ombre du décor).

import * as THREE from 'three';

const MAX = 48;
const REACH = 32; // (m autour du joueur)
const LIFT = 0.03;
const LONGEST = 3.2; // (en hauteurs de l'animal)
const STRENGTH = 0.62;
const PERSON = { height: 1.65, len: 0.42, thick: 0.42 };
// Un animal, en parts de sa longueur : hauteur du dos et épaisseur.
const TRUNK_TO_BODY = 1.35; // (longueur de l'animal, tête comprise, pour un tronc de 1)
const ANIMAL = { height: 0.72, thick: 0.3 };
const LOWEST_SUN = 0.06;

const silhouette = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vBlob;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlob = uv;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vBlob;')
    .replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
  // (épaules puis tête : la silhouette s'affine au bout, ce n'est pas une planche)
  float side = abs(vBlob.x - 0.5) * 2.0 / mix(1.0, 0.55, smoothstep(0.55, 1.0, vBlob.y));
  // (nette aux pieds, de plus en plus floue vers la tête)
  float soft = mix(0.45, 0.95, vBlob.y);
  float shape = (1.0 - smoothstep(1.0 - soft, 1.0, side)) * smoothstep(0.0, 0.08, vBlob.y) * (1.0 - smoothstep(0.3, 1.0, vBlob.y));
  float open = 1.0;
  #if NUM_DIR_LIGHT_SHADOWS > 0
    float shade = directionalLightShadows[ 0 ].shadowIntensity;
    open = clamp( ( getShadowMask() - 1.0 + shade ) / max( shade, 0.01 ), 0.0, 1.0 );
  #endif
  gl_FragColor = vec4( color, opacity * shape * open );`);
};

/** La silhouette au sol de body { position, heading, len, height, thick } : { length, width, back }, sun : vers le soleil. */
export function castShape(body, sun) {
  const flat = Math.hypot(sun.x, sun.z) || 1e-6;
  const reach = Math.min(LONGEST, flat / Math.max(LOWEST_SUN, sun.y)) * body.height;
  const along = Math.abs(Math.sin(body.heading) * sun.x + Math.cos(body.heading) * sun.z) / flat;
  const across = Math.sqrt(Math.max(0, 1 - along * along));
  const depth = Math.max(body.thick, along * body.len);
  return { length: reach + depth, width: Math.max(body.thick, across * body.len), back: depth / 2 };
}

export class CastBlobs {
  constructor(scene, world) {
    this.world = world;
    const material = new THREE.ShadowMaterial({ color: 0x1c2738, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = silhouette;
    // (pied de la silhouette à l'origine, tête vers +z)
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).scale(1, 1, -1).translate(0, 0, 0.5), material, MAX);
    material.side = THREE.DoubleSide;
    this.mesh.count = 0;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.userData.noOccluder = true;
    this.matrix = new THREE.Matrix4();
    this.turn = new THREE.Quaternion();
    this.tilt = new THREE.Quaternion();
    this.up = new THREE.Vector3(0, 1, 0);
    this.at = new THREE.Vector3();
    this.size = new THREE.Vector3();
    scene.add(this.mesh);
  }

  /** Tout ce qui projette une silhouette : animaux dehors, joueur à pied, aides, visiteurs (userData.visitor). */
  bodies(game) {
    const out = [];
    const person = (o) => out.push({ position: o.position, heading: o.heading ?? 0, ...PERSON });
    for (const e of game.entities.values()) {
      if (e.inside || !e.root.visible) continue;
      const len = e.data.look.bodyLen * e.scale * TRUNK_TO_BODY;
      out.push({ position: e.position, heading: e.heading, len, height: len * ANIMAL.height + (e.ridden ? 0.8 : 0), thick: len * ANIMAL.thick });
    }
    if (!game.player.mount && game.player.root?.visible !== false) person(game.player);
    for (const h of game.helpers.values()) if (h.root.visible) person(h);
    for (const o of game.scene.children) if (o.userData.visitor && o.visible) person({ position: o.position, heading: o.rotation.y });
    return out;
  }

  update(game) {
    const { world, mesh } = this;
    const sun = world.sunDir;
    const strength = sun.y > LOWEST_SUN && !game.interiors?.inside ? STRENGTH * world.sun.shadow.intensity : 0;
    mesh.visible = strength > 0.03;
    if (!mesh.visible) return;
    mesh.material.opacity = strength;
    this.turn.setFromAxisAngle(this.up, Math.atan2(-sun.x, -sun.z));
    const focus = game.player.position;
    let n = 0;
    for (const body of this.bodies(game)) {
      if (n >= MAX) break;
      if (Math.abs(body.position.x - focus.x) > REACH || Math.abs(body.position.z - focus.z) > REACH) continue;
      this.lay(n, body, sun);
      n += 1;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Couche la silhouette n au sol, dans la pente entre ses pieds et sa tête. */
  lay(n, body, sun) {
    const { length, width, back } = castShape(body, sun);
    const flat = Math.hypot(sun.x, sun.z) || 1e-6;
    const [dx, dz] = [-sun.x / flat, -sun.z / flat];
    const [x, z] = [body.position.x - dx * back, body.position.z - dz * back];
    const y = this.world.heightAt(x, z);
    const slope = Math.atan2(this.world.heightAt(x + dx * length, z + dz * length) - y, length);
    this.tilt.setFromAxisAngle(this.size.set(1, 0, 0), -slope).premultiply(this.turn);
    this.matrix.compose(this.at.set(x, y + LIFT, z), this.tilt, this.size.set(width, 1, length));
    this.mesh.setMatrixAt(n, this.matrix);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
