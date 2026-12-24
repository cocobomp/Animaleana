// Ombres au sol des animaux et des personnages en qualité basse (téléphone) : la carte d'ombre du téléphone ne garde que
// le décor (farmShadows.js) ; ce qui bouge projette l'ombre de ses propres volumes (castParts.js), couchée au sol à
// l'opposé du soleil ou de la lune (castLight.js). Un seul appel de dessin pour tous. Dans l'ombre d'un bâtiment, elle
// disparaît (castShade.js lit la carte d'ombre du décor) ; reste le contact, le sol plus sombre tout près des pieds et sous
// le ventre, qui remplace le disque flou des modèles (softShade.js). Dans une pièce, l'ombre se pose au plancher.

import * as THREE from 'three';

import { contactArea } from './castContact.js';
import { castLight } from './castLight.js';
import { MAX_PARTS, PART_SIZE, plainParts, readParts, shadowSkeleton } from './castParts.js';
import { castMaterial, SOFT } from './castShade.js';
import { gfx } from './gfx.js';
import { INSIDE_LAYER } from './insideView.js';
import { SoftShades } from './softShade.js';

const MAX = 48;
// Distances (m) au joueur : jusqu'où une ombre est entière, puis où il n'y en a plus. Au soleil ; sous la lune, et le contact.
const REACH = { sun: [28, 32], near: [10, 14] };
// Un corps posé plus haut que le sol (m : un nid, une table, une marche) : là-haut, seul son disque flou le suit.
const RAISED = [0.02, 0.06];
const LEAST_SHARE = 0.03; // (part de la lumière du sol : en dessous, une ombre ne se voit pas)
// À l'ombre, le sol n'a plus que la lumière du ciel : bleue le jour, presque rien la nuit.
const TINT = { day: new THREE.Color(0x1c2738), night: new THREE.Color(0x06070a) };
const LIFT = 0.006; // (m : plus haute, elle passait en bande grise devant les pattes)
const LONGEST = 3.2; // (ombre la plus longue, en hauteurs de ce qui la fait)
const LOOK_AGAIN = 90; // (images entre deux recherches des os d'un personnage : il change de tenue)
const PERSON = { height: 1.65, len: 0.42, thick: 0.42 };
// Un animal sans os connus, en parts de sa longueur : hauteur du dos et épaisseur.
const TRUNK_TO_BODY = 1.35; // (longueur de l'animal, tête comprise, pour un tronc de 1)
const ANIMAL = { height: 0.72, thick: 0.3 };
const half = THREE.DataUtils.toHalfFloat;
const packHalves = (x, y) => (half(x) | (half(y) << 16)) >>> 0;
/** Ce qu'on voit encore d'une ombre à cette distance (ou à cette hauteur). */
const shareAt = (away, [full, none]) => 1 - THREE.MathUtils.smoothstep(away, full, none);
const NOWHERE = { left: Infinity, right: -Infinity, from: Infinity, to: -Infinity };
/** Le rectangle qui couvre les deux. */
const around = (a, b) => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), from: Math.min(a.from, b.from), to: Math.max(a.to, b.to) });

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
  // (à chaque image, pour chaque corps : aucun tableau de passage)
  for (let part = 0; part < count * PART_SIZE; part += PART_SIZE) {
    for (let end = 0; end < 2; end++) {
      const x = parts[part + end * 3];
      const y = parts[part + end * 3 + 1];
      const z = parts[part + end * 3 + 2];
      const r = parts[part + 6 + end] + SOFT.ground + (SOFT.perMetre * y) / ray.y;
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
    this.uniforms = {
      castData: { value: this.data }, sunFrame: { value: new THREE.Matrix3() }, upInSun: { value: new THREE.Vector3() }, sunShare: { value: 0 },
    };
    // (pied de l'ombre à l'origine, bout vers +z)
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).scale(1, 1, -1).translate(0, 0, 0.5);
    // Par corps : ses pieds ; ce qu'on voit de son ombre et de son contact ; la place du contact (milieu, demi-tailles).
    this.each = {};
    for (const [name, size] of [['castAt', 3], ['castShare', 2], ['castRoom', 4]]) {
      this.each[name] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * size).fill(1), size);
      plane.setAttribute(name, this.each[name]);
    }
    this.mesh = new THREE.InstancedMesh(plane, castMaterial(this.uniforms), MAX);
    Object.assign(this.mesh, { count: 0, receiveShadow: true, frustumCulled: false, renderOrder: 1 });
    this.mesh.userData.noOccluder = true;
    this.mesh.layers.enable(INSIDE_LAYER);
    this.toLamp = new THREE.Vector3();
    this.discs = new SoftShades();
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
    const { world, mesh, uniforms } = this;
    this.isInside = !!game.interiors?.inside;
    const light = castLight(world, this.isInside ? this.toLamp.subVectors(world.sun.position, world.sun.target.position).normalize() : null);
    const isCast = light.share > LEAST_SHARE;
    mesh.visible = isCast || gfx.fine.value > 0;
    if (!mesh.visible) return void this.discs.giveBack();
    this.frame += 1;
    const frame = sunFrame(light.from);
    const { across, over, ray } = frame;
    uniforms.sunShare.value = light.share;
    uniforms.sunFrame.value.set(across.x, over.x, ray.x, across.y, over.y, ray.y, across.z, over.z, ray.z);
    uniforms.upInSun.value.set(across.y, over.y, ray.y);
    mesh.material.color.lerpColors(TINT.day, TINT.night, light.night);
    mesh.count = this.layAll(game, { frame, isCast, castReach: light.from === world.moonDir ? REACH.near : REACH.sun });
    for (const data of [mesh.instanceMatrix, this.data, ...Object.values(this.each)]) data.needsUpdate = true;
  }

  /** Couche l'ombre et le contact de chaque corps assez proche ; le disque flou de son modèle s'efface d'autant. */
  layAll(game, { frame, isCast, castReach }) {
    const focus = game.player.position;
    let n = 0;
    this.discs.begin();
    for (const body of this.bodies(game)) {
      if (n >= MAX) break;
      const { x, y, z } = body.position;
      const away = Math.hypot(x - focus.x, z - focus.z);
      const cast = isCast ? shareAt(away, castReach) : 0;
      const isNear = gfx.fine.value > 0 && away < REACH.near[1];
      const contact = isNear ? shareAt(away, REACH.near) * shareAt(y - this.floorAt(body.position), RAISED) : 0;
      this.discs.fade(body, gfx.fine.value * contact);
      if (cast + contact > 0 && this.lay(n, body, { frame, cast, contact })) n += 1;
    }
    this.discs.end();
    return n;
  }

  /** Prépare l'ombre n ; cast, contact : ce qu'on en voit. Faux : rien à dessiner (un corps haut dans les airs). */
  lay(n, body, { frame, cast, contact }) {
    const { parts, each } = this;
    const skeleton = this.skeletonOf(body);
    const count = skeleton ? readParts(skeleton, body.anchor, parts) : plainParts(body, parts);
    const near = contact > 0 ? contactArea(parts, count, frame) : NOWHERE;
    const isNear = near.left < near.right;
    if (cast === 0 && !isNear) return false;
    this.write(n, count, frame);
    each.castAt.setXYZ(n, body.position.x, body.position.y, body.position.z);
    each.castShare.setXY(n, cast, isNear ? contact : 0);
    if (isNear) each.castRoom.setXYZW(n, (near.left + near.right) / 2, (near.from + near.to) / 2, (near.right - near.left) / 2, (near.to - near.from) / 2);
    this.place(n, body.position, frame, cast > 0 ? around(near, castArea(parts, count, frame)) : near);
    return true;
  }

  /** Couche le rectangle n au sol, dans sa pente, du pied au bout et d'un bord à l'autre. */
  place(n, { x, z }, { across, down }, { left, right, from, to }) {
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

  /** Le sol où l'ombre se couche, sous un corps : le plancher dans une pièce. */
  floorAt({ x, z }) {
    return this.isInside ? this.world.standHeight(x, z) : this.world.heightAt(x, z);
  }

  /**
   * Le sol sous l'ombre : sa hauteur au pied, ce qu'il monte jusqu'au bout (along) et d'un bord à l'autre (over) ; dans
   * une pièce : le plancher, plat.
   */
  groundUnder(body, foot, along, over) {
    const { world } = this;
    if (this.isInside) return { ground: this.floorAt(body), rise: 0, bank: 0 };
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
    this.discs.giveBack();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.data.dispose();
  }
}
