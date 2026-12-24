// Ombres au sol des animaux et des personnages en qualité basse (téléphone) : la carte d'ombre du téléphone ne garde que
// le décor (farmShadows.js) ; ce qui bouge projette l'ombre de ses propres volumes (castParts.js), couchée au sol à
// l'opposé du soleil. Un seul appel de dessin pour tous. Dans l'ombre d'un bâtiment, elle disparaît (castShade.js lit la
// carte d'ombre du décor). Dans une pièce, la lampe remplace le soleil (insideView.js) et l'ombre se pose au plancher.

import * as THREE from 'three';

import { MAX_PARTS, PART_SIZE, plainParts, readParts, shadowSkeleton } from './castParts.js';
import { castMaterial, SOFT } from './castShade.js';
import { INSIDE_LAYER } from './insideView.js';

const MAX = 48;
const REACH = 32; // (m autour du joueur)
const LIFT = 0.006; // (m : plus haute, elle passait en bande grise devant les pattes)
const LONGEST = 3.2; // (ombre la plus longue, en hauteurs de ce qui la fait)
const STRENGTH = 0.62;
const ROOM_STRENGTH = 0.85; // (dans une pièce, pour une ombre portée plus légère : KEY.shadow)
const LOWEST_SUN = 0.06;
const LOOK_AGAIN = 90; // (images entre deux recherches des os d'un personnage : il change de tenue)
const PERSON = { height: 1.65, len: 0.42, thick: 0.42 };
// Un animal sans os connus, en parts de sa longueur : hauteur du dos et épaisseur.
const TRUNK_TO_BODY = 1.35; // (longueur de l'animal, tête comprise, pour un tronc de 1)
const ANIMAL = { height: 0.72, thick: 0.3 };
const half = THREE.DataUtils.toHalfFloat;
const packHalves = (x, y) => (half(x) | (half(y) << 16)) >>> 0;

/** Les animaux du lieu, ceux qu'une épreuve prête le temps d'une partie (les veaux du lasso), et en ville les chiens des passants. */
const animalsOf = (game) => [...game.entities.values(), ...(game.activities?.session?.lentAnimals ?? []), ...(game.town?.otherDogs() ?? [])];

/** Le repère du soleil (sun : vers lui) : à travers et le long de l'ombre au sol, et le rayon. Jamais plus bas que LONGEST. */
export function sunFrame(sun) {
  const flat = Math.hypot(sun.x, sun.z) || 1e-6;
  const down = new THREE.Vector3(-sun.x / flat, 0, -sun.z / flat); // (vers où tombe l'ombre)
  const ray = new THREE.Vector3(sun.x, Math.max(sun.y, flat / LONGEST), sun.z).normalize();
  const across = new THREE.Vector3(down.z, 0, -down.x);
  return { across, down, ray, over: new THREE.Vector3().crossVectors(ray, across), stretch: Math.hypot(ray.x, ray.z) / ray.y };
}

/** Le rectangle du sol que couvre l'ombre de count capsules : à travers (left, right) et le long (from, to), en m. */
export function castArea(parts, count, { across, down, ray, stretch }) {
  const area = { left: Infinity, right: -Infinity, from: Infinity, to: -Infinity };
  for (let i = 0; i < count; i++) {
    for (const end of [0, 1]) {
      const [x, y, z] = [0, 1, 2].map((k) => parts[i * PART_SIZE + end * 3 + k]);
      const r = parts[i * PART_SIZE + 6 + end] + SOFT.ground + (SOFT.perMetre * y) / ray.y;
      const side = x * across.x + z * across.z;
      const far = x * down.x + z * down.z + y * stretch;
      area.left = Math.min(area.left, side - r);
      area.right = Math.max(area.right, side + r);
      area.from = Math.min(area.from, far - r / ray.y);
      area.to = Math.max(area.to, far + r / ray.y);
    }
  }
  return area;
}

export class CastBlobs {
  constructor(scene, world) {
    this.world = world;
    this.data = new THREE.DataTexture(new Uint32Array(MAX * MAX_PARTS * 4), MAX_PARTS, MAX, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
    this.data.internalFormat = 'RGBA32UI';
    this.uniforms = { castData: { value: this.data }, sunFrame: { value: new THREE.Matrix3() } };
    // (pied de l'ombre à l'origine, bout vers +z)
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).scale(1, 1, -1).translate(0, 0, 0.5);
    this.castAt = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    plane.setAttribute('castAt', this.castAt);
    this.mesh = new THREE.InstancedMesh(plane, castMaterial(this.uniforms), MAX);
    Object.assign(this.mesh, { count: 0, receiveShadow: true, frustumCulled: false, renderOrder: 1 });
    this.mesh.userData.noOccluder = true;
    this.mesh.layers.enable(INSIDE_LAYER);
    this.toSun = new THREE.Vector3();
    this.parts = new Float32Array(MAX_PARTS * PART_SIZE);
    this.skeletons = new WeakMap();
    this.frame = 0;
    this.matrix = new THREE.Matrix4();
    this.vector = new THREE.Vector3();
    this.wide = new THREE.Vector3();
    this.long = new THREE.Vector3();
    scene.add(this.mesh);
  }

