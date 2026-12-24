// La loupe du vétérinaire (vetScene.js) : dedans, en grand, la lèvre soulevée, la gencive et les dents de cet animal
// (jawShapes.js). On appuie sur la gencive : elle blanchit sous le doigt, puis redevient rose (setBlanch).
//
// Repère : l'origine au milieu du verre, posée sur la gencive ; +z vers nous, le manche vers le bas et la droite.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { TintBatch, turned } from '../models/tintKit.js';
import { JAWS, archZ, gumEdge, gumZ, toothGeometry } from './jawShapes.js';
import { canvasTex } from './textures.js';
import { tube } from './tube.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GRID = { nx: 84, ny: 24, top: 0.72 };
const HANDLE = { angle: -0.86, from: 1.05, length: 1.5 };
/** La gencive (rose : en bonne santé ; pâle : malade), vers la lèvre, près des dents, et blanchie par le doigt. */
const PINK = { gum: 0xe0757f, deep: 0xb8484f, edge: 0xeb9a9b, white: 0xfdeee6 };
const PALE = { gum: 0xf0d2cb, deep: 0xdbaaa2, edge: 0xf6e1da, white: 0xfffaf5 };
const LIP = { skin: 0x3a2826, inside: 0xa14a4e };
const THROAT = 0x2a0e10;
const TONGUE = 0xcf6d74;
const PRESS_R = 0.24;
const CENTER = 0.3; // (la hauteur de gencive où est l'origine)
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

