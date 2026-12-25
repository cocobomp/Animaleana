// La sensation à cheval, dans le jeu (règles : src/sim/rideFeel.js) : à chaque sabot qui se pose, son bruit et sa
// poussière ; la caméra qui respire avec la foulée, s'ouvre au galop, penche dans les virages et encaisse les réceptions.
// « Moins d'animations » (prefers-reduced-motion) : la caméra reste fixe, pas de poussière ; le bruit des sabots reste.

import * as THREE from 'three';

import { cameraBreath, cameraLean, dustPuffs, galloping, hoofFalls, landingSpring, LENS } from '../sim/rideFeel.js';
import { reducedMotion } from '../ui/dom.js';

const MAX_PUFFS = 130;
const DUST_COLOR = { sand: 0xf3e9d3, dirt: 0xc2a884, snow: 0xf4f7fa, grass: 0x8d8a5c, water: 0xe6f1f4 };
const DUST_ALPHA = { sand: 0.75, dirt: 0.65, snow: 0.6, grass: 0.3, water: 0.9 };
// Gerbes d'eau : hauteur du jet (m/s), chute (m/s²), taille d'une goutte (m), force de celles d'une personne à pied.
const SPLASH = { up: 2.1, fall: 9, size: 0.13, onFoot: 0.55, feet: 3 };
const HOOF_SIDE = 0.2; // (place d'un sabot, pour un cheval de taille 1)
const HOOF_FRONT = 0.62;
const DUST_CARRY = 0.5; // (part de la vitesse du cheval que la poussière emporte : elle reste autour des jambes)
const LANDING_PUFFS = 12;
const LANDING_KICK = -2.1; // (m/s donnés au ressort de la caméra)
const MOVING = 0.4; // (m/s : en dessous, il piétine sans bruit)
const STRIDE_JUMP = 1.5; // (foulées en une image : on vient de monter, ou de changer de cheval)
const FOV_RATE = 2.2;
const BREATH_RATE = 14;
const AIM_FOLLOW = 0.6; // (la visée suit une partie du rebond : le cheval ne tremble pas à l'écran)
const FIRST_PERSON = 0.5;

const VERTEX = `
  attribute float aSize;
  attribute vec4 aColor;
  varying vec4 vColor;
  uniform float uScale;
  #include <fog_pars_vertex>
  void main() {
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = min(aSize * uScale / max(0.5, -mvPosition.z), 320.0);
    #include <fog_vertex>
  }`;
