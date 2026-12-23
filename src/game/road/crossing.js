// La traversée, quand le voyage se fait en avion ou en bateau : l'avion au-dessus d'une mer de nuages, ou le ferry sur
// l'eau, sous le ciel et à l'heure du trajet. L'avion et le bateau ne bougent pas : les nuages, les vagues et le
// sillage défilent. Deux points de vue, comme sur la route : à bord ('cab') ou dehors.

import * as THREE from 'three';

import { gfx, isHigh } from '../gfx.js';
import { terrainDetail, waterNormalTexture } from '../textures.js';
import { airliner, ferry } from './craft.js';

const EDGE = 2200; // (m) jusqu'où vont les nuages et la mer
const CLOUD = { high: 9, low: 5, top: -22, thick: 58 };
const SPEED = { plane: 95, boat: 11 };

/** Une nappe ronde, plus fine au milieu. */
const disc = (radius) => new THREE.RingGeometry(0.01, radius, 48, 24).rotateX(-Math.PI / 2);

/** Mer de nuages : des nappes empilées, percées de moins en moins haut ; leur dessus prend le soleil. */
function cloudSea(sky, shift) {
  const g = new THREE.Group();
  const layers = CLOUD[isHigh() ? 'high' : 'low'];
  const geo = disc(EDGE);
  for (let i = 0; i < layers; i++) {
    const h = i / (layers - 1);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        tNoise: { value: terrainDetail() }, uShift: shift, uH: { value: h }, uLit: sky.cloudLit, uShade: sky.cloudShade, uHaze: sky.hazeColor,
      },
      vertexShader: `
varying vec3 vAt;
void main() {
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`,
      fragmentShader: `
uniform sampler2D tNoise;
uniform float uShift;
uniform float uH;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHaze;
varying vec3 vAt;
float puff(vec2 p) {
  return texture2D(tNoise, p * 0.0011).r * 0.46 + texture2D(tNoise, p.yx * 0.0031 + 0.3).g * 0.3
    + texture2D(tNoise, p * 0.0093 + 0.7).b * 0.16 + texture2D(tNoise, p.yx * 0.031).r * 0.08;
}
void main() {
  vec2 p = vAt.xz + vec2(0.0, uShift);
  float n = puff(p);
  float tall = smoothstep(0.38, 0.66, n);
  float a = smoothstep(uH - 0.16, uH + 0.1, tall + 0.1 - 0.12 * uH);
  // (éclairé d'un côté : la pente du nuage vers le soleil)
  float lean = clamp((n - puff(p + vec2(20.0, 12.0))) * 11.0 + 0.5, 0.0, 1.0);
  float light = clamp(uH * 0.62 + lean * 0.5 - 0.06, 0.0, 1.0);
  vec3 col = mix(uShade * 0.86, uLit * 0.94, light * light * (3.0 - 2.0 * light));
  float far = length(vAt.xz);
  col = mix(col, uHaze, smoothstep(350.0, ${EDGE.toFixed(1)}, far) * 0.85);
  a = mix(a, 1.0, smoothstep(900.0, 1700.0, far) * (1.0 - uH));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: i > 0,
      depthWrite: i === 0,
      fog: false,
    });
    const layer = new THREE.Mesh(geo, m);
    layer.position.y = CLOUD.top - CLOUD.thick * (1 - h);
    layer.renderOrder = -5 + h;
    layer.frustumCulled = false;
    g.add(layer);
  }
  return g;
}

/** La mer : vagues de trois tailles, reflet du ciel en rasant, moutons au large. */
function openSea(sky, shift) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c3346, roughness: 0.14, normalMap: waterNormalTexture(), envMapIntensity: 1.2 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uShift: shift, gTime: gfx.time, wSky: sky.hazeColor });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uShift;\nvarying vec2 vSea;\nvarying vec2 vNear;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = position.xz + vec2(0.0, uShift);\nvNear = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float gTime;\nuniform vec3 wSky;\nvarying vec2 vSea;\nvarying vec2 vNear;\nfloat foam;')
      .replace('#include <normal_fragment_maps>', `
vec2 w1 = texture2D(normalMap, vSea * 0.016 + vec2(gTime * 0.006, gTime * 0.01)).xy * 2.0 - 1.0;
vec2 w2 = texture2D(normalMap, vSea.yx * 0.052 + vec2(-gTime * 0.013, gTime * 0.011)).xy * 2.0 - 1.0;
vec2 w3 = texture2D(normalMap, vSea * 0.19 + vec2(gTime * 0.03, -gTime * 0.02)).xy * 2.0 - 1.0;
float calm = 1.0 - smoothstep(60.0, 700.0, length(vViewPosition)) * 0.75;
vec2 wave = (w1 * 0.5 + w2 * 0.42 + w3 * 0.3) * calm;
normal = normalize((viewMatrix * vec4(normalize(vec3(wave.x * 0.55, 1.0, wave.y * 0.55)), 0.0)).xyz);
float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
diffuseColor.rgb = mix(diffuseColor.rgb, wSky * 0.8, rim * 0.6);
// Moutons : la crête des grandes vagues. Sillage : l'étrave ouvre deux bourrelets, l'hélice laisse une traînée.
float crest = smoothstep(0.5, 0.75, w1.x * 0.6 + w2.y * 0.55) * smoothstep(0.0, 0.5, w3.x + 0.35) * calm;
float grain = texture2D(normalMap, vSea * 0.33).x * 0.6 + texture2D(normalMap, vSea.yx * 0.11).y * 0.4;
float back = 33.0 - vNear.y;
float side = abs(vNear.x);
float bow = step(0.0, back) * exp(-back / 90.0) * (1.0 - smoothstep(0.0, 1.2 + back * 0.05, abs(side - 1.0 - min(back * 0.42, 8.0 + (back - 16.0) * 0.16))));
float churn = step(66.0, back) * exp(-(back - 66.0) / 170.0) * (1.0 - smoothstep(3.0, 8.0 + (back - 66.0) * 0.04, side));
float hull = (1.0 - smoothstep(8.2, 10.5, side)) * step(6.0, back) * step(back, 68.0);
foam = clamp(crest * 0.6 + (bow * 1.2 + churn + hull * 0.7) * smoothstep(0.32, 0.6, grain), 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.86), foam);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.36, 0.4), (churn + bow * 0.5) * 0.5 * (1.0 - foam));
roughnessFactor = mix(roughnessFactor, 0.8, foam);`);
    // (la couleur change après le relief : la rugosité et la couleur sont lues ensuite par l'éclairage)
  };
  m.customProgramCacheKey = () => 'trip-sea';
  const sea = new THREE.Mesh(disc(EDGE), m);
  sea.receiveShadow = true;
  sea.frustumCulled = false;
  return sea;
}

export class Crossing {
  /** mode : 'plane' ou 'boat' ; sky : les réglages du ciel (World.sky). */
  constructor(mode, sky) {
    this.mode = mode;
    this.shift = { value: 0 };
    this.time = 0;
    this.group = new THREE.Group();
    this.craft = mode === 'plane' ? airliner() : ferry();
    const uniforms = sky.material.uniforms;
    this.group.add(this.craft, mode === 'plane' ? cloudSea(uniforms, this.shift) : openSea(uniforms, this.shift));
    this.center = new THREE.Vector3(0, mode === 'plane' ? 0 : 6, 0);
  }

  update(dt, isCalm) {
    this.time += dt;
    this.shift.value += dt * SPEED[this.mode];
    if (isCalm) return;
    const t = this.time;
    if (this.mode === 'plane') this.craft.rotation.set(Math.sin(t * 0.31) * 0.012, 0, Math.sin(t * 0.23) * 0.035);
    else {
      this.craft.rotation.set(Math.sin(t * 0.62) * 0.012, 0, Math.sin(t * 0.47) * 0.016);
      this.craft.position.y = Math.sin(t * 0.55) * 0.18;
    }
  }

  /** Place l'œil (pos) et le point regardé (look) ; view : 'cab' (à bord) ou dehors ; orbit : le tour du doigt. */
  frameView({ view, orbit, yaw, pitch, isTall, pos, look }) {
    if (view === 'cab') {
      // (l'avion : au hublot, l'aile devant nous ; le bateau : sur le pont avant, au bastingage)
      const plane = this.mode === 'plane';
      pos.set(...(plane ? [4.6, 2.2, 13] : [5.2, 14.2, 13]));
      const a = (plane ? (isTall ? 2.85 : 2.6) : 0.12) + yaw;
      look.set(pos.x + Math.sin(a), pos.y + pitch + (plane ? -0.12 : -0.05), pos.z + Math.cos(a));
      return isTall ? 74 : 62;
    }
    const r = (this.mode === 'plane' ? 48 : 92) * (isTall ? 1.5 : 1);
    pos.set(Math.sin(orbit) * r, this.center.y + r * (this.mode === 'plane' ? 0.2 : 0.16), Math.cos(orbit) * r);
    look.copy(this.center);
    return 50;
  }
}