/** Peint chaque point : shade(p) → une couleur. */
function paint(geo, shade) {
  const { position } = geo.attributes;
  const colors = new Float32Array(position.count * 3);
  const p = v3();
  for (let i = 0; i < position.count; i++) shade(p.fromBufferAttribute(position, i)).toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Le bas d'une mâchoire est le haut, retourné. */
function flipped(geo) {
  geo.scale(1, -1, 1);
  const { index } = geo;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  geo.computeVertexNormals();
  return geo;
}

function gumGeometry(teeth, tones) {
  const geo = new THREE.PlaneGeometry(2, 1, GRID.nx, GRID.ny);
  const { position: q } = geo.attributes;
  const [gum, deep, edge, c] = [new THREE.Color(tones.gum), new THREE.Color(tones.deep), new THREE.Color(tones.edge), new THREE.Color()];
  for (let i = 0; i < q.count; i++) {
    const [x, k] = [q.getX(i), q.getY(i) + 0.5];
    const low = gumEdge(teeth, x);
    const y = low + (GRID.top - low) * k;
    q.setXYZ(i, x, y, gumZ(teeth, x, y) + 0.13 - 0.1 * (1 - smooth(0, 0.16, k)));
  }
  geo.computeVertexNormals();
  return paint(geo, (p) => {
    const above = p.y - gumEdge(teeth, p.x);
    const vein = Math.sin(p.x * 31 + Math.sin(p.y * 17) * 1.4) * Math.sin(p.x * 12.7 + p.y * 9);
    return c.copy(gum).lerp(edge, 1 - smooth(0.01, 0.12, above)).lerp(deep, smooth(0.26, 0.62, above) * 0.75 + Math.max(0, vein) * 0.16 * smooth(0.12, 0.4, above));
  });
}

/** Tout ce qui est autour : le fond de la bouche, la langue, les dents, la lèvre relevée. */
function mouthGeometry({ teeth, ivory }) {
  const c = new THREE.Color();
  const [enamel, neck, skin, inside] = [new THREE.Color(ivory), new THREE.Color(ivory).multiply(new THREE.Color(0xecd0a4)), new THREE.Color(LIP.skin), new THREE.Color(LIP.inside)];
  const throat = paint(new THREE.CircleGeometry(1, 48).translate(0, 0, -0.62), (p) => c.set(THROAT).multiplyScalar(1.5 - Math.abs(p.y)));
  const tongue = paint(new THREE.SphereGeometry(1, 28, 16).scale(0.82, 0.3, 0.3).translate(-0.12, -0.92, -0.42), () => c.set(TONGUE));
  const biting = teeth.map((tooth) => paint(toothGeometry(tooth), (p) => c.copy(neck).lerp(enamel, smooth(-0.02, 0.4, -p.y / tooth[2]))));
  const path = Array.from({ length: 15 }, (_, i) => -1.12 + i * 0.16).map((x) => v3(x, 0.9 - 0.22 * x * x, archZ(x) + 0.12));
  const lip = paint(tube(path, path.map(() => [0.3, 0.2]), v3(0, 1, 0), { segs: 22 }), (p) => c.copy(inside).lerp(skin, smooth(-0.18, 0.02, p.y - (0.9 - 0.22 * p.x * p.x))));
  const parts = [throat, tongue, ...biting, lip].map((geo) => {
    geo.deleteAttribute('uv');
    return geo;
  });
  const all = mergeGeometries(parts);
  parts.forEach((geo) => geo.dispose());
  return all;
}

/** Rien ne dépasse du verre : on coupe au bord (repère de la loupe, ramenée au milieu de la gencive). */
function insideGlass(material, shift) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGlass;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlass = position.xy + vec2(0.0, ${shift.toFixed(3)});`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGlass;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dot(vGlass, vGlass) > 0.94) discard;');
  };
  material.customProgramCacheKey = () => `gum-lens-${shift.toFixed(3)}`;
  return material;
}

/** Le cercle d'acier et son manche. */
function frame(kit, group, shift) {
  const b = new TintBatch();
  const at = [0, shift, 0.02];
  b.tint('metal', 0xc9cfd1, new THREE.TorusGeometry(1, 0.062, 16, 72), { at });
  b.tint('matte', 0x14181a, new THREE.TorusGeometry(0.955, 0.03, 10, 72), { at: [0, shift, -0.02] });
  const along = HANDLE.angle - Math.PI / 2;
  const place = (d) => [Math.cos(HANDLE.angle) * d, shift + Math.sin(HANDLE.angle) * d, 0];
  b.tint('metal', 0xc9cfd1, turned([[0.075, 0], [0.075, 0.12], [0.1, 0.14], [0.1, 0.2]], 24), { at: place(HANDLE.from - 0.04), rot: [0, 0, along] });
  b.tint('glossy', 0x3b2a22, turned([[0.092, 0], [0.108, 0.1], [0.098, 0.5], [0.122, 1.05], [0.1, 1.24], [0, 1.28]], 28), { at: place(HANDLE.from + 0.14), rot: [0, 0, along] });
  b.build(group, { shadow: true });
  group.children.forEach((m) => kit.keep(m.geometry));
}

/** Les reflets du verre : un arc clair en haut à gauche, un plus petit en face, et le bord un peu plus sombre. */
function glassTexture() {
  return canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    const rim = g.createRadialGradient(128, 128, 92, 128, 128, 127);
    rim.addColorStop(0, 'rgba(20,30,34,0)');
    rim.addColorStop(1, 'rgba(20,30,34,0.42)');
    g.fillStyle = rim;
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    for (const [from, to, r, width, alpha] of [[3.5, 4.5, 104, 13, 0.5], [4.62, 4.74, 104, 13, 0.4], [0.5, 0.95, 108, 6, 0.24]]) {
      g.strokeStyle = `rgba(255,255,255,${alpha})`;
      g.lineWidth = width;
      g.beginPath();
      g.arc(128, 128, r, from, to);
      g.stroke();
    }
  }, { key: 'gum-lens-glass' });
}

/** La tache blanche : v (0 : rose, 1 : blanche) autour de `at` (repère de la gencive). */
function blancher(geo, tones) {
  const { position, color } = geo.attributes;
  const base = color.array.slice();
  const white = new THREE.Color(tones.white).toArray();
  return (v, at) => {
    for (let i = 0; i < position.count; i++) {
      const k = v * (1 - smooth(PRESS_R * 0.45, PRESS_R, Math.hypot(position.getX(i) - at.x, position.getY(i) - at.y)));
      for (let n = 0; n < 3; n++) color.array[i * 3 + n] = base[i * 3 + n] + (white[n] - base[i * 3 + n]) * k;
    }
    color.needsUpdate = true;
  };
}

/** species : l'animal ; r : le rayon du verre (m) ; isPale : la gencive malade. */
export function gumLens(kit, { species, r, isPale }) {
  const jaw = JAWS[species] ?? JAWS.dog;
  const tones = isPale ? PALE : PINK;
  const up = jaw.isLower ? -1 : 1;
  const shift = up * CENTER; // (le verre est centré plus bas que l'origine, posée sur la gencive)
  const group = new THREE.Group();
  const wet = insideGlass(kit.keep(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.75, clearcoatRoughness: 0.22 })), shift);
  const lay = (geo) => kit.mesh((up < 0 ? flipped(geo) : geo).translate(0, -shift, 0), wet, group);
  const gum = lay(gumGeometry(jaw.teeth, tones));
  gum.userData.pick = 'gum';
  lay(mouthGeometry(jaw));
  frame(kit, group, -shift);
  const glass = kit.mesh(new THREE.CircleGeometry(0.97, 48), kit.keep(new THREE.MeshBasicMaterial({ map: kit.keep(glassTexture()), transparent: true, depthWrite: false })), group);
  glass.position.set(0, -shift, 0.3);
  group.children.forEach((m) => { m.castShadow = false; });
  group.scale.setScalar(r);
  group.visible = false;
  const whiten = blancher(gum.geometry, tones);
  const spot = v3();
  return {
    group,
    gum,
    size: r,
    /** Où est le verre, par rapport à l'origine (repère de la loupe) ; où l'on tient le manche, et vers où il va. */
    center: v3(0, -shift, 0),
    grip: v3(Math.cos(HANDLE.angle), Math.sin(HANDLE.angle), 0).multiplyScalar(HANDLE.from + HANDLE.length * 0.62).add(v3(0, -shift, 0)),
    axis: v3(-Math.cos(HANDLE.angle), -Math.sin(HANDLE.angle), 0),
    /** La tache blanche (0 : rose, 1 : blanche) à l'endroit p (monde) ou à sa place d'avant. */
    setBlanch(v, p = null) {
      if (p) gum.worldToLocal(spot.copy(p));
      whiten(Math.max(0, Math.min(1, v)), spot);
    },
  };
}