const FRAGMENT = `
  varying vec4 vColor;
  #include <fog_pars_fragment>
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float soft = smoothstep(1.0, 0.1, d);
    gl_FragColor = vec4(vColor.rgb, vColor.a * soft * soft);
    if (gl_FragColor.a < 0.004) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** Les nuages de poussière : un seul objet, un seul appel de dessin, et rien du tout quand il n'y en a pas. */
class DustCloud {
  constructor(scene) {
    this.puffs = [];
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['aSize', 1], ['aColor', 4]]) {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX_PUFFS * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 1 } }]),
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    // (visible tant que rien n'a bougé : src/game/farmWarmup.js prépare son shader, pas d'à-coup au premier galop)
    scene.add(this.points);
    this.color = new THREE.Color();
  }

  /** Une gerbe d'eau en (x, y, z) : des gouttes lancées tout autour, un peu vers l'avant. */
  splash({ x, y, z, heading, force, speed }) {
    if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
    const a = Math.random() * Math.PI * 2;
    const out = (0.4 + Math.random() * 0.9) * force;
    this.puffs.push({
      x, y: y + 0.04, z,
      vx: Math.cos(a) * out + Math.sin(heading) * speed * DUST_CARRY, vy: SPLASH.up * force * (0.5 + Math.random() * 0.8), vz: Math.sin(a) * out + Math.cos(heading) * speed * DUST_CARRY,
      age: 0, life: 0.35 + Math.random() * 0.3, size: SPLASH.size * (0.7 + Math.random() * 1.3) * force, surface: 'water',
    });
  }

  add({ x, y, z, heading, surface, force, speed }) {
    if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
    const side = (Math.random() - 0.5) * 0.9;
    const along = speed * DUST_CARRY * (0.6 + Math.random() * 0.8) - force * 0.5;
    this.puffs.push({
      x: x + side * 0.15, y: y + 0.06, z,
      vx: Math.sin(heading) * along + Math.cos(heading) * side,
      vy: 0.35 + Math.random() * 0.5 * force,
      vz: Math.cos(heading) * along - Math.sin(heading) * side,
      age: 0, life: 0.6 + Math.random() * 0.55, size: (0.3 + Math.random() * 0.25) * force, surface,
    });
  }

  update(dt, camera, height, light) {
    this.points.visible = this.puffs.length > 0;
    if (!this.puffs.length) return;
    const { position, aSize, aColor } = this.points.geometry.attributes;
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life);
    const drag = Math.exp(-1.8 * dt);
    this.puffs.forEach((p, i) => {
      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;
      if (p.surface === 'water') p.vy -= SPLASH.fall * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.age / p.life;
      position.setXYZ(i, p.x, p.y, p.z);
      aSize.setX(i, p.size * (1 + 2.6 * Math.sqrt(k)));
      this.color.setHex(DUST_COLOR[p.surface] ?? DUST_COLOR.dirt).multiplyScalar(light);
      aColor.setXYZW(i, this.color.r, this.color.g, this.color.b, DUST_ALPHA[p.surface] * (1 - k) * Math.min(1, k * 8));
    });
    for (const a of [position, aSize, aColor]) a.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.puffs.length);
    this.points.material.uniforms.uScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }
}

export class RideFeel {
  constructor(game) {
    this.game = game;
    this.dust = new DustCloud(game.scene);
    this.spring = { x: 0, v: 0 };
    this.open = 0;
    this.breath = 0;
    this.lastStride = null;
  }

  /** À chaque pas du monde, une fois le cheval animé : les sabots qui viennent de se poser. */
  update() {
    const { player } = this.game;
    const stride = player.mount ? player.stride ?? 0 : null;
    const last = this.lastStride;
    this.lastStride = stride;
    if (stride === null || last === null || player.speed < MOVING || player.jumpPose) return;
    if (stride <= last || stride - last > STRIDE_JUMP) return;
    for (const leg of hoofFalls(player.strideGait, last, stride)) this.hoofDown(leg);
  }

  hoofDown(leg) {
    const { player, audio } = this.game;
    const surface = this.game.surfaceAt();
    const gait = player.strideGait;
    audio.hoof({ surface, gait, front: leg < 2, scale: player.mount.scale });
    const wet = this.game.weather === 'rain' || this.game.weather === 'storm';
    const puffs = dustPuffs(gait === 'gallop' && player.gaitNow !== 'gallop' ? 'canter' : gait, surface, wet);
    for (let i = 0; i < puffs; i++) this.puff(leg, surface, 1);
  }

  puff(leg, surface, force) {
    if (reducedMotion()) return;
    const { player, world } = this.game;
    const s = player.mount.scale;
    const along = (leg < 2 ? HOOF_FRONT : -HOOF_FRONT) * s;
    const side = (leg % 2 ? -HOOF_SIDE : HOOF_SIDE) * s;
    const h = player.heading;
    const x = player.position.x + Math.sin(h) * along + Math.cos(h) * side;
    const z = player.position.z + Math.cos(h) * along - Math.sin(h) * side;
    const at = { x, y: world.heightAt(x, z), z, heading: h, force: force * Math.max(0.6, s), speed: player.speed };
    if (surface === 'water') this.dust.splash({ ...at, y: world.waterTopAt(x, z) });
    else this.dust.add({ ...at, surface });
  }

  /** Un pas à pied : dans l'eau, il éclabousse. */
  footDown(surface) {
    if (surface !== 'water' || reducedMotion()) return;
    const { player, world } = this.game;
    const { x, z } = player.position;
    for (let i = 0; i < SPLASH.feet; i++) this.dust.splash({ x, y: world.waterTopAt(x, z), z, heading: player.heading, force: SPLASH.onFoot, speed: player.speed });
  }

  /** Réception d'un saut : les quatre sabots frappent, la poussière vole, la caméra encaisse. */
  landed() {
    const { player, audio } = this.game;
    if (!player.mount) return;
    const surface = this.game.surfaceAt();
    this.spring.v = LANDING_KICK;
    for (const front of [true, false]) audio.hoof({ surface, gait: 'gallop', front, scale: player.mount.scale, landing: true });
    const wet = this.game.weather === 'rain' || this.game.weather === 'storm';
    const count = Math.round(LANDING_PUFFS * Math.min(1, dustPuffs('gallop', surface, wet) / 2));
    for (let i = 0; i < count; i++) this.puff(i % 4, surface, 1.35);
  }

  /** Les nuages de cette image (assombris la nuit). */
  draw(dt) {
    const { camera, renderer, dayLight = 1 } = this.game;
    this.dust.update(dt, camera, renderer.domElement.height, 0.25 + 0.75 * dayLight);
  }

  /** Ce que la caméra ajoute à cette image : { fov, pull, lift, aim, lean } (tout à 0 à pied ou sans animations). */
  camera(dt, firstPerson) {
    const { player } = this.game;
    const { mount } = player;
    const calm = !mount || reducedMotion();
    this.spring = landingSpring(this.spring, Math.min(dt, 1 / 30));
    const want = calm ? 0 : galloping(player.speed, mount.scale);
    this.open += (want - this.open) * (1 - Math.exp(-FOV_RATE * dt));
    if (this.open < 1e-3) this.open = 0;
    if (calm) return { fov: this.open * LENS.fov, pull: this.open * LENS.pull, lift: 0, aim: 0, lean: 0 };
    const k = firstPerson ? FIRST_PERSON : 1;
    const breath = player.speed > MOVING ? cameraBreath(player.gaitNow, player.stride ?? 0) * mount.scale : 0;
    // (lissé : quand l'allure change, la foulée saute d'un cran et la caméra faisait un petit à-coup)
    this.breath += (breath - this.breath) * (1 - Math.exp(-BREATH_RATE * dt));
    const lift = (this.breath + this.spring.x) * k;
    return {
      fov: this.open * LENS.fov * k, pull: this.open * LENS.pull, lift, aim: lift * AIM_FOLLOW,
      lean: cameraLean(player.turn ?? 0, player.speed, mount.scale) * k,
    };
  }
}
