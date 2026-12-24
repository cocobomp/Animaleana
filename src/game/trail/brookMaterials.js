// L'eau claire du ruisseau et ses galets, peints par la carte graphique : l'eau court, ride, blanchit par endroits et
// reflète le ciel en rasant ; les galets, mouillés, sont sombres et se perdent dans l'herbe.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { GROUND_TEX, sharedTexture } from '../textureAssets.js';
import { terrainDetail, waterNormalTexture } from '../textures.js';

const PEBBLES = 0x9a958a;
const WATER = { color: 0x22352c, roughness: 0.07, shine: 1.35 };

const RUN_VERTEX = ['#include <common>\nattribute vec2 aRun;\nattribute vec2 aLook;\nvarying vec2 vRun;\nvarying vec2 vLook;',
  '#include <begin_vertex>\nvRun = aRun;\nvLook = aLook;'];
const RUN_HEAD = '#include <common>\nvarying vec2 vRun;\nvarying vec2 vLook;\n';

/** Branche aRun et aLook, et remplace des morceaux du programme de la matière. */
function patch(material, key, { uniforms, head = '', swaps }) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', RUN_VERTEX[0]).replace('#include <begin_vertex>', RUN_VERTEX[1]);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', RUN_HEAD + head);
    for (const [name, code] of swaps) sh.fragmentShader = sh.fragmentShader.replace(`#include <${name}>`, code);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** Les galets : la photo de gravier de la cour, en plus gros ; son relief (alpha) découpe le bord, caillou par caillou. */
export function pebbleMaterial() {
  const photo = sharedTexture(GROUND_TEX.gravel.file) ?? terrainDetail();
  const material = new THREE.MeshStandardMaterial({
    color: PEBBLES, roughness: 0.8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  return patch(material, 'brook-bed', {
    uniforms: { tPebbles: { value: photo } },
    head: 'uniform sampler2D tPebbles;\n',
    swaps: [['color_fragment', `#include <color_fragment>
vec4 pebble = texture2D(tPebbles, vRun * 0.46);
diffuseColor.rgb *= pebble.rgb * 1.7 * vLook.y;
diffuseColor.a = smoothstep(0.42, 0.62, vLook.x + (pebble.a - 0.5) * 0.7);`],
    ['roughnessmap_fragment', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.35, 0.95, smoothstep(0.45, 0.9, vLook.y));']],
  });
}

/** L'eau : deux trains de rides qui descendent le courant, des filets d'écume, le reflet du ciel en rasant. */
export function brookWaterMaterial() {
  const material = new THREE.MeshStandardMaterial({
    color: WATER.color, roughness: WATER.roughness, envMapIntensity: WATER.shine, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
  });
  return patch(material, 'brook-water', {
    uniforms: { gTime: gfx.time, tWaves: { value: waterNormalTexture() }, tGrain: { value: terrainDetail() } },
    head: 'uniform float gTime;\nuniform sampler2D tWaves;\nuniform sampler2D tGrain;\nfloat foam;\n',
    swaps: [['normal_fragment_maps', `
vec2 slow = texture2D(tWaves, vec2(vRun.x * 0.34, vRun.y * 0.17 - gTime * 0.11)).xy * 2.0 - 1.0;
vec2 quick = texture2D(tWaves, vec2(vRun.x * 0.9 + 0.4, vRun.y * 0.44 - gTime * 0.36)).xy * 2.0 - 1.0;
vec2 wave = slow * 0.5 + quick * 0.45;
normal = normalize((viewMatrix * vec4(normalize(vec3(wave.x * 0.42, 1.0, wave.y * 0.42)), 0.0)).xyz);
float streak = texture2D(tGrain, vec2(vRun.x * 0.42, vRun.y * 0.05 - gTime * 0.035)).r;
float fleck = texture2D(tGrain, vec2(vRun.x * 1.1, vRun.y * 0.3 - gTime * 0.26)).g;
foam = smoothstep(0.56, 0.7, streak * 0.62 + fleck * 0.42) * 0.55;
float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.84), foam);
float body = mix(0.18, 0.62, smoothstep(0.0, 0.85, vLook.x));
diffuseColor.a = max(body, max(foam, rim * 0.92)) * smoothstep(0.0, 0.16, vLook.x) * vLook.y;
roughnessFactor = mix(roughnessFactor, 0.75, foam);`]],
  });
}
