// Les traces de pas : sabots, chaussures et pattes marquent la neige, le sable et un peu la terre, à l'endroit exact où
// chacun s'est posé (horseSteps.js, avatarGait.js, pied tenu des chiens et des chats). Un seul objet instancié, un seul
// appel de dessin, un nombre fixe de traces : les plus vieilles sont remplacées, et toutes s'effacent avec le temps.
// Logique : src/sim/tracks.js.

import * as THREE from 'three';

import { inShowground } from '../sim/activities.js';
import { FADES_FROM, isMarked, kickUp, printOn, snowDepth, TRACKS, TRACK_KIND, TRACK_SIZE } from '../sim/tracks.js';
import { reducedMotion } from '../ui/dom.js';
import { drainFootfalls } from './footfalls.js';
import { gfx } from './gfx.js';
import { groundSample } from './groundMask.js';
import { snowPlace } from './groundSnow.js';
import { enclosure, inside } from './nav.js';

const CELL = 48; // (pixels par forme : de près, une trace en couvre une centaine)
const KINDS = 4;
const LIFT = 0.012; // (m au-dessus du sol)
const NEAR = 30; // (m : plus loin, une trace ne se voit pas)
const PAW_NEAR = 14;
/** Taille des onglons (1 : la vache) des bêtes à pied fourchu. */
const CLOVEN = { cow: 1, sheep: 0.5, goat: 0.5 };
const UP = 0.25; // (m au-dessus du terrain : il n'y pose pas les pieds)
const SURFACE_ID = { snow: 0, sand: 1, dirt: 2 };
const LIVES = Object.keys(SURFACE_ID).map((surface) => TRACKS.life[surface]);

const ellipse = (x, y, cx, cy, rx, ry) => 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
const soft = (v, w) => Math.max(0, Math.min(1, v / w + 0.5));

/** Profondeur (0 à 1) d'une trace en (x, y), de -1 à 1, l'avant vers +y. */
const SHAPES = [
  // Sabot : plus large que long à l'avant, échancré à l'arrière, la sole un peu moins profonde que la paroi.
  (x, y) => {
    const out = soft(ellipse(x, y, 0, 0.04, 0.68 + 0.08 * y, 0.8), 0.34);
    const sole = soft(ellipse(x, y, 0, -0.05, 0.4, 0.5), 0.7);
    const frog = soft(1 - Math.abs(x) / (0.05 + 0.3 * Math.max(0, -0.1 - y)), 0.8) * soft(-0.1 - y, 0.3);
    return out * (1 - 0.18 * sole) * (1 - 0.75 * frog);
  },
  // Chaussure : semelle et talon, séparés par la cambrure.
  (x, y) => {
    const front = soft(ellipse(x, y, 0, 0.32, 0.36, 0.5), 0.2);
    const heel = soft(ellipse(x, y, 0, -0.56, 0.28, 0.3), 0.24);
    const arch = soft(ellipse(x, y, 0, -0.15, 0.22, 0.44), 0.3) * 0.8;
    const tread = 0.95 + 0.05 * Math.sin(y * 30);
    return Math.max(front, heel, arch) * tread;
  },
  // Patte : le coussinet et quatre doigts.
  (x, y) => {
    let d = soft(ellipse(x, y, 0, -0.3, 0.44, 0.36), 0.2);
    for (const [cx, cy] of [[-0.52, 0.14], [-0.2, 0.52], [0.2, 0.52], [0.52, 0.14]]) d = Math.max(d, soft(ellipse(x, y, cx, cy, 0.19, 0.26), 0.3));
    return d;
  },
  // Pied fourchu (vache, mouton, chèvre) : deux onglons en amande, plus profonds à la pointe.
  (x, y) => {
    const toe = Math.abs(x) - 0.3 + 0.06 * y;
    return soft(ellipse(toe, y, 0, 0, 0.27, 0.78), 0.3) * (0.85 + 0.15 * y);
  },
];

