// La carrosserie des véhicules : des tôles bombées au lieu de panneaux plats (les pièces dessinées par vehicles.js sont
// redécoupées fin, galbées, puis lissées), une peinture vernie salie au ras de la route, des vitres et des rétroviseurs
// où passe le ciel de l'instant, et des roues en alliage.

import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx, isHigh } from '../gfx.js';
import { glassLight } from './windowGlass.js';

const CREASE = 0.62; // (rad) angle au-delà duquel une arête reste vive
// (assez de passes pour finir : arrêté en route, le découpage laissait des fentes entre deux tôles galbées)
const PANEL = { high: { edge: 0.24, passes: 12 }, low: { edge: 0.48, passes: 12 } };

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Galbe d'une voiture. o : { half (demi-largeur), belt (hauteur du bas des vitres), roof, front, rear (z des bouts),
 * lean (part dont le haut se resserre) }.
 */
export function carCurve(o) {
  return (p) => {
    const across = Math.min(1, Math.abs(p.x) / o.half);
    const nose = smooth(o.front - 0.85, o.front, p.z);
    const tail = smooth(o.rear + 0.7, o.rear, p.z);
    // Le nez et l'arrière s'arrondissent, vus d'en haut.
    p.z -= nose * across * across * 0.2;
    p.z += tail * across * across * 0.09;
    let k = 1 - nose * nose * 0.09 - tail * tail * 0.045;
    // Les flancs : ventrus à mi-hauteur, resserrés au-dessus des vitres.
    const low = (p.y - o.belt * 0.74) / (o.belt * 0.6);
    k *= p.y < o.belt ? 1 - 0.035 * low * low : 1 - 0.0065 - o.lean * ((p.y - o.belt) / (o.roof - o.belt)) ** 1.25;
    p.x *= k;
    // Capot et toit bombés.
    const crown = 1 - across * across;
    p.y += crown * 0.045 * smooth(o.belt - 0.12, o.belt, p.y) * nose;
    p.y += crown * 0.05 * smooth(o.roof - 0.14, o.roof - 0.02, p.y);
    p.y -= smooth(o.roof - 0.14, o.roof, p.y) * 0.03 * ((p.z + 0.8) / 1.2) ** 2;
  };
}

/** Galbe du van : le nez s'affine et s'arrondit, le toit est bombé. o : { half, nose (z où il commence), front, roof }. */
export function trailerCurve(o) {
  return (p) => {
    const across = Math.min(1, Math.abs(p.x) / o.half);
    const nose = smooth(o.nose - 0.25, o.front, p.z);
    p.z -= nose * across ** 3 * 0.13;
    p.x *= 1 - nose * nose * 0.05;
    p.y += (1 - across * across) * 0.06 * smooth(o.roof - 0.1, o.roof - 0.01, p.y);
  };
}

/** Redécoupe et galbe toutes les pièces de root (sauf les roues) ; fine(matière) : les tôles et vitres à lisser. */
export function shapeBody(root, curve, fine) {
  const { edge, passes } = PANEL[isHigh() ? 'high' : 'low'];
  const cut = new TessellateModifier(edge, passes);
  const toRoot = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  const p = new THREE.Vector3();
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const visit = (o) => {
    if (o.userData.wheel !== undefined) return;
    if (o.isMesh && !o.userData.keep) {
      toRoot.multiplyMatrices(inverse, o.matrixWorld);
      back.copy(toRoot).invert();
      const { isGrid } = o.geometry.userData;
      const isFine = !isGrid && fine(o.material);
      // (une pièce large au bout de la voiture — calandre, pare-chocs, plaque — suit l'arrondi)
      o.geometry.computeBoundingBox();
      const isWide = o.geometry.boundingBox.getSize(p).x > edge * 2;
      if (isFine || (isWide && !isGrid)) {
        const old = o.geometry;
        o.geometry = cut.modify(old.index ? old.toNonIndexed() : old);
        old.dispose();
      }
      const at = o.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(toRoot);
        curve(p);
        p.applyMatrix4(back);
        at.setXYZ(i, p.x, p.y, p.z);
      }
      if (isFine) o.geometry = toCreasedNormals(o.geometry, CREASE);
      if (isGrid) o.geometry.computeVertexNormals();
      o.geometry.computeBoundingSphere();
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
}

/** Peinture vernie : poussière et sel au ras de la route, neige sur le toit et le capot. */
export function carPaint(color) {
  const m = isHigh()
    ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.2 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gSnow = gfx.snow;
    sh.uniforms.gWet = gfx.wet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBody;\nvarying float vHigh;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;\nvHigh = (modelMatrix * vec4(position, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float gSnow;
uniform float gWet;
varying vec3 vBody;
varying float vHigh;
float bodyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bodyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bodyHash(i), bodyHash(i + vec2(1.0, 0.0)), f.x), mix(bodyHash(i + vec2(0.0, 1.0)), bodyHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float grime;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 at = vec2(vBody.z + vBody.x * 0.7, vBody.y);
  float specks = bodyNoise(at * vec2(3.0, 5.0)) * 0.5 + bodyNoise(at * 14.0) * 0.3 + bodyNoise(at * 46.0) * 0.2;
  grime = (1.0 - smoothstep(0.35, 1.05, vHigh + (specks - 0.5) * 0.45)) * (0.3 + 0.25 * gSnow + 0.2 * gWet);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.2, 0.165, 0.12), vec3(0.32, 0.31, 0.29), gSnow), grime);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, grime);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat *= 1.0 - grime;