  /** Tout ce qui fait de l'ombre : animaux dehors, joueur (à pied ou en selle), aides, visiteurs (userData.visitor). */
  bodies(game) {
    const out = [];
    const person = (o, anchor = o) => out.push({ kind: 'person', root: o.root ?? o, anchor: anchor.root ?? anchor, position: anchor.position, heading: o.heading ?? 0, ...PERSON });
    const room = game.interiors?.inside ? game.interiors.view : null;
    for (const e of animalsOf(game)) {
      // (en voiture, il est dans le repère de la voiture ; de la pièce, on ne voit pas ceux du dehors)
      if (e.inside || e.isAboard || e.isComing || !e.root.visible || room?.hides(e)) continue;
      const len = e.data.look.bodyLen * e.scale * TRUNK_TO_BODY;
      out.push({ kind: e.data.species, root: e.root, anchor: e.root, model: e.model, position: e.position, heading: e.heading, len, height: len * ANIMAL.height, thick: len * ANIMAL.thick });
    }
    // (l'ombre du personnage du moment : refait quand il met sa bombe, l'ancien laissait la sienne plantée au sol)
    const { avatar, heading, mount, root } = game.player;
    if (root?.visible !== false) person({ root: avatar?.root ?? root, heading }, mount?.root ? mount : game.player);
    for (const h of game.helpers.values()) if (h.root.visible && !room?.hides(h)) person(h);
    for (const o of game.scene.children) if (o.userData.visitor && o.visible && !room?.hides({ root: o })) person({ root: o, position: o.position, heading: o.rotation.y });
    return out;
  }

  /** Le squelette d'ombre d'un corps, cherché une fois (un personnage : de temps en temps, il change de tenue). */
  skeletonOf({ kind, root, model }) {
    const key = model ?? root;
    const known = this.skeletons.get(key);
    if (known && (model || this.frame - known.at < LOOK_AGAIN)) return known.skeleton;
    const skeleton = shadowSkeleton(kind, root, model);
    this.skeletons.set(key, { skeleton, at: this.frame });
    return skeleton;
  }

  update(game) {
    const { world, mesh } = this;
    this.isInside = !!game.interiors?.inside;
    const sun = this.isInside ? this.toSun.subVectors(world.sun.position, world.sun.target.position).normalize() : world.sunDir;
    const strength = sun.y > LOWEST_SUN ? (this.isInside ? ROOM_STRENGTH : STRENGTH) * world.sun.shadow.intensity : 0;
    mesh.visible = strength > 0.03;
    if (!mesh.visible) return;
    this.frame += 1;
    mesh.material.opacity = strength;
    const frame = sunFrame(sun);
    this.uniforms.sunFrame.value.set(
      frame.across.x, frame.over.x, frame.ray.x, frame.across.y, frame.over.y, frame.ray.y, frame.across.z, frame.over.z, frame.ray.z);
    const focus = game.player.position;
    let n = 0;
    for (const body of this.bodies(game)) {
      if (n >= MAX) break;
      if (Math.abs(body.position.x - focus.x) > REACH || Math.abs(body.position.z - focus.z) > REACH) continue;
      this.lay(n, body, frame);
      n += 1;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    this.castAt.needsUpdate = true;
    this.data.needsUpdate = true;
  }

  /** Couche l'ombre n au sol, dans sa pente, du pied au bout et d'un bord à l'autre. */
  lay(n, body, frame) {
    const skeleton = this.skeletonOf(body);
    const count = skeleton ? readParts(skeleton, body.anchor, this.parts) : plainParts(body, this.parts);
    this.write(n, count, frame);
    const { left, right, from, to } = castArea(this.parts, count, frame);
    const { across, down } = frame;
    const { x, y, z } = body.position;
    this.castAt.setXYZ(n, x, y, z);
    const side = (left + right) / 2;
    const foot = { x: x + across.x * side + down.x * from, z: z + across.z * side + down.z * from };
    const [width, length] = [right - left, to - from];
    const { ground, rise, bank } = this.groundUnder({ x, z }, foot, { x: down.x * length, z: down.z * length }, { x: across.x * width, z: across.z * width });
    // (penchée sans être raccourcie : vue de dessus, elle couvre toujours le même rectangle)
    this.matrix.makeBasis(
      this.wide.set(across.x * width, bank, across.z * width), this.vector.set(0, 1, 0), this.long.set(down.x * length, rise, down.z * length),
    ).setPosition(foot.x, ground + LIFT, foot.z);
    this.mesh.setMatrixAt(n, this.matrix);
  }

  /**
   * Le sol sous l'ombre : sa hauteur au pied, ce qu'il monte jusqu'au bout (along) et d'un bord à l'autre (over) ; dans
   * une pièce : le plancher, plat.
   */
  groundUnder(body, foot, along, over) {
    const { world } = this;
    if (this.isInside) return { ground: world.standHeight(body.x, body.z), rise: 0, bank: 0 };
    const mid = { x: foot.x + along.x / 2, z: foot.z + along.z / 2 };
    const ground = world.heightAt(foot.x, foot.z);
    const bank = world.heightAt(mid.x + over.x / 2, mid.z + over.z / 2) - world.heightAt(mid.x - over.x / 2, mid.z - over.z / 2);
    return { ground, rise: world.heightAt(foot.x + along.x, foot.z + along.z) - ground, bank };
  }

  /** Les capsules du corps n dans le repère du soleil, deux nombres par case. */
  write(n, count, { across, over, ray }) {
    const { data } = this.data.image;
    const seen = (at, axis) => this.parts[at] * axis.x + this.parts[at + 1] * axis.y + this.parts[at + 2] * axis.z;
    for (let i = 0; i < MAX_PARTS; i++) {
      const to = (n * MAX_PARTS + i) * 4;
      const a = i * PART_SIZE;
      if (i >= count) data[to + 2] = 0;
      else {
        data[to] = packHalves(seen(a, across), seen(a, over));
        data[to + 1] = packHalves(seen(a + 3, across), seen(a + 3, over));
        data[to + 2] = packHalves(this.parts[a + 6], this.parts[a + 7]);
        data[to + 3] = packHalves(seen(a, ray), seen(a + 3, ray));
      }
    }
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.data.dispose();
  }
}