function shapeTexture() {
  const w = CELL * KINDS;
  const data = new Uint8Array(w * CELL);
  for (let j = 0; j < CELL; j++) {
    for (let i = 0; i < w; i++) {
      const u = (((i % CELL) + 0.5) / CELL) * 2.3 - 1.15;
      const v = ((j + 0.5) / CELL) * 2.3 - 1.15;
      data[j * w + i] = 255 * SHAPES[Math.floor(i / CELL)](u, v);
    }
  }
  const tex = new THREE.DataTexture(data, w, CELL, THREE.RedFormat);
  tex.unpackAlignment = 1;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const VERTEX = `
  attribute vec4 aPlace; // x, y, z, naissance (s)
  attribute vec4 aShape; // sin, cos du cap, taille, forme
  attribute vec4 aGround; // pentes x et z, force, sol
  uniform float uTime;
  uniform vec3 uLife;
  varying vec2 vUv;
  varying vec2 vDir;
  varying float vKind;
  varying float vFade;
  varying float vGround;
  #include <fog_pars_vertex>
  void main() {
    float life = aGround.w < 0.5 ? uLife.x : aGround.w < 1.5 ? uLife.y : uLife.z;
    float age = (uTime - aPlace.w) / life;
    vFade = aGround.z * (1.0 - smoothstep(${FADES_FROM}, 1.0, age));
    vUv = position.xz + 0.5;
    vKind = aShape.w;
    vGround = aGround.w;
    vDir = aShape.xy;
    vec2 p = position.xz * aShape.z * step(age, 1.0) * step(0.001, aGround.z);
    vec2 q = vec2(p.y * aShape.x + p.x * aShape.y, p.y * aShape.y - p.x * aShape.x);
    vec3 world = vec3(aPlace.x + q.x, aPlace.y + dot(q, aGround.xy), aPlace.z + q.y);
    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    // (un peu rapprochée de l'œil sur son rayon : le maillage du terrain, plus grossier que sa hauteur, la cachait)
    gl_Position = projectionMatrix * vec4(mvPosition.xyz * 0.99, 1.0);
    #include <fog_vertex>
  }`;

const FRAGMENT = `
  uniform sampler2D tShape;
  uniform vec3 uSun;
  varying vec2 vUv;
  varying vec2 vDir;
  varying float vKind;
  varying float vFade;
  varying float vGround;
  #include <fog_pars_fragment>
  float depthAt(vec2 uv) {
    vec2 c = clamp(uv, 0.02, 0.98);
    return texture2D(tShape, vec2((c.x + vKind) / ${KINDS.toFixed(1)}, c.y)).r;
  }
  void main() {
    float d = depthAt(vUv);
    // Les bords du creux prennent le soleil ou l'ombre selon leur côté.
    float e = 0.035;
    vec2 g = vec2(depthAt(vUv + vec2(e, 0.0)) - depthAt(vUv - vec2(e, 0.0)), depthAt(vUv + vec2(0.0, e)) - depthAt(vUv - vec2(0.0, e)));
    vec2 slope = vec2(g.y * vDir.x + g.x * vDir.y, g.y * vDir.y - g.x * vDir.x);
    float lit = dot(slope, normalize(uSun.xz + 1e-4)) * max(0.0, uSun.y);
    float shade = clamp(d * 0.8 + lit * 0.7, 0.0, 1.0) * vFade;
    #ifdef USE_FOG
      shade *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    if (shade < 0.01) discard;
    // La trace assombrit le sol qu'elle marque (il est multiplié) : juste au soleil, à l'ombre et la nuit.
    // (dans la neige, un creux bleuté, jamais noir)
    vec3 tint = vGround < 0.5 ? vec3(0.46, 0.53, 0.66) : vGround < 1.5 ? vec3(0.50, 0.42, 0.35) : vec3(0.55, 0.5, 0.46);
    gl_FragColor = vec4(mix(vec3(1.0), tint, shade), 1.0);
  }`;

const _print = {};

export class GroundTracks {
  constructor(game) {
    this.game = game;
    this.max = gfx.quality === 'high' ? TRACKS.high : TRACKS.low;
    this.next = 0;
    this.used = 0;
    this.time = 0;
    this.lastBorn = -Infinity;
    this.planted = new WeakMap(); // animal → pattes posées à l'image d'avant
    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    geo.setIndex(plane.index);
    geo.setAttribute('position', plane.attributes.position);
    this.attrs = ['aPlace', 'aShape', 'aGround'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    });
    geo.instanceCount = 1; // (une trace vide : le shader est prêt avant le premier pas, farmWarmup.js)
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        tShape: { value: null }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) },
        uLife: { value: new THREE.Vector3(TRACKS.life.snow, TRACKS.life.sand, TRACKS.life.dirt) },
      }]),
    });
    this.material.uniforms.tShape.value = shapeTexture();
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2; // (sous les ombres de contact)
    this.mesh.name = 'traces';
    game.scene.add(this.mesh);
  }

  /** Le sol sous ce point : { surface, strength } (printOn). */
  groundAt(x, z) {
    const { world } = this.game;
    const cover = world.snowy ? 1 : gfx.snow.value;
    const packed = cover > 0.2 && world.groundParts ? groundSample(world, x, z).packed : 0;
    const snow = cover > 0.2 ? snowDepth(cover, snowPlace(x, z).more, packed) : 0;
    const paddock = enclosure('paddock');
    const isSand = (paddock && !paddock.absent && inside(paddock, x, z)) || inShowground(x, z) || !!world.onBeach?.(x, z);
    return printOn({ snow, isSand, dirt: world.dirtAt?.(x, z) ?? 0 }, _print);
  }

  /** Un pas posé en (x, z), cap yaw. size : taille de l'animal ou du personnage ; speed : m/s, pour ce qu'il soulève. */
  add(kind, x, z, yaw, size, speed = 0) {
    const eye = this.game.camera.position;
    const far = kind === 'paw' ? PAW_NEAR : NEAR;
    if ((x - eye.x) ** 2 + (z - eye.z) ** 2 > far * far) return;
    const { surface, strength } = this.groundAt(x, z);
    if (!surface || strength < TRACKS.min) return;
    const { world } = this.game;
    const y = world.heightAt(x, z);
    const i = this.next;
    this.next = (i + 1) % this.max;
    this.used = Math.max(this.used, i + 1);
    const e = 0.2;
    const [place, shape, ground] = this.attrs;
    place.setXYZW(i, x, y + LIFT, z, this.time);
    shape.setXYZW(i, Math.sin(yaw), Math.cos(yaw), TRACK_SIZE[kind] * size, TRACK_KIND[kind]);
    ground.setXYZW(i, (world.heightAt(x + e, z) - y) / e, (world.heightAt(x, z + e) - y) / e, strength, SURFACE_ID[surface]);
    for (const a of this.attrs) {
      a.addUpdateRange(i * 4, 4);
      a.needsUpdate = true;
    }
    this.mesh.geometry.instanceCount = this.used;
    this.lastBorn = this.time;
    if (!speed || reducedMotion()) return;
    for (let k = kickUp(kind, surface, speed / size); k > 0; k--) {
      this.game.rideFeel?.dust.add({ x, y, z, heading: yaw, surface, force: (kind === 'shoe' ? 0.4 : 0.8) * size, speed });
    }
  }

  /** Les pas de cette image. */
  update(dt, entities) {
    this.time += dt;
    const { game } = this;
    if (game.interiors?.inside) {
      drainFootfalls(() => {});
      return;
    }
    const mount = game.player?.mount;
    drainFootfalls((f) => { if (!this.isMarked('shoe', f, f)) this.add('shoe', f.x, f.z, f.yaw, f.size, f.speed); });
    for (const e of entities) {
      if (e.inside || !e.root.visible) continue;
      const steps = e.model?.steps;
      // (en plein saut, dans le van, sur une estrade : pas de trace sous lui)
      const isUp = (e === mount && game.player.jumpPose > 0) || e.root.position.y - game.world.heightAt(e.position.x, e.position.z) > UP;
      if (steps) {
        if (isUp) steps.landed.length = 0;
        // (monté : ses nuages de poussière viennent déjà de rideFeel.js, au rythme de la foulée)
        for (const i of steps.landed) {
          const s = steps.legs[i];
          if (this.isMarked('hoof', s, { size: e.scale, speed: e.speed })) continue;
          this.add('hoof', s.x, s.z, s.yaw, e.scale, e === mount ? 0 : e.speed);
        }
        steps.landed.length = 0;
      } else if (!isUp && (e.model?.realDog || e.model?.realCat)) this.heldFeet(e, 'paw', e.scale);
      else if (!isUp && CLOVEN[e.data?.species]) this.heldFeet(e, 'cloven', e.scale * CLOVEN[e.data.species]);
    }
    this.mesh.visible = this.time - this.lastBorn < TRACKS.life.snow || this.used === 0;
    const u = this.material.uniforms;
    u.uTime.value = this.time;
    if (game.world.sunDir) u.uSun.value.copy(game.world.sunDir);
  }

  /** Vrai si le sol est déjà marqué là : la même forme, pas encore effacée, à la même place. */
  isMarked(kind, { x, z }, walker) {
    const [{ array: place }, { array: shape }, { array: ground }] = this.attrs;
    return isMarked(kind, walker, (r) => {
      let n = 0;
      for (let i = 0; i < this.used * 4; i += 4) {
        const isSame = shape[i + 3] === TRACK_KIND[kind] && (place[i] - x) ** 2 + (place[i + 2] - z) ** 2 < r * r;
        if (isSame && this.time - place[i + 3] < LIVES[ground[i + 3]] * FADES_FROM) n += 1;
      }
      return n;
    });
  }

  /** Pattes des chiens et des chats, pieds fourchus : une trace quand un pied vient d'être tenu au sol. */
  heldFeet(e, kind, size) {
    const { plant } = e.model.anim ?? {};
    if (!plant) return;
    let was = this.planted.get(e);
    if (!was) this.planted.set(e, was = [true, true, true, true]);
    for (let l = 0; l < 4; l++) {
      const p = plant[l];
      if (p && !was[l] && e.speed > 0.1) this.add(kind, p.x, p.z, e.heading, size, kind === 'paw' ? 0 : e.speed);
      was[l] = !!p;
    }
  }

  /** Tout s'efface (changement de lieu, neige toute fraîche). */
  clear() {
    this.next = 0;
    this.used = 0;
    this.lastBorn = -Infinity;
    this.attrs[2].array.fill(0);
    this.attrs[2].clearUpdateRanges();
    this.attrs[2].needsUpdate = true;
    this.mesh.geometry.instanceCount = 1;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.uniforms.tShape.value.dispose();
    this.material.dispose();
  }
}