#endif`);
  };
  m.customProgramCacheKey = () => 'car-paint';
  return m;
}

/** Ciel de toit : gris clair, quelle que soit la couleur du pré qui l'éclaire par-dessous (il virait à l'olive). */
export function roofLining() {
  const m = new THREE.MeshStandardMaterial({ color: 0xb4b3b0, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))) * vec3(4.4, 4.3, 4.1);
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'car-roof-lining-2';
  return m;
}

/** Miroir : le ciel de l'instant, l'horizon, et la route qui s'éloigne derrière nous. */
export function mirrorMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gTop: glassLight.top, gLow: glassLight.low, gGround: glassLight.ground, gDay: glassLight.day, gSnow: gfx.snow });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSeen;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeen = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 gTop;
uniform vec3 gLow;
uniform vec3 gGround;
uniform float gDay;
uniform float gSnow;
varying vec2 vSeen;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float y = vSeen.y - 0.52 + 0.02 * sin(vSeen.x * 17.0) + 0.015 * sin(vSeen.x * 41.0);
  vec3 sky = mix(gLow, gTop, smoothstep(0.0, 0.75, y));
  float road = 1.0 - smoothstep(0.0, 0.03, abs(vSeen.x - 0.5) - max(0.0, -y) * 0.75);
  vec3 field = mix(gGround * 1.9, gLow * 0.9, min(1.0, gSnow * 1.3));
  vec3 land = mix(field, vec3(0.09) * (0.1 + gDay), road);
  land = mix(field * 0.45, land, smoothstep(0.0, 0.06, -y));
  diffuseColor.rgb = mix(land, sky, smoothstep(-0.008, 0.008, y)) * 0.85;
}`);
  };
  m.customProgramCacheKey = () => 'car-mirror';
  return m;
}

const V2 = THREE.Vector2;
const place = (geo, x, y, z, rx = 0) => geo.rotateX(rx).translate(x, y, z);

/** Roue : pneu à flanc bombé, jante creuse, dix branches et moyeu. side : +1 à gauche (+x), -1 à droite. */
export function alloyWheel(P, r, w, side) {
  const g = new THREE.Group();
  const ri = r * 0.66;
  const hw = w / 2;
  const segs = isHigh() ? 32 : 20;
  const tyre = [[ri, -0.86], [r * 0.8, -1.02], [r * 0.93, -0.94], [r * 0.985, -0.7], [r, -0.35], [r, 0.35], [r * 0.985, 0.7], [r * 0.93, 0.94], [r * 0.8, 1.02], [ri, 0.86]]
    .map(([y, x]) => new V2(y, x * hw));
  const rubber = new THREE.Mesh(new THREE.LatheGeometry(tyre, segs).rotateZ(-Math.PI / 2), P.rubber);
  rubber.castShadow = true;
  g.add(rubber);
  // La jante vue de côté : rebord, creux sombre, branches et moyeu, tournés vers l'extérieur.
  const face = side * hw;
  const lip = [[ri * 1.02, 0.9], [ri * 0.985, 0.97], [ri * 0.93, 0.9], [ri * 0.9, 0.4]].map(([y, x]) => new V2(y, x * hw));
  const rim = new THREE.LatheGeometry(lip, segs).rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  const parts = [rim];
  const BRANCHES = 5;
  for (let i = 0; i < BRANCHES; i++) {
    for (const off of [-0.17, 0.17]) {
      const a = (i / BRANCHES) * Math.PI * 2;
      const spoke = new THREE.BoxGeometry(0.03, ri * 0.8, ri * 0.13).translate(0, ri * 0.52, 0).rotateZ(side * -0.07);
      parts.push(place(spoke, face * 0.72, 0, 0, a + off));
    }
  }
  parts.push(new THREE.CylinderGeometry(ri * 0.2, ri * 0.25, 0.05, 14).rotateZ(-side * Math.PI / 2).translate(face * 0.74, 0, 0));
  const metal = parts.map((geo) => (geo.index ? geo.toNonIndexed() : geo));
  g.add(new THREE.Mesh(mergeGeometries(metal), P.alloy));
  const well = new THREE.Mesh(new THREE.CircleGeometry(ri * 0.95, segs).rotateY((side * Math.PI) / 2).translate(face * 0.35, 0, 0), P.black);
  g.add(well);
  for (const geo of parts) geo.dispose();
  return g;
}

let shadowTex = null;
/** Ombre de contact d'un véhicule : une tache au contour adouci, à sa taille (m). */
export function underShadow(width, length) {
  if (!shadowTex && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.filter = 'blur(7px)';
    ctx.fillStyle = '#fff';
    ctx.fillRect(13, 13, 38, 102);
    shadowTex = new THREE.CanvasTexture(c);
    shadowTex.userData.shared = true;
  }
  const mat = new THREE.MeshBasicMaterial({ color: 0x0a0d12, alphaMap: null, map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.62, length * 1.25).rotateX(-Math.PI / 2), mat);
  m.position.y = 0.025;
  m.renderOrder = 1;
  m.userData.keep = true;
  return m;
}
